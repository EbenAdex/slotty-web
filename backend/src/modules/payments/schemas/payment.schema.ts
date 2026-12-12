import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { PaymentStatus } from '../../../common/enums';

/**
 * A payment attempt with the provider. Card data never touches Slotty: we
 * store only the provider reference, amounts, status and channel.
 */
@Schema({ collection: 'payments', timestamps: true })
export class Payment {
  @Prop({ type: Types.ObjectId, ref: 'Order', required: true, index: true })
  orderId!: Types.ObjectId;

  @Prop({ required: true, default: 'paystack' })
  provider!: string;

  /** Unique transaction reference sent to the provider. */
  @Prop({ required: true, unique: true })
  reference!: string;

  @Prop({ required: true, min: 0 })
  amountMinor!: number;

  @Prop({ default: 'NGN' })
  currency!: string;

  @Prop({ type: String, enum: PaymentStatus, default: PaymentStatus.Initialized })
  status!: PaymentStatus;

  @Prop()
  authorizationUrl?: string;

  @Prop()
  accessCode?: string;


  @Prop({ type: String }) providerTransactionId?: string | null;
  /** Amount the provider reports as actually paid. */
  @Prop({ type: Number }) paidAmountMinor?: number | null;
  /** Paystack's processing fee on this transaction, as reported by verification (kobo). */
  @Prop({ type: Number }) providerFeeMinor?: number | null;
  /** Instant settlement: subaccount this attempt was split with, and Slotty's flat share. Null = escrow. */
  @Prop({ type: String }) splitSubaccountCode?: string | null;
  @Prop({ type: Number }) splitTransactionChargeMinor?: number | null;
  @Prop({ type: String }) channel?: string | null;
  @Prop({ type: String, maxlength: 300 }) gatewayResponse?: string | null;
  @Prop({ type: Date }) paidAt?: Date | null;
  @Prop({ type: String }) failureReason?: string | null;
  /** Provider re-checks done by reconciliation (see RECHECK_DELAYS_MS). */
  @Prop({ default: 0 }) checkCount!: number;
  /** Next reconciliation check; null once checks are exhausted. */
  @Prop({ type: Date }) nextCheckAt?: Date | null;
  /** How the success was established: webhook or server-side verification. */
  @Prop({ type: String }) confirmedVia?: 'WEBHOOK' | 'VERIFY' | 'RECONCILIATION' | null;

  createdAt!: Date;
  updatedAt!: Date;
}

export type PaymentDocument = HydratedDocument<Payment>;
export const PaymentSchema = SchemaFactory.createForClass(Payment);
PaymentSchema.index({ status: 1, createdAt: 1 });
PaymentSchema.index({ status: 1, nextCheckAt: 1 });

export enum WebhookEventStatus {
  Received = 'RECEIVED',
  Processed = 'PROCESSED',
  Ignored = 'IGNORED',
  Failed = 'FAILED',
}

/**
 * Webhook deliveries, deduplicated by a unique key. The raw payload is NOT
 * stored (it contains customer data); only what is needed for idempotency
 * and debugging.
 */
@Schema({ collection: 'webhook_events', timestamps: true })
export class WebhookEvent {
  @Prop({ required: true }) provider!: string;
  @Prop({ required: true }) dedupeKey!: string;
  @Prop({ required: true }) eventType!: string;
  @Prop() reference?: string;
  @Prop({ type: String, enum: WebhookEventStatus, default: WebhookEventStatus.Received })
  status!: WebhookEventStatus;
  @Prop({ default: 1 }) deliveries!: number;
  @Prop({ type: Date }) processedAt?: Date | null;
  @Prop({ type: String, maxlength: 1000 }) error?: string | null;
  createdAt!: Date;
}

export type WebhookEventDocument = HydratedDocument<WebhookEvent>;
export const WebhookEventSchema = SchemaFactory.createForClass(WebhookEvent);
WebhookEventSchema.index({ provider: 1, dedupeKey: 1 }, { unique: true });
WebhookEventSchema.index({ status: 1, createdAt: -1 });
