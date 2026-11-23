import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { CheckInResult, TicketStatus } from '../../../common/enums';

/**
 * One admission. `publicId` is random (not derived from the database id) and
 * is what appears in the QR code together with an HMAC signature. The QR
 * contains no personal data.
 */
@Schema({ collection: 'tickets', timestamps: true })
export class Ticket {
  @Prop({ required: true, unique: true })
  publicId!: string;

  @Prop({ type: Types.ObjectId, ref: 'Order', required: true })
  orderId!: Types.ObjectId;

  /** Position within the order (0-based). With orderId, makes duplicate issuance impossible. */
  @Prop({ required: true, min: 0 })
  seq!: number;

  @Prop({ type: Types.ObjectId, ref: 'Event', required: true })
  eventId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'TicketType', required: true })
  ticketTypeId!: Types.ObjectId;

  @Prop({ required: true })
  ticketTypeName!: string;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  ownerUserId!: Types.ObjectId;

  @Prop({ required: true, maxlength: 120 })
  holderName!: string;

  @Prop({ required: true, min: 0 })
  unitPriceMinor!: number;

  /** Random per-ticket nonce mixed into the QR signature; rotating it invalidates old QR images. */
  @Prop({ required: true, select: false })
  qrNonce!: string;

  @Prop({ type: String, enum: TicketStatus, default: TicketStatus.Valid })
  status!: TicketStatus;

  @Prop({ type: Date }) usedAt?: Date | null;
  @Prop({ type: Types.ObjectId, ref: 'User' }) scannedBy?: Types.ObjectId | null;
  @Prop({ type: String }) scannedDeviceId?: string | null;
  @Prop({ type: Date }) refundedAt?: Date | null;
  @Prop({ type: Date }) cancelledAt?: Date | null;

  createdAt!: Date;
}

export type TicketDocument = HydratedDocument<Ticket>;
export const TicketSchema = SchemaFactory.createForClass(Ticket);
TicketSchema.index({ orderId: 1, seq: 1 }, { unique: true });
TicketSchema.index({ eventId: 1, status: 1 });
TicketSchema.index({ ownerUserId: 1, createdAt: -1 });
TicketSchema.index({ eventId: 1, holderName: 1 });

/** Every scan attempt, accepted or not. Basis for "already used by whom" and ticket history. */
@Schema({ collection: 'check_in_logs', timestamps: { createdAt: true, updatedAt: false } })
export class CheckInLog {
  @Prop({ type: Types.ObjectId, ref: 'Ticket' }) ticketId?: Types.ObjectId | null;
  @Prop({ type: Types.ObjectId, ref: 'Event', required: true }) gateEventId!: Types.ObjectId;
  @Prop({ type: Types.ObjectId, ref: 'User', required: true }) scannedBy!: Types.ObjectId;
  @Prop({ type: String, enum: CheckInResult, required: true }) result!: CheckInResult;
  @Prop({ required: true }) scannedAt!: Date;
  @Prop({ type: String }) deviceId?: string | null;
  /** True when the scan happened on a device without connectivity and was synced later. */
  @Prop({ default: false }) offline!: boolean;
  createdAt!: Date;
}

export type CheckInLogDocument = HydratedDocument<CheckInLog>;
export const CheckInLogSchema = SchemaFactory.createForClass(CheckInLog);
CheckInLogSchema.index({ ticketId: 1, createdAt: -1 });
CheckInLogSchema.index({ gateEventId: 1, createdAt: -1 });
