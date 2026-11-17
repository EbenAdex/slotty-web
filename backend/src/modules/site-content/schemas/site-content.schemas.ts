import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

@Schema({ collection: 'cities', timestamps: true })
export class City {
  @Prop({ required: true, trim: true, maxlength: 80 }) name!: string;
  @Prop({ required: true, unique: true, lowercase: true }) slug!: string;
  @Prop({ trim: true, maxlength: 80 }) state?: string;
  @Prop({ default: 'NG', maxlength: 2 }) country!: string;
  @Prop({ default: true }) isActive!: boolean;
  @Prop({ default: 0 }) sortOrder!: number;
}
export type CityDocument = HydratedDocument<City>;
export const CitySchema = SchemaFactory.createForClass(City);

@Schema({ collection: 'site_banners', timestamps: true })
export class SiteBanner {
  @Prop({ required: true, trim: true, maxlength: 120 }) title!: string;
  @Prop({ trim: true, maxlength: 300 }) subtitle?: string;
  @Prop({ required: true }) imageUrl!: string;
  @Prop() linkUrl?: string;
  @Prop({ default: true }) isActive!: boolean;
  @Prop({ default: 0 }) sortOrder!: number;
  @Prop({ type: Date }) startsAt?: Date | null;
  @Prop({ type: Date }) endsAt?: Date | null;
}
export type SiteBannerDocument = HydratedDocument<SiteBanner>;
export const SiteBannerSchema = SchemaFactory.createForClass(SiteBanner);
SiteBannerSchema.index({ isActive: 1, sortOrder: 1 });
