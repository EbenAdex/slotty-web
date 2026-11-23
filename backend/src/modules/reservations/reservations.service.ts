import { Global, Injectable, Module } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';
import { ReservationStatus } from '../../common/enums';
import { InventoryLine, InventoryService } from '../ticket-types/inventory.service';
import { Reservation, ReservationDocument } from './schemas/reservation.schema';

/**
 * Reservation lifecycle. Each state change is a compare-and-set on `status`
 * executed in the same transaction as the matching counter change, so a
 * reservation's quantities are released or converted exactly once even if
 * an expiry job, a webhook and a user cancellation race each other.
 */
@Injectable()
export class ReservationsService {
  constructor(
    @InjectModel(Reservation.name) private readonly reservationModel: Model<Reservation>,
    private readonly inventory: InventoryService,
  ) {}

  /** Holds inventory and records the reservation. Must run inside the checkout transaction. */
  async create(
    input: { orderId: Types.ObjectId; eventId: Types.ObjectId; lines: InventoryLine[]; expiresAt: Date },
    session: ClientSession,
  ): Promise<ReservationDocument> {
    await this.inventory.reserve(input.lines, session);
    const [reservation] = await this.reservationModel.create(
      [{ orderId: input.orderId, eventId: input.eventId, items: input.lines, expiresAt: input.expiresAt }],
      { session },
    );
    return reservation;
  }

  /** ACTIVE -> RELEASED and gives the quantities back. Returns false if it was not active. */
  async release(orderId: Types.ObjectId, reason: string, session: ClientSession): Promise<boolean> {
    const reservation = await this.reservationModel
      .findOneAndUpdate(
        { orderId, status: ReservationStatus.Active },
        { $set: { status: ReservationStatus.Released, releasedAt: new Date(), releaseReason: reason } },
        { new: true, session },
      )
      .exec();
    if (!reservation) return false;
    await this.inventory.release(reservation.items, session);
    return true;
  }

  /** ACTIVE -> CONVERTED and moves quantities from reserved to sold. Returns false if it was not active. */
  async convert(orderId: Types.ObjectId, session: ClientSession): Promise<boolean> {
    const reservation = await this.reservationModel
      .findOneAndUpdate(
        { orderId, status: ReservationStatus.Active },
        { $set: { status: ReservationStatus.Converted, convertedAt: new Date() } },
        { new: true, session },
      )
      .exec();
    if (!reservation) return false;
    await this.inventory.convertReservedToSold(reservation.items, session);
    return true;
  }

  findExpiredActive(before: Date, limit: number): Promise<ReservationDocument[]> {
    return this.reservationModel.find({ status: ReservationStatus.Active, expiresAt: { $lte: before } }).limit(limit).exec();
  }

  findByOrder(orderId: Types.ObjectId): Promise<ReservationDocument | null> {
    return this.reservationModel.findOne({ orderId }).exec();
  }
}

@Global()
@Module({ providers: [ReservationsService], exports: [ReservationsService] })
export class ReservationsModule {}
