import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { EventStatus } from '../../common/enums';
import { Event } from '../events/schemas/event.schema';
import { TicketType } from './schemas/ticket-type.schema';

/**
 * Keeps event-level derived fields in step with ticket types: the price range
 * used for filtering and the SOLD_OUT display status. SOLD_OUT is cosmetic:
 * the hard limit is enforced per ticket type by InventoryService, so a stale
 * status here can never cause overselling.
 */
@Injectable()
export class EventAvailabilityService {
  constructor(
    @InjectModel(Event.name) private readonly eventModel: Model<Event>,
    @InjectModel(TicketType.name) private readonly ticketTypeModel: Model<TicketType>,
  ) {}

  async refresh(eventId: Types.ObjectId | string): Promise<void> {
    const id = new Types.ObjectId(String(eventId));
    const types = await this.ticketTypeModel.find({ eventId: id, isActive: true }, { priceMinor: 1, capacity: 1, soldCount: 1, reservedCount: 1 }).lean().exec();
    const prices = types.map((t) => t.priceMinor);
    await this.eventModel.updateOne(
      { _id: id },
      { $set: { minPriceMinor: prices.length ? Math.min(...prices) : 0, maxPriceMinor: prices.length ? Math.max(...prices) : 0 } },
    );
    const soldOut = types.length > 0 && types.every((t) => t.soldCount + t.reservedCount >= t.capacity);
    // Conditional transitions only, so we never overwrite e.g. CANCELLED or SUSPENDED.
    if (soldOut) {
      await this.eventModel.updateOne({ _id: id, status: EventStatus.Published }, { $set: { status: EventStatus.SoldOut } });
    } else {
      await this.eventModel.updateOne({ _id: id, status: EventStatus.SoldOut }, { $set: { status: EventStatus.Published } });
    }
  }
}
