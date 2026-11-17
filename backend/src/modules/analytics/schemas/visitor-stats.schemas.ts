import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

/** Anonymous daily totals. No names, emails, IPs or device identifiers. */
@Schema({ collection: 'daily_visitor_stats', timestamps: true })
export class DailyVisitorStat {
  /** YYYY-MM-DD in Africa/Lagos. */
  @Prop({ required: true, unique: true }) date!: string;
  @Prop({ default: 0 }) pageViews!: number;
  /** Only counted for visitors who accepted analytics cookies. */
  @Prop({ default: 0 }) uniqueVisitors!: number;
}
export type DailyVisitorStatDocument = HydratedDocument<DailyVisitorStat>;
export const DailyVisitorStatSchema = SchemaFactory.createForClass(DailyVisitorStat);

/**
 * Short-lived dedupe marker for unique visitor counting: a daily-rotating
 * salted hash of the browser's anonymous id. Deleted after two days, so
 * visitors cannot be tracked across days.
 */
@Schema({ collection: 'visitor_day_markers' })
export class VisitorDayMarker {
  @Prop({ required: true }) date!: string;
  @Prop({ required: true }) visitorHash!: string;
  @Prop({ required: true, default: () => new Date() }) createdAt!: Date;
}
export type VisitorDayMarkerDocument = HydratedDocument<VisitorDayMarker>;
export const VisitorDayMarkerSchema = SchemaFactory.createForClass(VisitorDayMarker);
VisitorDayMarkerSchema.index({ date: 1, visitorHash: 1 }, { unique: true });
VisitorDayMarkerSchema.index({ createdAt: 1 }, { expireAfterSeconds: 2 * 86400 });
