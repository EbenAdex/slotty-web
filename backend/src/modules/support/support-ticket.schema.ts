import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export const SUPPORT_TYPES = ['COMPLAINT', 'CONTACT'] as const;
export type SupportType = (typeof SUPPORT_TYPES)[number];
export const SUPPORT_CATEGORIES = ['PAYMENT', 'TICKETS', 'REFUND', 'EVENT', 'HOST', 'ACCOUNT', 'PRIVACY', 'PARTNERSHIP', 'OTHER'] as const;
export const SUPPORT_STATUSES = ['NEW', 'ACKNOWLEDGED', 'RESOLVED'] as const;
export type SupportStatus = (typeof SUPPORT_STATUSES)[number];

/** Anti-spam: open messages one email address may have in 24 hours. */
export const MAX_MESSAGES_PER_EMAIL_PER_DAY = 5;

@Schema({ _id: false })
export class SupportResponse {
  @Prop({ required: true, maxlength: 5000 }) message!: string;
  @Prop({ type: Types.ObjectId, ref: 'User', required: true }) by!: Types.ObjectId;
  @Prop({ required: true }) at!: Date;
}
export const SupportResponseSchema = SchemaFactory.createForClass(SupportResponse);

export const SUPPORT_SENDER_ROLES = ['USER', 'ADMIN'] as const;
export type SupportSenderRole = (typeof SUPPORT_SENDER_ROLES)[number];

/** One turn in the in-app chat between the reporter and Slotty support. */
@Schema()
export class SupportMessage {
  _id!: Types.ObjectId;
  @Prop({ type: String, enum: SUPPORT_SENDER_ROLES, required: true }) senderRole!: SupportSenderRole;
  @Prop({ type: Types.ObjectId, ref: 'User' }) senderId?: Types.ObjectId | null;
  @Prop({ required: true, maxlength: 120 }) senderName!: string;
  @Prop({ required: true, maxlength: 5000 }) body!: string;
  @Prop({ required: true }) createdAt!: Date;
}
export const SupportMessageSchema = SchemaFactory.createForClass(SupportMessage);

/** One support inbox: complaints and contact messages, distinguished by type. */
@Schema({ collection: 'support_tickets', timestamps: true })
export class SupportTicket {
  @Prop({ required: true, unique: true }) reference!: string;
  @Prop({ type: String, enum: SUPPORT_TYPES, required: true }) type!: SupportType;
  @Prop({ type: String, enum: SUPPORT_CATEGORIES, required: true }) category!: string;
  @Prop({ required: true, maxlength: 150 }) subject!: string;
  @Prop({ required: true, maxlength: 5000 }) details!: string;
  @Prop({ required: true, maxlength: 120 }) reporterName!: string;
  @Prop({ required: true, lowercase: true }) reporterEmail!: string;
  @Prop({ type: Types.ObjectId, ref: 'User' }) reporterUserId?: Types.ObjectId | null;
  @Prop({ type: String }) orderReference?: string | null;
  @Prop({ type: String, enum: SUPPORT_STATUSES, default: 'NEW' }) status!: SupportStatus;
  @Prop({ type: Date }) acknowledgedAt?: Date | null;
  @Prop({ type: Types.ObjectId, ref: 'User' }) acknowledgedBy?: Types.ObjectId | null;
  @Prop({ type: Date }) resolvedAt?: Date | null;
  @Prop({ type: Types.ObjectId, ref: 'User' }) resolvedBy?: Types.ObjectId | null;
  @Prop({ type: String, maxlength: 2000 }) resolutionNote?: string | null;
  /** Admin replies only (kept for older clients); the full conversation is in messages. */
  @Prop({ type: [SupportResponseSchema], default: [] }) responses!: SupportResponse[];
  /** The whole conversation, oldest first. Tickets from before chat have [] (see presenter). */
  @Prop({ type: [SupportMessageSchema], default: [] }) messages!: SupportMessage[];
  /** Who spoke last: USER means the ticket is waiting for support. */
  @Prop({ type: String, enum: SUPPORT_SENDER_ROLES }) lastMessageRole?: SupportSenderRole | null;
  @Prop({ type: Date }) lastMessageAt?: Date | null;
  createdAt!: Date;
  updatedAt!: Date;
}
export type SupportTicketDocument = HydratedDocument<SupportTicket>;
export const SupportTicketSchema = SchemaFactory.createForClass(SupportTicket);
SupportTicketSchema.index({ type: 1, status: 1, createdAt: -1 });
SupportTicketSchema.index({ reporterEmail: 1, createdAt: -1 });
SupportTicketSchema.index({ reporterUserId: 1 }, { partialFilterExpression: { reporterUserId: { $type: 'objectId' } } });
SupportTicketSchema.index({ type: 1, updatedAt: -1 });
SupportTicketSchema.index({ reporterUserId: 1, updatedAt: -1 }, { partialFilterExpression: { reporterUserId: { $type: 'objectId' } } });
