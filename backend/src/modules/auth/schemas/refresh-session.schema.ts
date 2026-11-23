import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

/**
 * A login session. Each refresh token is single-use: refreshing marks the
 * current token as rotated and stores the hash of its replacement. Presenting
 * an already-rotated token means it was stolen or replayed, so the whole
 * session (token family) is revoked.
 *
 * Access tokens carry the session id and are rejected once the session is
 * revoked, so logout and suspension take effect immediately.
 */
@Schema({ collection: 'refresh_sessions', timestamps: true })
export class RefreshSession {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  /** SHA-256 of the currently valid refresh token. */
  @Prop({ required: true, select: false })
  currentTokenHash!: string;

  /** Hashes of tokens already rotated out, kept to detect reuse. */
  @Prop({ type: [String], default: [], select: false })
  previousTokenHashes!: string[];

  @Prop({ required: true })
  expiresAt!: Date;

  @Prop({ type: Date })
  revokedAt?: Date | null;

  @Prop({ type: String })
  revokedReason?: string | null;

  /** Set after an admin passes TOTP verification for this session. */
  @Prop({ type: Date })
  mfaVerifiedAt?: Date | null;

  @Prop({ type: Date })
  lastUsedAt?: Date;

  @Prop({ maxlength: 512 })
  userAgent?: string;

  @Prop()
  ip?: string;

  createdAt!: Date;
}

export type RefreshSessionDocument = HydratedDocument<RefreshSession>;
export const RefreshSessionSchema = SchemaFactory.createForClass(RefreshSession);
RefreshSessionSchema.index({ currentTokenHash: 1 }, { unique: true });
RefreshSessionSchema.index({ previousTokenHashes: 1 });
// Expired sessions are cleaned up 7 days after expiry (kept briefly for reuse detection).
RefreshSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 7 * 86400 });
