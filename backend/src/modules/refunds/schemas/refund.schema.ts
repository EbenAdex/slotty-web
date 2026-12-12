import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { RefundInitiator, RefundStatus } from '../../../common/enums';

@Schema({ collection: 'refunds', timestamps: true })
export class Refund {
  @Prop({ type: Types.ObjectId, ref: 'Order', required: true, index: true }) orderId!: Types.ObjectId;
  @Prop({ type: Types.ObjectId, ref: 'Event', required: true, index: true }) eventId!: Types.ObjectId;
  @Prop({ type: Types.ObjectId, ref: 'User', required: true }) buyerUserId!: Types.ObjectId;
  @Prop({ type: Types.ObjectId, ref: 'User', required: true }) hostId!: Types.ObjectId;
  /** Tickets covered by this refund. Empty for paid-but-unfulfilled orders (no tickets were issued). */
  @Prop({ type: [{ type: Types.ObjectId, ref: 'Ticket' }], default: [] }) ticketIds!: Types.ObjectId[];
  /** Amount returned to the buyer. Computed server-side. */
  @Prop({ required: true, min: 1 }) amountMinor!: number;
  /** Amount deducted from the host's earnings. */
  @Prop({ required: true, min: 0 }) hostDeductionMinor!: number;
  @Prop({ default: 'NGN' }) currency!: string;
  @Prop({ required: true, maxlength: 1000 }) reason!: string;
  @Prop({ type: String, enum: RefundStatus, default: RefundStatus.Requested }) status!: RefundStatus;
  @Prop({ type: String, enum: RefundInitiator, required: true }) initiator!: RefundInitiator;
  @Prop({ type: Types.ObjectId, ref: 'User' }) requestedBy?: Types.ObjectId | null;
  @Prop({ type: Types.ObjectId, ref: 'User' }) approvedBy?: Types.ObjectId | null;
  @Prop({ type: Types.ObjectId, ref: 'User' }) secondApprovedBy?: Types.ObjectId | null;
  @Prop({ type: Types.ObjectId, ref: 'User' }) rejectedBy?: Types.ObjectId | null;
  @Prop({ type: String, maxlength: 1000 }) decisionNote?: string | null;
  /** Admin confirmed the refund with the host before approving (buyer-requested refunds). */
  @Prop({ default: false }) hostVerified!: boolean;
  @Prop({ type: String, maxlength: 1000 }) hostVerificationNote?: string | null;
  @Prop({ type: String }) providerRefundId?: string | null;
  @Prop({ type: Date }) processedAt?: Date | null;
  @Prop({ type: String, maxlength: 500 }) failureReason?: string | null;
  @Prop({ default: 0 }) attempts!: number;
  /** Tickets voided and order totals updated. Never applied twice, even across retries. */
  @Prop({ default: false }) ledgerApplied!: boolean;
  createdAt!: Date;
}

export type RefundDocument = HydratedDocument<Refund>;
export const RefundSchema = SchemaFactory.createForClass(Refund);
RefundSchema.index({ status: 1, createdAt: 1 });
RefundSchema.index({ hostId: 1, status: 1 });
RefundSchema.index({ providerRefundId: 1 }, { sparse: true });
