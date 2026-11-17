import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { ReportReason, ReportStatus } from '../../../common/enums';

@Schema({ collection: 'reported_events', timestamps: true })
export class ReportedEvent {
  @Prop({ type: Types.ObjectId, ref: 'Event', required: true, index: true })
  eventId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User' })
  reporterUserId?: Types.ObjectId | null;

  @Prop({ type: String, lowercase: true, trim: true })
  reporterEmail?: string | null;

  @Prop({ type: String, enum: ReportReason, required: true })
  reason!: ReportReason;

  @Prop({ maxlength: 2000 })
  details?: string;

  @Prop({ type: String, enum: ReportStatus, default: ReportStatus.Open })
  status!: ReportStatus;

  @Prop({ type: Types.ObjectId, ref: 'User' })
  handledBy?: Types.ObjectId | null;

  @Prop({ type: String, maxlength: 1000 })
  resolutionNote?: string | null;

  /** Salted hash of the reporter IP, used only to throttle abusive reporting. */
  @Prop({ type: String, select: false })
  reporterIpHash?: string;

  createdAt!: Date;
}

export type ReportedEventDocument = HydratedDocument<ReportedEvent>;
export const ReportedEventSchema = SchemaFactory.createForClass(ReportedEvent);
ReportedEventSchema.index({ status: 1, createdAt: -1 });
