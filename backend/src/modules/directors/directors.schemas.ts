import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export const DIRECTOR_CODE_PURPOSES = ['REGISTRATION', 'CHECKOUT_FEE', 'BOTH'] as const;
export type DirectorCodePurpose = (typeof DIRECTOR_CODE_PURPOSES)[number];

export const ATTRIBUTION_EVENTS = ['SIGNUP', 'HOST_ONBOARD', 'CHECKOUT'] as const;
export type AttributionEvent = (typeof ATTRIBUTION_EVENTS)[number];

/** Slotty's maximum number of active directors. */
export const MAX_ACTIVE_DIRECTORS = 5;

/** One of the (at most 5) designated Slotty directors. */
@Schema({ collection: 'directors', timestamps: true })
export class Director {
  @Prop({ required: true, trim: true, maxlength: 120 }) name!: string;
  @Prop({ type: String, trim: true, lowercase: true, maxlength: 254 }) email?: string | null;
  @Prop({ type: String, trim: true, maxlength: 20 }) phone?: string | null;
  /** Optional link to the director's own Slotty account. */
  @Prop({ type: Types.ObjectId, ref: 'User' }) userId?: Types.ObjectId | null;
  /** Inactive directors keep their history but cannot get new codes, and free a slot. */
  @Prop({ default: true }) isActive!: boolean;
  createdAt!: Date;
  updatedAt!: Date;
}
export type DirectorDocument = HydratedDocument<Director>;
export const DirectorSchema = SchemaFactory.createForClass(Director);

@Schema({ collection: 'director_codes', timestamps: true })
export class DirectorCode {
  @Prop({ type: Types.ObjectId, ref: 'Director', required: true, index: true }) directorId!: Types.ObjectId;
  /** Stored upper case; matched case-insensitively. */
  @Prop({ required: true, unique: true, uppercase: true, trim: true }) code!: string;
  @Prop({ type: String, enum: DIRECTOR_CODE_PURPOSES, required: true }) purpose!: DirectorCodePurpose;
  /** Paused codes accept no new uses; past attributions are untouched. */
  @Prop({ default: false }) isActive!: boolean;
  @Prop({ required: true }) startsAt!: Date;
  @Prop({ type: Date }) expiresAt?: Date | null;
  @Prop({ type: Number, min: 1 }) maxUses?: number | null;
  @Prop({ default: 0, min: 0 }) usedCount!: number;
  /** Reference rate shown to users (the platform fee normally applied). */
  @Prop({ default: 500, min: 0, max: 5000 }) standardFeeBps!: number;
  /** Slotty fee applied to checkouts using this code. */
  @Prop({ default: 300, min: 0, max: 5000 }) discountedFeeBps!: number;
  @Prop({ type: String, maxlength: 200 }) label?: string | null;
  createdAt!: Date;
  updatedAt!: Date;
}
export type DirectorCodeDocument = HydratedDocument<DirectorCode>;
export const DirectorCodeSchema = SchemaFactory.createForClass(DirectorCode);

/** Permanent record of a director bringing in a user, a host, or a discounted order. */
@Schema({ collection: 'director_attributions', timestamps: { createdAt: true, updatedAt: false } })
export class DirectorAttribution {
  @Prop({ type: Types.ObjectId, ref: 'Director', required: true }) directorId!: Types.ObjectId;
  @Prop({ type: Types.ObjectId, ref: 'DirectorCode', required: true }) codeId!: Types.ObjectId;
  @Prop({ required: true }) code!: string;
  @Prop({ type: String, enum: ATTRIBUTION_EVENTS, required: true }) eventType!: AttributionEvent;
  @Prop({ type: Types.ObjectId, ref: 'User', required: true }) userId!: Types.ObjectId;
  @Prop({ type: Types.ObjectId, ref: 'HostProfile' }) hostProfileId?: Types.ObjectId | null;
  @Prop({ type: Types.ObjectId, ref: 'Order' }) orderId?: Types.ObjectId | null;
  @Prop({ type: Types.ObjectId, ref: 'Event' }) eventId?: Types.ObjectId | null;
  /** Name of the user, host or buyer at the time (for the admin view). */
  @Prop({ type: String, maxlength: 160 }) subjectName?: string | null;
  @Prop({ type: Number }) originalFeeMinor?: number | null;
  @Prop({ type: Number }) discountedFeeMinor?: number | null;
  @Prop({ type: Number }) savingsMinor?: number | null;
  @Prop({ type: String }) currency?: string | null;
  createdAt!: Date;
}
export type DirectorAttributionDocument = HydratedDocument<DirectorAttribution>;
export const DirectorAttributionSchema = SchemaFactory.createForClass(DirectorAttribution);
DirectorAttributionSchema.index({ directorId: 1, eventType: 1, createdAt: -1 });
// One signup / host attribution per user and one per order, ever.
DirectorAttributionSchema.index({ userId: 1, eventType: 1 }, { unique: true, partialFilterExpression: { eventType: { $in: ['SIGNUP', 'HOST_ONBOARD'] } } });
DirectorAttributionSchema.index({ orderId: 1 }, { unique: true, partialFilterExpression: { orderId: { $type: 'objectId' } } });

/** In-app notification for the admin console. */
@Schema({ collection: 'admin_notifications', timestamps: { createdAt: true, updatedAt: false } })
export class AdminNotification {
  @Prop({ required: true }) type!: string;
  @Prop({ required: true, maxlength: 500 }) message!: string;
  @Prop({ type: Object, default: {} }) data!: Record<string, unknown>;
  @Prop({ type: Date }) readAt?: Date | null;
  @Prop({ type: Types.ObjectId, ref: 'User' }) readBy?: Types.ObjectId | null;
  createdAt!: Date;
}
export type AdminNotificationDocument = HydratedDocument<AdminNotification>;
export const AdminNotificationSchema = SchemaFactory.createForClass(AdminNotification);
AdminNotificationSchema.index({ createdAt: -1 });
AdminNotificationSchema.index({ readAt: 1, createdAt: -1 });

/** Permanent attribution stored on users and host profiles. */
@Schema({ _id: false })
export class DirectorReferral {
  @Prop({ type: Types.ObjectId, ref: 'Director', required: true }) directorId!: Types.ObjectId;
  @Prop({ type: Types.ObjectId, ref: 'DirectorCode', required: true }) codeId!: Types.ObjectId;
  @Prop({ required: true }) codeUsed!: string;
  @Prop({ required: true }) attributedAt!: Date;
}
export const DirectorReferralSchema = SchemaFactory.createForClass(DirectorReferral);
