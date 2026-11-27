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

  @Prop({ required: true, min: 0 }) subtotalMinor!: number;
  @Prop({ required: true, min: 0 }) feeMinor!: number;
  @Prop({ required: true, min: 0 }) totalMinor!: number;
  /** Host earnings before refunds. Can be negative only if a host absorbs fees on free tickets. */
  @Prop({ required: true }) hostNetMinor!: number;
  @Prop({ type: String, enum: FeeBearer, required: true }) feeBearer!: FeeBearer;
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

  /** Set when a paid order is fulfilled. See SettlementMode. Null for free and unpaid orders. */
  @Prop({ type: String, enum: SettlementMode })
  settlementMode?: SettlementMode | null;

  /** Host subaccount (ACCT_...) the payment was split to, for DIRECT_SPLIT_SETTLED orders. */
  @Prop({ type: String })
  settlementSubaccountCode?: string | null;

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
