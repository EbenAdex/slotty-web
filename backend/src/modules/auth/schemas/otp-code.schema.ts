import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { OtpChannel, OtpPurpose } from '../../../common/enums';

/**
 * One-time codes. Only a peppered SHA-256 hash is stored. Documents are
 * removed by a TTL index one hour after expiry.
 */
@Schema({ collection: 'otp_codes', timestamps: true })
export class OtpCode {
  /** Normalised email or E.164 phone. */
  @Prop({ required: true })
  identifier!: string;

  @Prop({ type: String, enum: OtpChannel, required: true })
  channel!: OtpChannel;

  @Prop({ type: String, enum: OtpPurpose, required: true })
  purpose!: OtpPurpose;

  @Prop({ required: true, select: false })
  codeHash!: string;

  @Prop({ required: true })
  expiresAt!: Date;

  @Prop({ default: 0 })
  attempts!: number;

  @Prop({ type: Date })
  consumedAt?: Date | null;

  /** For contact verification: the signed-in user who asked to add this email/phone. */
  @Prop({ type: Types.ObjectId, ref: 'User' })
  userId?: Types.ObjectId | null;

  /**
   * Registration details held until the code is verified. The account (and
   * its password) is only created once the person proves they own the
   * email/phone, so nobody can pre-register someone else's address.
   */
  @Prop({ type: Object, select: false })
  pending?: { fullName?: string; passwordHash?: string; directorCode?: string } | null;

  createdAt!: Date;
}

export type OtpCodeDocument = HydratedDocument<OtpCode>;
export const OtpCodeSchema = SchemaFactory.createForClass(OtpCode);
OtpCodeSchema.index({ identifier: 1, purpose: 1, createdAt: -1 });
OtpCodeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 3600 });
