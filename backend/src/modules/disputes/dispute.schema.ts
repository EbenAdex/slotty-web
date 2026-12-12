import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export const DISPUTE_STATUSES = ['AWAITING_MERCHANT_FEEDBACK', 'AWAITING_BANK_FEEDBACK', 'PENDING', 'RESOLVED'] as const;
export const DISPUTE_RESOLUTIONS = ['MERCHANT_ACCEPTED', 'DECLINED'] as const;

/**
 * A Paystack charge-back. Paystack is the source of truth: this record is
 * refreshed from the provider on every webhook and sync, and only adds
 * Slotty's links (order, event, host) and what admins did.
 */
@Schema({ collection: 'disputes', timestamps: true })
export class Dispute {
  @Prop({ required: true, unique: true }) providerDisputeId!: string;
  @Prop({ required: true }) paymentReference!: string;
  @Prop({ type: Types.ObjectId, ref: 'Order' }) orderId?: Types.ObjectId | null;
  @Prop({ type: Types.ObjectId, ref: 'Event' }) eventId?: Types.ObjectId | null;
  @Prop({ type: Types.ObjectId, ref: 'User' }) hostId?: Types.ObjectId | null;
  @Prop({ type: String }) buyerEmail?: string | null;
  @Prop({ required: true, min: 0 }) transactionAmountMinor!: number;
  @Prop({ default: 0, min: 0 }) refundAmountMinor!: number;
  @Prop({ default: 'NGN' }) currency!: string;
  @Prop({ type: String, enum: DISPUTE_STATUSES, required: true }) status!: (typeof DISPUTE_STATUSES)[number];
  @Prop({ type: String, enum: DISPUTE_RESOLUTIONS }) resolution?: (typeof DISPUTE_RESOLUTIONS)[number] | null;
  @Prop({ type: String }) category?: string | null;
  @Prop({ type: Date }) dueAt?: Date | null;
  @Prop({ type: Date }) resolvedAt?: Date | null;
  @Prop({ required: true }) providerCreatedAt!: Date;
  @Prop({ default: false }) evidenceSubmitted!: boolean;
  @Prop({ type: Date }) evidenceSubmittedAt?: Date | null;
  @Prop({ type: Types.ObjectId, ref: 'User' }) evidenceSubmittedBy?: Types.ObjectId | null;
  @Prop({ type: String, maxlength: 2000 }) evidenceNote?: string | null;
  /** Lost-dispute consequences (tickets cancelled, order refunded, host escrow reduced) applied once. */
  @Prop({ default: false }) lossApplied!: boolean;
  createdAt!: Date;
  updatedAt!: Date;
}

export type DisputeDocument = HydratedDocument<Dispute>;
export const DisputeSchema = SchemaFactory.createForClass(Dispute);
DisputeSchema.index({ status: 1, dueAt: 1 });
DisputeSchema.index({ orderId: 1 });
DisputeSchema.index({ providerCreatedAt: -1 });
