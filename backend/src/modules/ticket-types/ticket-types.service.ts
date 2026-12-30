import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, mongo, Types } from 'mongoose';
import { EventStatus } from '../../common/enums';
import { AppException, ErrorCode } from '../../common/exceptions/app.exception';
import { AuditAction } from '../audit-logs/audit-actions';
import { AuditLogService } from '../audit-logs/audit-log.service';
import { ActorType } from '../audit-logs/schemas/audit-log.schema';
import { EventDocument } from '../events/schemas/event.schema';
import { HostsService } from '../hosts/hosts.service';
import { CreateTicketTypeDto, UpdateTicketTypeDto } from './dto/ticket-type.dto';
import { EventAvailabilityService } from './event-availability.service';
import { TicketType, TicketTypeDocument } from './schemas/ticket-type.schema';

const NON_EDITABLE_EVENT_STATUSES = [EventStatus.Ended, EventStatus.Cancelled, EventStatus.Suspended];
/** Capacity at publish is the baseline from here on: increases need a capacity request. */
const LOCKED_EVENT_STATUSES = [EventStatus.Published, EventStatus.SoldOut];

@Injectable()
export class TicketTypesService {
  constructor(
    @InjectModel(TicketType.name) private readonly ticketTypeModel: Model<TicketType>,
    private readonly hosts: HostsService,
    private readonly availability: EventAvailabilityService,
    private readonly audit: AuditLogService,
  ) {}

  listForEvent(eventId: Types.ObjectId | string, activeOnly = false): Promise<TicketTypeDocument[]> {
    return this.ticketTypeModel
      .find({ eventId: new Types.ObjectId(String(eventId)), ...(activeOnly ? { isActive: true } : {}) })
      .sort({ sortOrder: 1, createdAt: 1 })
      .exec();
  }

  listForEvents(eventIds: Types.ObjectId[]): Promise<TicketTypeDocument[]> {
    return this.ticketTypeModel.find({ eventId: { $in: eventIds } }).sort({ sortOrder: 1, createdAt: 1 }).exec();
  }

  async getForEvent(eventId: Types.ObjectId | string, ticketTypeId: string, session?: ClientSession): Promise<TicketTypeDocument> {
    const tt = await this.ticketTypeModel
      .findOne({ _id: ticketTypeId, eventId: new Types.ObjectId(String(eventId)) })
      .session(session ?? null)
      .exec();
    if (!tt) throw AppException.notFound('Ticket type');
    return tt;
  }

  /**
   * Validates dates and order limits, then creates ticket types (inside the
   * caller's transaction). There is no platform cap on capacity: hosts set
   * any positive capacity, which becomes the locked baseline at publish.
   */
  async createMany(event: EventDocument, dtos: CreateTicketTypeDto[], session: ClientSession): Promise<TicketTypeDocument[]> {
    dtos.forEach((dto) => this.validate(dto, event));
    const names = dtos.map((d) => d.name.trim().toLowerCase());
    if (new Set(names).size !== names.length) throw AppException.badRequest(ErrorCode.ValidationFailed, 'Ticket type names must be unique');
    try {
      return await this.ticketTypeModel.create(
        dtos.map((dto, i) => ({
          eventId: event._id,
          name: dto.name.trim(),
          description: dto.description,
          priceMinor: dto.priceMinor,
          currency: event.currency,
          capacity: dto.capacity,
          salesStartAt: dto.salesStartAt ?? null,
          salesEndAt: dto.salesEndAt ?? null,
          minPerOrder: dto.minPerOrder ?? 1,
          maxPerOrder: dto.maxPerOrder ?? 10,
          sortOrder: dto.sortOrder ?? i,
        })),
        { session, ordered: true },
      );
    } catch (error) {
      if (error instanceof mongo.MongoServerError && error.code === 11000) {
        throw AppException.conflict(ErrorCode.Conflict, 'A ticket type with this name already exists for the event');
      }
      throw error;
    }
  }

  async create(event: EventDocument, dto: CreateTicketTypeDto, session: ClientSession): Promise<TicketTypeDocument> {
    this.assertEventEditable(event);
    const [created] = await this.createMany(event, [dto], session);
    return created;
  }

  /**
   * Updates a ticket type. Capacity rules:
   *  - Before publishing (draft / in review, no sales): any positive capacity.
   *  - Once published (or once anything has sold): the capacity at publish is
   *    the baseline. Increases go through a capacity request (admin review);
   *    reductions are allowed down to tickets sold + held in checkouts.
   */
  async update(event: EventDocument, ticketTypeId: string, dto: UpdateTicketTypeDto, actorId: string, session: ClientSession): Promise<TicketTypeDocument> {
    this.assertEventEditable(event);
    const tt = await this.getForEvent(event._id, ticketTypeId, session);
    const merged = {
      name: dto.name ?? tt.name,
      priceMinor: dto.priceMinor ?? tt.priceMinor,
      capacity: dto.capacity ?? tt.capacity,
      salesStartAt: dto.salesStartAt ?? tt.salesStartAt ?? undefined,
      salesEndAt: dto.salesEndAt ?? tt.salesEndAt ?? undefined,
      minPerOrder: dto.minPerOrder ?? tt.minPerOrder,
      maxPerOrder: dto.maxPerOrder ?? tt.maxPerOrder,
    };
    const capacityChanging = dto.capacity !== undefined && dto.capacity !== tt.capacity;
    const locked = LOCKED_EVENT_STATUSES.includes(event.status) || !!tt.firstSoldAt || tt.soldCount > 0;
    if (capacityChanging && locked && dto.capacity! > tt.capacity) {
      throw AppException.unprocessable(
        ErrorCode.CapacityIncreaseRequiresRequest,
        `Capacity can't be increased directly once an event is published. Submit a capacity increase request for "${tt.name}" (current capacity ${tt.capacity}) and Slotty will review it.`,
        { currentCapacity: tt.capacity, requestedCapacity: dto.capacity },
      );
    }
    this.validate(merged, event);

    const { capacity, ...rest } = dto;
    const set: Record<string, unknown> = { ...rest };
    if (dto.name) set.name = dto.name.trim();

    const filter: Record<string, unknown> = { _id: tt._id };
    if (capacityChanging) {
      set.capacity = capacity;
      // Atomic: never below tickets sold + held in checkouts at this moment.
      Object.assign(filter, { $expr: { $lte: [{ $add: ['$soldCount', '$reservedCount'] }, capacity] } });
    }
    const updated = await this.ticketTypeModel.findOneAndUpdate(filter, { $set: set }, { new: true, session }).exec();
    if (!updated) {
      const current = await this.ticketTypeModel.findById(tt._id, { soldCount: 1, reservedCount: 1 }).session(session).lean().exec();
      const floor = (current?.soldCount ?? 0) + (current?.reservedCount ?? 0);
      throw AppException.conflict(
        ErrorCode.CapacityReductionNotAllowed,
        `Capacity can't go below ${floor}: that many tickets are already sold or held in checkout.`,
        { minimumCapacity: floor },
      );
    }
    if (capacityChanging) {
      await this.audit.record(
        {
          actorId,
          actorType: ActorType.User,
          action: AuditAction.TicketTypeCapacitySet,
          targetType: 'TicketType',
          targetId: tt.id,
          before: { capacity: tt.capacity },
          after: { capacity: updated.capacity },
          metadata: { eventId: event.id, reason: locked ? 'host_reduction_after_publish' : 'host_edit_before_publish' },
        },
        session,
      );
    }
    return updated;
  }

  refreshEvent(eventId: Types.ObjectId | string): Promise<void> {
    return this.availability.refresh(eventId);
  }

  async hasSales(eventId: Types.ObjectId): Promise<boolean> {
    return !!(await this.ticketTypeModel.exists({ eventId, $or: [{ soldCount: { $gt: 0 } }, { reservedCount: { $gt: 0 } }, { firstSoldAt: { $ne: null } }] }));
  }

  private validate(
    dto: Pick<CreateTicketTypeDto, 'capacity' | 'salesStartAt' | 'salesEndAt' | 'minPerOrder' | 'maxPerOrder' | 'name'>,
    event: EventDocument,
  ): void {
    if (!Number.isInteger(dto.capacity) || dto.capacity < 1) throw AppException.badRequest(ErrorCode.ValidationFailed, `${dto.name}: capacity must be a positive whole number`);
    const min = dto.minPerOrder ?? 1;
    const max = dto.maxPerOrder ?? 10;
    if (min > max) throw AppException.badRequest(ErrorCode.ValidationFailed, `${dto.name}: minimum per order cannot exceed maximum per order`);
    if (dto.salesStartAt && dto.salesEndAt && dto.salesEndAt <= dto.salesStartAt) {
      throw AppException.badRequest(ErrorCode.ValidationFailed, `${dto.name}: sales end must be after sales start`);
    }
    if (dto.salesEndAt && dto.salesEndAt > event.endAt) {
      throw AppException.badRequest(ErrorCode.ValidationFailed, `${dto.name}: sales cannot continue after the event ends`);
    }
  }

  private assertEventEditable(event: EventDocument): void {
    if (NON_EDITABLE_EVENT_STATUSES.includes(event.status)) {
      throw AppException.unprocessable(ErrorCode.EventInvalidTransition, `Ticket types cannot be changed while the event is ${event.status}`);
    }
  }
}
