import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { Permission } from '../../../common/constants/permissions';

@Schema({ collection: 'admin_roles', timestamps: true })
export class AdminRole {
  /** e.g. SUPER_ADMIN, SUPPORT, FINANCE, MODERATOR, or a custom key. */
  @Prop({ required: true, unique: true, uppercase: true, match: /^[A-Z][A-Z0-9_]{1,40}$/ }) key!: string;
  @Prop({ required: true, maxlength: 80 }) name!: string;
  @Prop({ maxlength: 300 }) description?: string;
  @Prop({ type: [String], enum: Permission, default: [] }) permissions!: Permission[];
  /** System roles are seeded and cannot be deleted. */
  @Prop({ default: false }) isSystem!: boolean;
}
export type AdminRoleDocument = HydratedDocument<AdminRole>;
export const AdminRoleSchema = SchemaFactory.createForClass(AdminRole);

@Schema({ collection: 'admin_users', timestamps: true })
export class AdminUser {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, unique: true }) userId!: Types.ObjectId;
  @Prop({ type: [String], required: true }) roleKeys!: string[];
  @Prop({ default: true }) isActive!: boolean;
  /** AES-256-GCM encrypted base32 TOTP secret. */
  @Prop({ type: String, select: false }) totpSecretEncrypted?: string | null;
  @Prop({ type: Date }) twoFactorEnabledAt?: Date | null;
  /** Last TOTP time-step accepted; prevents replaying the same code. */
  @Prop({ type: Number, select: false }) lastTotpStep?: number | null;
  @Prop({ type: Types.ObjectId, ref: 'User' }) createdBy?: Types.ObjectId | null;
  createdAt!: Date;
}
export type AdminUserDocument = HydratedDocument<AdminUser>;
export const AdminUserSchema = SchemaFactory.createForClass(AdminUser);
