import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { FeeBearer, OrderStatus, SettlementMode } from '../../../common/enums';
import { RefundPolicy, RefundPolicySchema } from '../../events/schemas/event.schema';

@Schema({ _id: false })
export class OrderItem {
  @Prop({ type: Types.ObjectId, ref: 'TicketType', required: true }) ticketTypeId!: Types.ObjectId;
  /** Snapshot at purchase time; later edits to the ticket type do not change past orders. */
  @Prop({ required: true }) name!: string;
  @Prop({ required: true, min: 0 }) unitPriceMinor!: number;
  @Prop({ required: true, min: 1 }) quantity!: number;
}
export const OrderItemSchema = SchemaFactory.createForClass(OrderItem);

@Schema({ _id: false })
export class BuyerDetails {
  @Prop({ required: true, maxlength: 120 }) name!: string;
  @Prop({ required: true, lowercase: true }) email!: string;
  @Prop({ type: String }) phone?: string | null;
}
export const BuyerDetailsSchema = SchemaFactory.createForClass(BuyerDetails);

@Schema({ _id: false })
export class QuestionAnswer {
  @Prop({ required: true }) key!: string;
  @Prop({ required: true, maxlength: 500 }) value!: string;
}
export const QuestionAnswerSchema = SchemaFactory.createForClass(QuestionAnswer);

@Schema({ collection: 'orders', timestamps: true })
export class Order {
  /** Public order reference, e.g. SLT-7K3M9QX2. Also used as the first payment reference. */
  @Prop({ required: true, unique: true })
  reference!: string;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  userId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Event', required: true })
  eventId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  hostId!: Types.ObjectId;

  @Prop({ type: [OrderItemSchema], required: true })
  items!: OrderItem[];

  @Prop({ type: BuyerDetailsSchema, required: true })
  buyer!: BuyerDetails;

  @Prop({ type: [QuestionAnswerSchema], default: [] })
  answers!: QuestionAnswer[];

  /** Ticket face value (API: ticketSubtotalMinor). */
  @Prop({ required: true, min: 0 }) subtotalMinor!: number;
  /** Slotty's fee (commission), 5% by default, paid by the host or buyer per feeBearer; never refunded (API: slottyFeeMinor). */
  @Prop({ required: true, min: 0 }) feeMinor!: number;
  /** Paystack processing fee charged to the buyer on top (estimate at local card rates); 0 when the host absorbs it. Never refunded. */
  @Prop({ default: 0, min: 0 }) processingFeeMinor!: number;
  /** What the buyer is charged (API: grossChargedMinor). */
  @Prop({ required: true, min: 0 }) totalMinor!: number;
  /** Paystack's actual processing fee, set when the payment is confirmed; deducted from the host; never refunded. */
  @Prop({ type: Number }) paystackFeeMinor?: number | null;
  /**
   * Host allocation held in escrow (API: hostNetAllocationMinor):
   * totalMinor - feeMinor - paystackFeeMinor once paid. Before payment it is the estimate without Paystack's fee.
   */
  @Prop({ required: true }) hostNetMinor!: number;
  @Prop({ type: String, enum: FeeBearer, required: true }) feeBearer!: FeeBearer;
  /** How the host's share was settled; set from Paystack's verification when paid. */
  @Prop({ type: String, enum: SettlementMode, default: SettlementMode.Escrow }) settlementMode!: SettlementMode;
  /**
   * INSTANT only: what Paystack settled straight to the host's subaccount.
   * Anything later refunded or lost in a dispute on this order is recovered
   * from the host (see PayoutsService.balance).
   */
  @Prop({ default: 0, min: 0 }) directSettledMinor!: number;
  /** Director code applied at checkout (Slotty fee reduced). Null when none. */
  @Prop({ type: String }) directorCode?: string | null;
  @Prop({ type: Types.ObjectId, ref: 'Director' }) directorId?: Types.ObjectId | null;
  @Prop({ type: Types.ObjectId, ref: 'DirectorCode' }) directorCodeId?: Types.ObjectId | null;
  /** Slotty fee before the director discount; feeMinor is the discounted fee. */
  @Prop({ type: Number }) standardFeeMinor?: number | null;
  @Prop({ default: 'NGN' }) currency!: string;
  @Prop({ required: true, min: 1 }) ticketCount!: number;

  @Prop({ type: String, enum: OrderStatus, default: OrderStatus.Pending })
  status!: OrderStatus;

  /** Client supplied key that makes checkout retries safe. Unique per buyer. */
  @Prop({ type: String })
  idempotencyKey?: string | null;

  /** When the inventory reservation lapses if unpaid. */
  @Prop({ type: Date })
  expiresAt?: Date | null;

  @Prop({ type: Date }) paidAt?: Date | null;
  @Prop({ type: Date }) failedAt?: Date | null;
  @Prop({ type: String }) failureReason?: string | null;

  /** Total refunded to the buyer so far. */
  @Prop({ default: 0, min: 0 }) refundedMinor!: number;
  /** Portion of refunds deducted from the host's earnings. */
  @Prop({ default: 0, min: 0 }) hostRefundedMinor!: number;

  @Prop({ type: String }) paymentReference?: string | null;

  /** Payment attempts allocated so far (atomic counter; attempt N uses reference "<reference>-N" for N > 1). */
  @Prop({ type: Number }) paymentAttempts?: number;

  /**
   * First time the provider reported this order as paid (signed charge.success
   * webhook or a successful verify), set before tickets are issued. An order
   * with this set but not PAID is "stuck": charged, no tickets yet.
   */
  @Prop({ type: Date })
  providerPaidAt?: Date | null;

  /**
   * Bumped inside every refund-request transaction for this order, so two
   * concurrent refund requests write-conflict and are serialised.
   */
  @Prop({ default: 0 }) refundSeq!: number;

  /**
   * The event's refund policy as shown at purchase time. Refund eligibility
   * uses this snapshot, so a host changing the policy later cannot remove
   * rights a buyer already paid for.
   */
  @Prop({ type: RefundPolicySchema, required: true })
  refundPolicy!: RefundPolicy;

  createdAt!: Date;
  updatedAt!: Date;
}

export type OrderDocument = HydratedDocument<Order>;
export const OrderSchema = SchemaFactory.createForClass(Order);
OrderSchema.index(
  { userId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } },
);
OrderSchema.index({ userId: 1, createdAt: -1 });
OrderSchema.index({ eventId: 1, status: 1 });
OrderSchema.index({ hostId: 1, status: 1, paidAt: -1 });
OrderSchema.index({ status: 1, expiresAt: 1 });
OrderSchema.index({ userId: 1, eventId: 1, status: 1 });
OrderSchema.index({ 'buyer.email': 1 });
// Admin order console: newest first, by status, and exact lookups.
OrderSchema.index({ createdAt: -1 });
OrderSchema.index({ paidAt: -1 }, { partialFilterExpression: { paidAt: { $type: 'date' } } });
OrderSchema.index({ status: 1, createdAt: -1 });
OrderSchema.index({ paymentReference: 1 }, { partialFilterExpression: { paymentReference: { $type: 'string' } } });
OrderSchema.index({ 'buyer.phone': 1 }, { partialFilterExpression: { 'buyer.phone': { $type: 'string' } } });
OrderSchema.index({ providerPaidAt: 1, status: 1 }, { partialFilterExpression: { providerPaidAt: { $type: 'date' } } });
// Unpaid checkouts holding a director code (counted against its maxUses).
OrderSchema.index({ directorCodeId: 1, status: 1, expiresAt: 1 }, { partialFilterExpression: { directorCodeId: { $type: 'objectId' } } });
