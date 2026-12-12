import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { NotificationChannel, NotificationStatus } from '../../../common/enums';

/**
 * Outbound message record. Rendered content is not stored, only the template
 * name and variables needed to render it. Deleted automatically after 180
 * days (retention: see README / privacy policy).
 */
@Schema({ collection: 'notifications', timestamps: true })
export class Notification {
  @Prop({ type: Types.ObjectId, ref: 'User' }) userId?: Types.ObjectId | null;
  @Prop({ type: String, enum: NotificationChannel, required: true }) channel!: NotificationChannel;
  @Prop({ required: true }) template!: string;
  @Prop({ required: true }) recipient!: string;
  @Prop({ type: Object, default: {} }) variables!: Record<string, unknown>;
  @Prop({ type: String, enum: NotificationStatus, default: NotificationStatus.Queued }) status!: NotificationStatus;
  @Prop({ default: 0 }) attempts!: number;
  @Prop({ type: String, maxlength: 1000 }) lastError?: string | null;
  @Prop({ type: String }) providerMessageId?: string | null;
  @Prop({ type: Date }) sentAt?: Date | null;
  /** After this the message is pointless (e.g. a reminder once the event started): skipped, never sent late. */
  @Prop({ type: Date }) expiresAt?: Date | null;
  /** Prevents duplicates when the same logical message is triggered twice (e.g. reminders). */
  @Prop({ type: String }) dedupeKey?: string | null;
  createdAt!: Date;
}
export type NotificationDocument = HydratedDocument<Notification>;
export const NotificationSchema = SchemaFactory.createForClass(Notification);
NotificationSchema.index({ dedupeKey: 1 }, { unique: true, partialFilterExpression: { dedupeKey: { $type: 'string' } } });
NotificationSchema.index({ userId: 1, createdAt: -1 });
NotificationSchema.index({ createdAt: 1, status: 1 }, { partialFilterExpression: { status: 'QUEUED' } });
NotificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 180 * 86400 });

/** Attendee opted out of messages from a specific host. */
@Schema({ collection: 'email_suppressions', timestamps: { createdAt: true, updatedAt: false } })
export class EmailSuppression {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true }) userId!: Types.ObjectId;
  @Prop({ type: Types.ObjectId, ref: 'User', required: true }) hostId!: Types.ObjectId;
}
export type EmailSuppressionDocument = HydratedDocument<EmailSuppression>;
export const EmailSuppressionSchema = SchemaFactory.createForClass(EmailSuppression);
EmailSuppressionSchema.index({ userId: 1, hostId: 1 }, { unique: true });

/** Record of a host-to-attendees broadcast. */
@Schema({ collection: 'host_messages', timestamps: { createdAt: true, updatedAt: false } })
export class HostMessage {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true }) hostId!: Types.ObjectId;
  @Prop({ type: Types.ObjectId, ref: 'Event', required: true }) eventId!: Types.ObjectId;
  @Prop({ required: true, maxlength: 150 }) subject!: string;
  @Prop({ required: true, maxlength: 5000 }) body!: string;
  @Prop({ required: true }) recipientCount!: number;
  createdAt!: Date;
}
export type HostMessageDocument = HydratedDocument<HostMessage>;
export const HostMessageSchema = SchemaFactory.createForClass(HostMessage);
HostMessageSchema.index({ eventId: 1, createdAt: -1 });
HostMessageSchema.index({ hostId: 1, createdAt: -1 });
