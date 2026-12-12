import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { EventStatus, FeeBearer, RefundPolicyType } from '../../../common/enums';

export enum QuestionType {
  Text = 'TEXT',
  Select = 'SELECT',
  Number = 'NUMBER',
}

@Schema({ _id: false })
export class Venue {
  @Prop({ trim: true, maxlength: 160 }) name?: string;
  @Prop({ trim: true, maxlength: 300 }) address?: string;
  /** City name as shown; `citySlug` on the event is used for filtering. */
  @Prop({ trim: true, maxlength: 80 }) city?: string;
  @Prop({ trim: true, maxlength: 80 }) state?: string;
  @Prop({ default: 'NG', maxlength: 2 }) country!: string;
  @Prop({ maxlength: 500 }) mapUrl?: string;
}
export const VenueSchema = SchemaFactory.createForClass(Venue);

@Schema({ _id: false })
export class RefundPolicy {
  @Prop({ type: String, enum: RefundPolicyType, required: true }) type!: RefundPolicyType;
  @Prop({ type: Date }) refundDeadline?: Date | null;
  /** FULL_REFUND ("REFUNDABLE") only: requests close this many hours before the event starts. */
  @Prop({ type: Number, min: 0 }) refundCutoffHours?: number | null;
}
export const RefundPolicySchema = SchemaFactory.createForClass(RefundPolicy);

@Schema({ _id: false })
export class CustomQuestion {
  /** Stable key used in order answers (e.g. "tshirt_size"). */
  @Prop({ required: true, match: /^[a-z0-9_]{1,40}$/ }) key!: string;
  @Prop({ required: true, maxlength: 200 }) label!: string;
  @Prop({ type: String, enum: QuestionType, required: true }) type!: QuestionType;
  @Prop({ type: [String], default: [] }) options!: string[];
  @Prop({ default: false }) required!: boolean;
}
export const CustomQuestionSchema = SchemaFactory.createForClass(CustomQuestion);

@Schema({ _id: false })
export class ReminderState {
  @Prop({ type: Date }) dayBeforeQueuedAt?: Date | null;
  @Prop({ type: Date }) morningOfQueuedAt?: Date | null;
}
export const ReminderStateSchema = SchemaFactory.createForClass(ReminderState);

@Schema({ collection: 'events', timestamps: true })
export class Event {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  hostId!: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 150 })
  title!: string;

  @Prop({ required: true, unique: true })
  slug!: string;

  @Prop({ required: true, maxlength: 10000 })
  description!: string;

  @Prop({ type: Types.ObjectId, ref: 'Category', required: true })
  categoryId!: Types.ObjectId;

  @Prop({ type: VenueSchema, default: () => ({}) })
  venue!: Venue;

  /** Normalised city slug for filtering, e.g. "lagos". Null for virtual events. */
  @Prop({ type: String, index: true })
  citySlug?: string | null;

  @Prop({ default: false })
  isVirtual!: boolean;

  /** Joining link for virtual events. Only revealed to ticket holders. */
  @Prop({ type: String, select: false })
  onlineUrl?: string | null;

  @Prop({ required: true })
  startAt!: Date;

  @Prop({ required: true })
  endAt!: Date;

  @Prop({ default: 'Africa/Lagos' })
  timezone!: string;

  @Prop()
  bannerUrl?: string;

  @Prop({ type: [String], default: [] })
  gallery!: string[];

  @Prop({ type: String, enum: EventStatus, default: EventStatus.Draft })
  status!: EventStatus;

  @Prop({ type: RefundPolicySchema, default: () => ({ type: RefundPolicyType.NoRefunds }) })
  refundPolicy!: RefundPolicy;

  @Prop({ type: String, enum: FeeBearer, default: FeeBearer.Buyer })
  feeBearer!: FeeBearer;

  @Prop({ type: [CustomQuestionSchema], default: [] })
  customQuestions!: CustomQuestion[];

  /** Denormalised from active ticket types for price filtering. */
  @Prop({ default: 0 })
  minPriceMinor!: number;

  @Prop({ default: 0 })
  maxPriceMinor!: number;

  @Prop({ default: 'NGN' })
  currency!: string;

  @Prop({ type: Date }) publishedAt?: Date | null;
  @Prop({ type: Date }) cancelledAt?: Date | null;
  @Prop({ type: String, maxlength: 1000 }) cancellationReason?: string | null;
  @Prop({ type: Date }) suspendedAt?: Date | null;
  @Prop({ type: String, maxlength: 1000 }) suspensionReason?: string | null;
  @Prop({ type: String, maxlength: 1000 }) reviewNote?: string | null;

  @Prop({ default: false })
  isFeatured!: boolean;

  @Prop({ default: 0 })
  featuredRank!: number;

  @Prop({ type: ReminderStateSchema, default: () => ({}) })
  reminders!: ReminderState;

  createdAt!: Date;
  updatedAt!: Date;
}

export type EventDocument = HydratedDocument<Event>;
export const EventSchema = SchemaFactory.createForClass(Event);
EventSchema.index({ status: 1, startAt: 1 });
EventSchema.index({ hostId: 1, createdAt: -1 });
EventSchema.index({ citySlug: 1, status: 1, startAt: 1 });
EventSchema.index({ categoryId: 1, status: 1, startAt: 1 });
EventSchema.index({ isFeatured: 1, featuredRank: 1 });
EventSchema.index({ status: 1, endAt: 1 });
EventSchema.index({ title: 'text', description: 'text' }, { weights: { title: 5, description: 1 } });
