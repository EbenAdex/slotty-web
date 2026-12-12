import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { HostVerificationStatus } from '../../../common/enums';
import { Socials, SocialsSchema } from '../../../common/socials';

@Schema({ _id: false })
export class BankDetails {
  @Prop({ required: true }) bankCode!: string;
  @Prop({ required: true }) bankName!: string;
  /** AES-256-GCM encrypted account number. Never returned by the API. */
  @Prop({ required: true, select: false }) accountNumberEncrypted!: string;
  @Prop({ required: true }) accountNumberLast4!: string;
  /** Account name as resolved by the bank (via Paystack), used for name matching. */
  @Prop({ required: true }) accountName!: string;
  /** Paystack transfer recipient (RCP_...): every payout for every event of this host goes here. */
  @Prop({ type: String }) recipientCode?: string | null;
  /** Paystack settlement subaccount (ACCT_...) for instant settlement; created when an admin opts the host in. */
  @Prop({ type: String }) subaccountCode?: string | null;
  @Prop({ required: true }) verifiedAt!: Date;
}
export const BankDetailsSchema = SchemaFactory.createForClass(BankDetails);

@Schema({ collection: 'host_profiles', timestamps: true })
export class HostProfile {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, unique: true })
  userId!: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 120 })
  displayName!: string;

  @Prop({ trim: true, maxlength: 160 })
  organisationName?: string;

  @Prop({ trim: true, maxlength: 2000 })
  bio?: string;

  @Prop()
  avatarUrl?: string;

  /** Optional public social handles so attendees can verify the organiser. */
  @Prop({ type: SocialsSchema })
  socials?: Socials;

  /** Legal name the host verified with; bank account name must match it. */
  @Prop({ trim: true, maxlength: 160 })
  legalName?: string;

  @Prop({ type: String, enum: HostVerificationStatus, default: HostVerificationStatus.Unverified, index: true })
  verificationStatus!: HostVerificationStatus;

  @Prop({ type: String, maxlength: 1000 })
  verificationNote?: string | null;

  @Prop({ type: Date })
  verificationSubmittedAt?: Date | null;

  @Prop({ type: Date })
  verifiedAt?: Date | null;

  @Prop({ type: Types.ObjectId, ref: 'User' })
  verifiedBy?: Types.ObjectId | null;

  @Prop({ type: BankDetailsSchema })
  bankDetails?: BankDetails | null;

  /** Per-host override of the per-ticket-type capacity cap; null uses the platform default. */
  @Prop({ type: Number, min: 1 })
  maxCapacityOverride?: number | null;

  @Prop({ default: false })
  earlyPayoutEnabled!: boolean;

  /**
   * Instant settlement (admin opt-in, verified hosts only): paid sales are
   * split at checkout, so the host's share settles straight to their bank and
   * never sits in escrow. Refunds and lost disputes on those sales become a
   * debt recovered from the host's escrow; while a debt is open, new sales
   * fall back to escrow.
   */
  @Prop({ default: false })
  instantSettlement!: boolean;

  /**
   * Bumped inside every payout-request transaction. Two concurrent payout
   * requests for the same host both write this document, so MongoDB forces
   * one to abort and retry, which then sees the other's payout in the balance.
   */
  @Prop({ default: 0 })
  payoutSequence!: number;

  @Prop({ type: Date })
  suspendedAt?: Date | null;

  createdAt!: Date;
  updatedAt!: Date;
}

export type HostProfileDocument = HydratedDocument<HostProfile>;
export const HostProfileSchema = SchemaFactory.createForClass(HostProfile);
HostProfileSchema.index({ displayName: 'text', organisationName: 'text' });
