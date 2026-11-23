import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { ReservationStatus } from '../../../common/enums';

@Schema({ _id: false })
export class ReservationItem {
  @Prop({ type: Types.ObjectId, ref: 'TicketType', required: true }) ticketTypeId!: Types.ObjectId;
  @Prop({ required: true, min: 1 }) quantity!: number;
}
export const ReservationItemSchema = SchemaFactory.createForClass(ReservationItem);

/**
 * Inventory held for an order during checkout. While ACTIVE, its quantities
 * are included in each ticket type's `reservedCount`. It leaves ACTIVE exactly
 * once, via a compare-and-set on `status`: CONVERTED (paid; reserved -> sold)
 * or RELEASED (expired, failed or cancelled; reserved count given back).
 */
@Schema({ collection: 'reservations', timestamps: true })
export class Reservation {
  @Prop({ type: Types.ObjectId, ref: 'Order', required: true, unique: true })
  orderId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Event', required: true })
  eventId!: Types.ObjectId;

  @Prop({ type: [ReservationItemSchema], required: true })
  items!: ReservationItem[];

  @Prop({ type: String, enum: ReservationStatus, default: ReservationStatus.Active })
  status!: ReservationStatus;

  @Prop({ required: true })
  expiresAt!: Date;

  @Prop({ type: Date }) convertedAt?: Date | null;
  @Prop({ type: Date }) releasedAt?: Date | null;
  @Prop({ type: String }) releaseReason?: string | null;

  createdAt!: Date;
}

export type ReservationDocument = HydratedDocument<Reservation>;
export const ReservationSchema = SchemaFactory.createForClass(Reservation);
ReservationSchema.index({ status: 1, expiresAt: 1 });
ReservationSchema.index({ eventId: 1, status: 1 });
