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

  /** Validates host capacity limits and dates, then creates ticket types (inside the caller's transaction). */
  async createMany(event: EventDocument, dtos: CreateTicketTypeDto[], session: ClientSession): Promise<TicketTypeDocument[]> {
    const cap = await this.capacityCapFor(event.hostId, session);
    dtos.forEach((dto) => this.validate(dto, event, cap));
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
   * Updates a ticket type. Capacity rules (spec 6.7):
   *  - Before the first sale the host may set any capacity within their cap,
   *    but never below what is currently held in checkouts.
   *  - After the first sale capacity cannot be edited directly: increases go
   *    through a capacity request; decreases are never allowed.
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
    if (capacityChanging) {
      const locked = !!tt.firstSoldAt || tt.soldCount > 0;
      if (locked) {
        throw AppException.unprocessable(
          ErrorCode.CapacityReductionNotAllowed,
          dto.capacity! > tt.capacity
            ? 'Tickets have been sold, so capacity can only be increased through a capacity request'
            : 'Capacity cannot be reduced after tickets have been sold',
        );
      }
    }
    this.validate(merged, event, await this.capacityCapFor(event.hostId, session));

    const { capacity, ...rest } = dto;
    const set: Record<string, unknown> = { ...rest };
    if (dto.name) set.name = dto.name.trim();

    const filter: Record<string, unknown> = { _id: tt._id };
    if (capacityChanging) {
      set.capacity = capacity;
      // Atomic: only applies if still unsold and the new capacity covers current holds.
      Object.assign(filter, { soldCount: 0, firstSoldAt: null, reservedCount: { $lte: capacity } });
    }
    const updated = await this.ticketTypeModel.findOneAndUpdate(filter, { $set: set }, { new: true, session }).exec();
    if (!updated) {
      throw AppException.conflict(
        ErrorCode.CapacityReductionNotAllowed,
        'Capacity cannot be set below tickets already sold or held in checkout',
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
          metadata: { eventId: event.id, reason: 'host_edit_before_first_sale' },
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

  private async capacityCapFor(hostId: Types.ObjectId, session?: ClientSession): Promise<number | null> {
    return this.hosts.capacityCapFor(await this.hosts.getByUserId(hostId, session));
  }

  private validate(
    dto: Pick<CreateTicketTypeDto, 'capacity' | 'salesStartAt' | 'salesEndAt' | 'minPerOrder' | 'maxPerOrder' | 'name'>,
    event: EventDocument,
    cap: number | null,
  ): void {
    if (cap !== null && dto.capacity > cap) {
      throw AppException.unprocessable(
        ErrorCode.CapacityLimitExceeded,
        `Your account can offer up to ${cap} tickets per ticket type. Get verified or request more capacity after publishing.`,
        { maxCapacity: cap },
      );
    }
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
