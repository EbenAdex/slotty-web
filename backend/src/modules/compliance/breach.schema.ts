import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

/** NDPA: the NDPC must be notified within 72 hours of becoming aware of a breach. */
export const NDPC_DEADLINE_HOURS = 72;
export const BREACH_SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;
export type BreachSeverity = (typeof BREACH_SEVERITIES)[number];

@Schema({ _id: false })
export class BreachNote {
  @Prop({ required: true, maxlength: 2000 }) note!: string;
  @Prop({ type: Types.ObjectId, ref: 'User', required: true }) by!: Types.ObjectId;
  @Prop({ required: true }) at!: Date;
}
export const BreachNoteSchema = SchemaFactory.createForClass(BreachNote);

/**
 * Personal data breach register. Records are never edited or deleted:
 * facts are fixed at creation, and everything after is an appended note or
 * a one-way transition (NDPC notified, closed). Every action is audit-logged.
 */
@Schema({ collection: 'data_breaches', timestamps: true })
export class DataBreach {
  @Prop({ required: true, maxlength: 200 }) title!: string;
  @Prop({ required: true, maxlength: 5000 }) summary!: string;
  @Prop({ type: String, enum: BREACH_SEVERITIES, required: true }) severity!: BreachSeverity;
  @Prop({ required: true, min: 0 }) affectedUsersCount!: number;
  @Prop({ required: true }) detectedAt!: Date;
  @Prop({ required: true }) ndpcDeadline!: Date;
  @Prop({ type: Types.ObjectId, ref: 'User', required: true }) recordedBy!: Types.ObjectId;
  @Prop({ default: false }) ndpcReported!: boolean;
  @Prop({ type: Date }) ndpcReportedAt?: Date | null;
  @Prop({ type: String, maxlength: 200 }) ndpcReference?: string | null;
  @Prop({ type: String, enum: ['OPEN', 'CLOSED'], default: 'OPEN' }) status!: 'OPEN' | 'CLOSED';
  @Prop({ type: String, maxlength: 2000 }) ndpcNotRequiredReason?: string | null;
  @Prop({ type: Date }) closedAt?: Date | null;
  @Prop({ type: [BreachNoteSchema], default: [] }) notes!: BreachNote[];
  createdAt!: Date;
}
export type DataBreachDocument = HydratedDocument<DataBreach>;
export const DataBreachSchema = SchemaFactory.createForClass(DataBreach);
DataBreachSchema.index({ status: 1, ndpcReported: 1, ndpcDeadline: 1 });
DataBreachSchema.index({ detectedAt: -1 });
