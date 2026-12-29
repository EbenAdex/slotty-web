import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { Role, UserSource, UserStatus } from '../../../common/enums';
import { Socials, SocialsSchema } from '../../../common/socials';
import { DirectorReferral, DirectorReferralSchema } from '../../directors/directors.schemas';

/**
 * One document per person. Identity is the normalised email OR E.164 phone,
 * each unique among records that still hold them. Deleted accounts have
 * their identifiers scrubbed, so the same person can sign up again later.
 *
 * The admin "registered users" counter is a live count of ACTIVE/SUSPENDED
 * documents (never a separate counter).
 */
@Schema({ collection: 'users', timestamps: true })
export class User {
  @Prop({ trim: true, maxlength: 120 })
  fullName?: string;

  /** Normalised (lower-cased, trimmed). */
  @Prop({ type: String, lowercase: true, trim: true })
  email?: string | null;

  /** E.164, e.g. +2348031234567. */
  @Prop({ type: String, trim: true })
  phone?: string | null;

  @Prop({ type: Date })
  emailVerifiedAt?: Date | null;

  @Prop({ type: Date })
  phoneVerifiedAt?: Date | null;

  /** Argon2id. Optional: most users sign in with one-time codes. */
  @Prop({ type: String, select: false })
  passwordHash?: string | null;

  @Prop({ type: String })
  googleSubject?: string | null;

  /** Optional public social handles (identity signals for attendees). */
  @Prop({ type: SocialsSchema })
  socials?: Socials;

  @Prop({ type: [String], enum: Role, default: [Role.Attendee] })
  roles!: Role[];

  @Prop({ type: String, enum: UserStatus, default: UserStatus.Active, index: true })
  status!: UserStatus;

  @Prop({ type: String, enum: UserSource, required: true })
  firstSeenSource!: UserSource;

  @Prop({ type: Date })
  lastLoginAt?: Date;

  @Prop({ type: Date })
  suspendedAt?: Date | null;

  @Prop({ type: String, maxlength: 500 })
  suspensionReason?: string | null;

  @Prop({ type: Date })
  deletedAt?: Date | null;

  /** Director who brought this user in (permanent; set once at signup). */
  @Prop({ type: DirectorReferralSchema })
  directorReferral?: DirectorReferral | null;

  createdAt!: Date;
  updatedAt!: Date;
}

export type UserDocument = HydratedDocument<User>;
export const UserSchema = SchemaFactory.createForClass(User);

// Partial unique indexes: uniqueness only applies while the identifier is set,
// so scrubbed (deleted) accounts never block a new registration.
UserSchema.index({ email: 1 }, { unique: true, partialFilterExpression: { email: { $type: 'string' } } });
UserSchema.index({ phone: 1 }, { unique: true, partialFilterExpression: { phone: { $type: 'string' } } });
UserSchema.index({ googleSubject: 1 }, { unique: true, partialFilterExpression: { googleSubject: { $type: 'string' } } });
UserSchema.index({ status: 1, createdAt: -1 });
UserSchema.index({ firstSeenSource: 1, createdAt: -1 });
UserSchema.index({ roles: 1 });
UserSchema.index({ fullName: 'text', email: 'text' });
