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
  @Prop({ type: [SupportResponseSchema], default: [] }) responses!: SupportResponse[];
  createdAt!: Date;
  updatedAt!: Date;
}
export type SupportTicketDocument = HydratedDocument<SupportTicket>;
export const SupportTicketSchema = SchemaFactory.createForClass(SupportTicket);
SupportTicketSchema.index({ type: 1, status: 1, createdAt: -1 });
SupportTicketSchema.index({ reporterEmail: 1, createdAt: -1 });
SupportTicketSchema.index({ reporterUserId: 1 }, { partialFilterExpression: { reporterUserId: { $type: 'objectId' } } });
