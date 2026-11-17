import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

/** Admin-configurable platform settings, one document per settings group. */
@Schema({ collection: 'platform_settings', timestamps: true })
export class PlatformSetting {
  @Prop({ required: true, unique: true }) key!: string;
  @Prop({ type: Object, required: true }) value!: Record<string, unknown>;
  @Prop({ type: Types.ObjectId, ref: 'User' }) updatedBy?: Types.ObjectId | null;
}
export type PlatformSettingDocument = HydratedDocument<PlatformSetting>;
export const PlatformSettingSchema = SchemaFactory.createForClass(PlatformSetting);
