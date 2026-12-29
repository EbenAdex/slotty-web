import { HttpStatus, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, mongo, Types } from 'mongoose';
import { ApprovalType, EventStatus, HostVerificationStatus, NotificationChannel, OrderStatus, Role } from '../../common/enums';
import { SocialsDto, socialsUpdate } from '../../common/socials';
import { AppException, ErrorCode } from '../../common/exceptions/app.exception';
import { decryptSecret, encryptSecret, hmacSha256 } from '../../common/utils/crypto.util';
import { escapeRegex } from '../../common/utils/misc.util';
import { AppConfig } from '../../config/configuration';
import { TransactionRunner } from '../../database/transaction-runner.service';
import { ApprovalDecisionContext, ApprovalHandler, ApprovalsService } from '../approvals/approvals.service';
import { AuditAction } from '../audit-logs/audit-actions';
import { AuditLogService } from '../audit-logs/audit-log.service';
import { ActorType } from '../audit-logs/schemas/audit-log.schema';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationTemplate } from '../notifications/templates';
import { DirectorsService } from '../directors/directors.service';
import { Event } from '../events/schemas/event.schema';
import { Order } from '../orders/schemas/order.schema';
import { PaymentProvider } from '../payments/provider/payment-provider';
import { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import { UsersService } from '../users/users.service';
import { BankChangeRequestResponseDto, OnboardHostDto, UpdateHostProfileDto } from './dto/host.dto';
import { namesMatch } from './name-match.util';
import { HostProfile, HostProfileDocument } from './schemas/host-profile.schema';

interface BankChangePayload {
  bankCode: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
}

@Injectable()
export class HostsService implements OnModuleInit, ApprovalHandler {
  private readonly logger = new Logger(HostsService.name);

  constructor(
    @InjectModel(HostProfile.name) private readonly profileModel: Model<HostProfile>,
    @InjectModel(Event.name) private readonly eventModel: Model<Event>,
    @InjectModel(Order.name) private readonly orderModel: Model<Order>,
    private readonly users: UsersService,
    private readonly settings: PlatformSettingsService,
    private readonly approvals: ApprovalsService,
    private readonly payments: PaymentProvider,
    private readonly audit: AuditLogService,
    private readonly notifications: NotificationsService,
    private readonly tx: TransactionRunner,
    private readonly config: ConfigService<AppConfig, true>,
    private readonly directors: DirectorsService,
  ) {}

  onModuleInit(): void {
    this.approvals.registerHandler(ApprovalType.BankDetailsChange, this);
    // Accounts linked before fingerprints existed: compute them in the background.
    void this.backfillFingerprints().catch((error: unknown) => this.logger.warn({ msg: 'Bank fingerprint backfill failed', error: (error as Error).message }));
  }

  // ---- Shared bank accounts ------------------------------------------------------

  accountFingerprint(bankCode: string, accountNumber: string): string {
    return hmacSha256(this.key(), `bank-account|${bankCode}|${accountNumber}`);
  }

  private async backfillFingerprints(): Promise<void> {
    const missing = await this.profileModel
      .find({ bankDetails: { $ne: null }, 'bankDetails.accountFingerprint': { $in: [null] } })
      .select('+bankDetails.accountNumberEncrypted')
      .limit(1000)
      .exec();
    for (const p of missing) {
      if (!p.bankDetails?.accountNumberEncrypted) continue;
      const fingerprint = this.accountFingerprint(p.bankDetails.bankCode, decryptSecret(p.bankDetails.accountNumberEncrypted, this.key()));
      await this.profileModel.updateOne(
        { _id: p._id, 'bankDetails.accountNumberEncrypted': p.bankDetails.accountNumberEncrypted },
        { $set: { 'bankDetails.accountFingerprint': fingerprint } },
      );
    }
  }

  /** Other hosts whose payout account is the same bank account (by fingerprint or Paystack recipient). */
  async hostsSharingAccount(exceptProfileId: Types.ObjectId, match: { fingerprint?: string | null; recipientCode?: string | null }): Promise<HostProfileDocument[]> {
    const or: Record<string, unknown>[] = [];
    if (match.fingerprint) or.push({ 'bankDetails.accountFingerprint': match.fingerprint });
    if (match.recipientCode) or.push({ 'bankDetails.recipientCode': match.recipientCode });
    if (or.length === 0) return [];
    return this.profileModel.find({ _id: { $ne: exceptProfileId }, $or: or }, { userId: 1, displayName: 1, organisationName: 1, suspendedAt: 1 }).exec();
  }

  /**
   * Flags a host for admin review when their payout account is also linked to
   * another host. Payouts are held until an admin clears it. An account
   * already cleared by an admin is not flagged again.
   */
  async flagIfSharedAccount(profileId: Types.ObjectId, actorId: string | null): Promise<boolean> {
    const profile = await this.profileModel.findById(profileId).exec();
    if (!profile?.bankDetails) return false;
    const fingerprint = profile.bankDetails.accountFingerprint ?? null;
    const others = await this.hostsSharingAccount(profile._id, { fingerprint, recipientCode: profile.bankDetails.recipientCode ?? null });
    if (others.length === 0) return false;
    if (profile.bankReview?.status === 'CLEARED' && fingerprint && profile.bankReview.accountFingerprint === fingerprint) return false;
    await this.profileModel.updateOne(
      { _id: profile._id },
      {
        $set: {
          bankReview: {
            status: 'FLAGGED',
            reason: 'SHARED_BANK_ACCOUNT',
            sharedWithHostIds: others.map((o) => o.userId),
            accountFingerprint: fingerprint,
            flaggedAt: new Date(),
            decidedAt: null,
            decidedBy: null,
            note: null,
          },
        },
      },
    );
    await this.audit.record({
      actorId,
      actorType: actorId ? ActorType.User : ActorType.System,
      action: AuditAction.BankAccountFlagged,
      targetType: 'HostProfile',
      targetId: profile.id,
      metadata: { reason: 'SHARED_BANK_ACCOUNT', sharedWithHostIds: others.map((o) => String(o.userId)), accountNumberLast4: profile.bankDetails.accountNumberLast4 },
    });
    this.logger.warn({ msg: 'Payout account shared with another host; flagged for review', hostProfileId: profile.id, others: others.map((o) => String(o.userId)) });
    return true;
  }

  /** Admin decision on a flagged account: CLEAR releases payouts; FLAG holds them (e.g. to re-open a review). */
  async reviewBankAccount(hostRef: string, adminId: string, clear: boolean, note?: string): Promise<HostProfileDocument> {
    const profile = await this.getByUserId(hostRef);
    if (!profile.bankDetails) throw AppException.unprocessable(ErrorCode.PayoutAccountRequired, 'This host has no payout bank account');
    const others = await this.hostsSharingAccount(profile._id, { fingerprint: profile.bankDetails.accountFingerprint ?? null, recipientCode: profile.bankDetails.recipientCode ?? null });
    const before = profile.bankReview ? { status: profile.bankReview.status } : null;
    profile.bankReview = {
      status: clear ? 'CLEARED' : 'FLAGGED',
      reason: 'SHARED_BANK_ACCOUNT',
      sharedWithHostIds: others.map((o) => o.userId),
      accountFingerprint: profile.bankDetails.accountFingerprint ?? null,
      flaggedAt: profile.bankReview?.flaggedAt ?? new Date(),
      decidedAt: new Date(),
      decidedBy: new Types.ObjectId(adminId),
      note: note ?? null,
    };
    await profile.save();
    await this.audit.record({
      actorId: adminId,
      actorType: ActorType.Admin,
      action: AuditAction.BankAccountReviewed,
      targetType: 'HostProfile',
      targetId: profile.id,
      before,
      after: { status: profile.bankReview.status, note: note ?? null },
      metadata: { sharedWithHostIds: others.map((o) => String(o.userId)) },
    });
    return profile;
  }

  /** Throws while the host's payout account is held for review. */
  assertBankNotUnderReview(profile: Pick<HostProfile, 'bankReview'>): void {
    if (profile.bankReview?.status === 'FLAGGED') {
      throw AppException.unprocessable(
        ErrorCode.BankAccountUnderReview,
        'Your payout account is being reviewed because it is also linked to another Slotty host. Payouts resume once our team has checked it.',
      );
    }
  }

  /**
   * Turns an attendee account into a host account. A host needs a verified
   * email (for payouts and notices) and a verified phone (spec 5.1).
   */
  async onboard(userId: string, dto: OnboardHostDto): Promise<HostProfileDocument> {
    const user = await this.users.getActiveById(userId);
    const missing: string[] = [];
    if (!user.email || !user.emailVerifiedAt) missing.push('email');
    if (!user.phone || !user.phoneVerifiedAt) missing.push('phone');
    if (missing.length) {
      throw AppException.unprocessable(ErrorCode.ValidationFailed, `Verify your ${missing.join(' and ')} before becoming a host`, { missing });
    }
    // A typed code must be valid; a director from signup is carried over instead.
    if (dto.directorCode && !user.directorReferral) await this.directors.requireUsable(dto.directorCode, 'signup');
    let createdProfile: HostProfileDocument;
    try {
      const profile = await this.tx.run(async (session) => {
        const [created] = await this.profileModel.create(
          [{ userId: user._id, displayName: dto.displayName.trim(), organisationName: dto.organisationName?.trim(), bio: dto.bio }],
          { session },
        );
        await this.applySocials(created._id, dto.socials, session);
        await this.users.addRole(user._id, Role.Host, session);
        return created;
      });
      createdProfile = profile;
    } catch (error) {
      if (error instanceof mongo.MongoServerError && error.code === 11000) {
        throw AppException.conflict(ErrorCode.Conflict, 'You are already a host');
      }
      throw error;
    }
    await this.directors.attributeHost(createdProfile._id, user._id, dto.directorCode).catch((error: unknown) => {
      this.logger.error({ msg: 'Director host attribution failed', hostProfileId: createdProfile.id, error: (error as Error).message });
    });
    return this.getByUserId(userId);
  }

  /**
   * Finds a host profile by the host's user id. Also accepts the profile's own
   * id (`id` in admin responses), so a client sending either one works; the two
   * come from different collections and never collide.
   */
  async getByUserId(userId: string | Types.ObjectId, session?: ClientSession): Promise<HostProfileDocument> {
    const id = new Types.ObjectId(String(userId));
    const profile =
      (await this.profileModel.findOne({ userId: id }).session(session ?? null).exec()) ??
      (await this.profileModel.findById(id).session(session ?? null).exec());
    if (!profile) throw AppException.notFound('Host profile');
    return profile;
  }

  findByUserIds(userIds: Types.ObjectId[]): Promise<HostProfileDocument[]> {
    return this.profileModel.find({ userId: { $in: userIds } }).exec();
  }

  /** Case-insensitive "contains" match on display or organisation name. Suspended hosts are never listed. */
  private searchFilter(q?: string) {
    const text = q?.trim();
    const filter: Record<string, unknown> = { suspendedAt: null };
    if (text) {
      const re = { $regex: escapeRegex(text), $options: 'i' };
      filter.$or = [{ displayName: re }, { organisationName: re }];
    }
    return filter;
  }

  /** Host user ids whose name matches (used by event search). */
  async searchHostIds(q: string, limit: number): Promise<Types.ObjectId[]> {
    if (!q.trim()) return [];
    const rows = await this.profileModel.find(this.searchFilter(q), { userId: 1 }).limit(limit).lean().exec();
    return rows.map((r) => r.userId);
  }

  /** Public host directory search: verified hosts first, then by name. */
  async searchPublic(q: string | undefined, skip: number, limit: number): Promise<{ items: HostProfileDocument[]; total: number }> {
    const filter = this.searchFilter(q);
    const [items, total] = await Promise.all([
      this.profileModel.find(filter).sort({ verificationStatus: -1, displayName: 1, _id: 1 }).skip(skip).limit(limit).exec(),
      this.profileModel.countDocuments(filter),
    ]);
    return { items, total };
  }

  async getPublicProfile(hostUserId: string): Promise<HostProfileDocument> {
    const id = new Types.ObjectId(hostUserId);
    const profile = await this.profileModel.findOne({ $or: [{ userId: id }, { _id: id }], suspendedAt: null }).exec();
    if (!profile) throw AppException.notFound('Host');
    return profile;
  }

  async update(userId: string, dto: UpdateHostProfileDto): Promise<HostProfileDocument> {
    const { socials, ...fields } = dto;
    const social = socialsUpdate(socials);
    const $set = { ...fields, ...social.$set };
    const update = { ...(Object.keys($set).length ? { $set } : {}), ...(Object.keys(social.$unset).length ? { $unset: social.$unset } : {}) };
    const profile = await this.profileModel.findOneAndUpdate({ userId: new Types.ObjectId(userId) }, update, { new: true }).exec();
    if (!profile) throw AppException.notFound('Host profile');
    return profile;
  }

  /** Partial socials update: only keys present in the patch change. */
  private async applySocials(profileId: Types.ObjectId, patch: SocialsDto | undefined, session?: ClientSession): Promise<void> {
    const { $set, $unset } = socialsUpdate(patch);
    if (!Object.keys($set).length && !Object.keys($unset).length) return;
    await this.profileModel.updateOne(
      { _id: profileId },
      { ...(Object.keys($set).length ? { $set } : {}), ...(Object.keys($unset).length ? { $unset } : {}) },
      { session },
    );
  }

  async submitVerification(userId: string, legalName: string, socials?: SocialsDto): Promise<HostProfileDocument> {
    let profile = await this.getByUserId(userId);
    if (profile.verificationStatus === HostVerificationStatus.Verified) {
      throw AppException.conflict(ErrorCode.Conflict, 'You are already verified');
    }
    profile.legalName = legalName.trim();
    profile.verificationStatus = HostVerificationStatus.Pending;
    profile.verificationSubmittedAt = new Date();
    profile.verificationNote = null;
    await profile.save();
    if (socials) {
      await this.applySocials(profile._id, socials);
      profile = await this.getByUserId(userId);
    }
    return profile;
  }

  /** Max capacity per ticket type for this host (null = no cap). */
  async capacityCapFor(profile: Pick<HostProfile, 'verificationStatus' | 'maxCapacityOverride'>): Promise<number | null> {
    if (profile.maxCapacityOverride) return profile.maxCapacityOverride;
    const limits = await this.settings.get('hostLimits');
    return profile.verificationStatus === HostVerificationStatus.Verified
      ? limits.verifiedMaxCapacityPerTicketType
      : limits.unverifiedMaxCapacityPerTicketType;
  }

  isVerified(profile: Pick<HostProfile, 'verificationStatus'>): boolean {
    return profile.verificationStatus === HostVerificationStatus.Verified;
  }

  listBanks() {
    return this.payments.listBanks();
  }

  /**
   * Saves the host's payout bank account (one per host, used for every event).
   *
   * The NUBAN is resolved with the bank via Paystack and the resolved account
   * name must match the host's legal, display or organisation name.
   *
   *  - First account: a Paystack transfer recipient (RCP_...) is created at
   *    once and stored; post-event payouts are transferred to it.
   *  - Replacing an existing account: goes to an admin for approval (so a
   *    hijacked session cannot silently redirect payouts); the new recipient
   *    is created once the change is approved.
   */
  async requestBankDetailsChange(userId: string, bankCode: string, accountNumber: string): Promise<BankChangeRequestResponseDto> {
    const profile = await this.getByUserId(userId);
    const banks = await this.payments.listBanks();
    const bank = banks.find((b) => b.code === bankCode);
    if (!bank) throw AppException.badRequest(ErrorCode.ValidationFailed, 'Unknown bank');
    const resolved = await this.payments.resolveAccount(accountNumber, bankCode);
    const candidates = [profile.legalName, profile.displayName, profile.organisationName].filter((n): n is string => !!n);
    const nameMatches = candidates.some((name) => namesMatch(resolved.accountName, name));
    if (!nameMatches) {
      throw AppException.unprocessable(
        ErrorCode.BankNameMismatch,
        `The account name "${resolved.accountName}" does not match your legal or host name. Ticket sales can only settle to your own account.`,
      );
    }
    const last4 = accountNumber.slice(-4);

    if (!profile.bankDetails) {
      const recipientCode = await this.payments.createTransferRecipient({ name: resolved.accountName, accountNumber, bankCode });
      const linked = await this.profileModel
        .findOneAndUpdate(
          // Only while still unlinked: a concurrent request can never overwrite an account.
          { _id: profile._id, bankDetails: null },
          {
            $set: {
              bankDetails: {
                bankCode,
                bankName: bank.name,
                accountNumberEncrypted: encryptSecret(accountNumber, this.key()),
                accountNumberLast4: last4,
                accountName: resolved.accountName,
                recipientCode,
                accountFingerprint: this.accountFingerprint(bankCode, accountNumber),
                verifiedAt: new Date(),
              },
            },
          },
          { new: true },
        )
        .exec();
      if (!linked) throw AppException.conflict(ErrorCode.Conflict, 'A bank account was linked at the same time. Refresh and try again.');
      await this.audit.record({
        actorId: userId,
        actorType: ActorType.User,
        action: AuditAction.BankDetailsLinked,
        targetType: 'HostProfile',
        targetId: profile.id,
        after: { bankName: bank.name, accountNumberLast4: last4, accountName: resolved.accountName, recipientCode },
      });
      await this.flagIfSharedAccount(profile._id, userId);
      return { status: 'LINKED', approvalId: null, bankName: bank.name, accountNumberLast4: last4, accountName: resolved.accountName, nameMatches, recipientCode };
    }

    const payload: BankChangePayload = { bankCode, bankName: bank.name, accountNumber, accountName: resolved.accountName };
    const approval = await this.approvals.create({
      type: ApprovalType.BankDetailsChange,
      targetType: 'HostProfile',
      targetId: profile._id,
      requestedBy: userId,
      summary: {
        hostUserId: userId,
        hostDisplayName: profile.displayName,
        legalName: profile.legalName,
        bankName: bank.name,
        accountNumberLast4: last4,
        accountName: resolved.accountName,
        nameMatches,
        replacesExisting: true,
        // The approver sees at once if this account already belongs to another host.
        sharedWithHostIds: (await this.hostsSharingAccount(profile._id, { fingerprint: this.accountFingerprint(bankCode, accountNumber) })).map((o) => String(o.userId)),
      },
      encryptedPayload: encryptSecret(JSON.stringify(payload), this.key()),
    });
    await this.audit.record({
      actorId: userId,
      actorType: ActorType.User,
      action: AuditAction.BankDetailsChangeRequested,
      targetType: 'HostProfile',
      targetId: profile.id,
      after: { bankName: bank.name, accountNumberLast4: last4, accountName: resolved.accountName },
    });
    return { status: 'PENDING', approvalId: approval.id, bankName: bank.name, accountNumberLast4: last4, accountName: resolved.accountName, nameMatches, recipientCode: null };
  }

  // ---- ApprovalHandler (bank details) ------------------------------------------

  async onApproved({ approval, approverId }: ApprovalDecisionContext, session: ClientSession): Promise<void> {
    if (!approval.encryptedPayload) throw new Error('Bank change approval has no payload');
    const payload = JSON.parse(decryptSecret(approval.encryptedPayload, this.key())) as BankChangePayload;
    const profile = await this.profileModel.findById(approval.targetId).session(session).exec();
    if (!profile) throw AppException.notFound('Host profile');
    const before = profile.bankDetails
      ? { bankName: profile.bankDetails.bankName, accountNumberLast4: profile.bankDetails.accountNumberLast4 }
      : null;
    await this.profileModel.updateOne(
      { _id: profile._id },
      {
        $set: {
          bankDetails: {
            bankCode: payload.bankCode,
            bankName: payload.bankName,
            accountNumberEncrypted: encryptSecret(payload.accountNumber, this.key()),
            accountNumberLast4: payload.accountNumber.slice(-4),
            accountName: payload.accountName,
            // The transfer recipient (and subaccount) are created after commit (external calls).
            recipientCode: null,
            subaccountCode: null,
            accountFingerprint: this.accountFingerprint(payload.bankCode, payload.accountNumber),
            verifiedAt: new Date(),
          },
        },
      },
      { session },
    );
    await this.audit.record(
      {
        actorId: approverId,
        actorType: ActorType.Admin,
        action: AuditAction.BankDetailsChangeApproved,
        targetType: 'HostProfile',
        targetId: profile.id,
        before,
        after: { bankName: payload.bankName, accountNumberLast4: payload.accountNumber.slice(-4), accountName: payload.accountName },
        metadata: { approvalId: approval.id },
      },
      session,
    );
  }

  async onRejected({ approval, approverId, note }: ApprovalDecisionContext, session: ClientSession): Promise<void> {
    await this.audit.record(
      {
        actorId: approverId,
        actorType: ActorType.Admin,
        action: AuditAction.BankDetailsChangeRejected,
        targetType: 'HostProfile',
        targetId: String(approval.targetId),
        metadata: { approvalId: approval.id, note },
      },
      session,
    );
  }

  async afterDecision({ approval }: ApprovalDecisionContext, approved: boolean): Promise<void> {
    if (!approved) return;
    // Transfer recipient for the new account; payouts and publishing retry this if it fails here.
    await this.ensureTransferRecipient(approval.targetId).catch((error: unknown) =>
      this.logger.error({ msg: 'Could not create transfer recipient', hostProfileId: String(approval.targetId), error: (error as Error).message }),
    );
    await this.flagIfSharedAccount(approval.targetId, null).catch((error: unknown) =>
      this.logger.error({ msg: 'Shared account check failed', hostProfileId: String(approval.targetId), error: (error as Error).message }),
    );
    // Instant-settlement hosts need a subaccount for the new account; until it exists their sales go to escrow.
    const profile = await this.profileModel.findById(approval.targetId, { instantSettlement: 1 }).exec();
    if (profile?.instantSettlement) {
      await this.ensureSubaccount(approval.targetId).catch((error: unknown) =>
        this.logger.error({ msg: 'Could not create settlement subaccount', hostProfileId: String(approval.targetId), error: (error as Error).message }),
      );
    }
  }

  /**
   * Returns the Paystack settlement subaccount (ACCT_...) for the host's bank
   * account, creating it if needed. Stored with a compare-and-set on the bank
   * account it was made for, so a concurrent bank change never gets a stale code.
   */
  async ensureSubaccount(profileId: Types.ObjectId): Promise<string> {
    const profile = await this.profileModel.findById(profileId).select('+bankDetails.accountNumberEncrypted').exec();
    if (!profile?.bankDetails) throw AppException.unprocessable(ErrorCode.PayoutAccountRequired, 'Add a payout bank account first');
    if (profile.bankDetails.subaccountCode) return profile.bankDetails.subaccountCode;
    const { bankCode, accountNumberLast4 } = profile.bankDetails;
    const code = await this.payments.createSubaccount({
      businessName: profile.organisationName || profile.legalName || profile.displayName,
      bankCode,
      accountNumber: decryptSecret(profile.bankDetails.accountNumberEncrypted, this.key()),
      description: `Slotty host ${String(profile.userId)}`,
    });
    const stored = await this.profileModel
      .findOneAndUpdate(
        { _id: profile._id, 'bankDetails.bankCode': bankCode, 'bankDetails.accountNumberLast4': accountNumberLast4, 'bankDetails.subaccountCode': null },
        { $set: { 'bankDetails.subaccountCode': code } },
        { new: true },
      )
      .exec();
    if (!stored) {
      const current = await this.profileModel.findById(profile._id).exec();
      if (current?.bankDetails?.subaccountCode) return current.bankDetails.subaccountCode;
      throw AppException.conflict(ErrorCode.Conflict, 'The bank account changed while it was being linked. Please try again.');
    }
    await this.audit.record({
      actorType: ActorType.System,
      action: AuditAction.SettlementSubaccountCreated,
      targetType: 'HostProfile',
      targetId: profile.id,
      after: { subaccountCode: code, accountNumberLast4 },
    });
    return code;
  }

  /**
   * The subaccount to split a new payment with, or null to use escrow:
   * instant settlement must be on (platform and host), the host verified and
   * not suspended. Never throws: escrow is always a safe fallback.
   */
  async instantSettlementSubaccountFor(hostUserId: string | Types.ObjectId): Promise<string | null> {
    const profile = await this.profileModel
      .findOne({ userId: new Types.ObjectId(String(hostUserId)) }, { instantSettlement: 1, verificationStatus: 1, suspendedAt: 1, bankDetails: 1, bankReview: 1 })
      .exec();
    if (!profile?.instantSettlement || !profile.bankDetails || profile.suspendedAt || !this.isVerified(profile)) return null;
    if (profile.bankReview?.status === 'FLAGGED') return null;
    if (profile.bankDetails.subaccountCode) return profile.bankDetails.subaccountCode;
    return this.ensureSubaccount(profile._id).catch((error: unknown) => {
      this.logger.warn({ msg: 'Settlement subaccount unavailable; using escrow', hostUserId: String(hostUserId), error: (error as Error).message });
      return null;
    });
  }

  /**
   * Returns the Paystack transfer recipient (RCP_...) for the host's single
   * payout bank account, creating it if needed (after an approved bank
   * change). Throws if no bank account is on file.
   */
  async ensureTransferRecipient(profileId: Types.ObjectId): Promise<string> {
    const profile = await this.profileModel.findById(profileId).select('+bankDetails.accountNumberEncrypted').exec();
    if (!profile?.bankDetails) throw AppException.unprocessable(ErrorCode.PayoutAccountRequired, 'Add a payout bank account first');
    if (profile.bankDetails.recipientCode) return profile.bankDetails.recipientCode;
    const { bankCode, accountNumberLast4 } = profile.bankDetails;
    const code = await this.payments.createTransferRecipient({
      name: profile.bankDetails.accountName,
      accountNumber: decryptSecret(profile.bankDetails.accountNumberEncrypted, this.key()),
      bankCode,
    });
    // Store only if the bank account is still the one the recipient was made for.
    const stored = await this.profileModel
      .findOneAndUpdate(
        { _id: profile._id, 'bankDetails.bankCode': bankCode, 'bankDetails.accountNumberLast4': accountNumberLast4, 'bankDetails.recipientCode': null },
        { $set: { 'bankDetails.recipientCode': code } },
        { new: true },
      )
      .exec();
    if (!stored) {
      const current = await this.profileModel.findById(profile._id).exec();
      if (current?.bankDetails?.recipientCode) return current.bankDetails.recipientCode;
      throw AppException.conflict(ErrorCode.Conflict, 'The bank account changed while it was being linked. Please try again.');
    }
    return code;
  }

  /** The host's payout recipient, or null when they have no usable bank account right now. */
  async payoutRecipientFor(hostUserId: string | Types.ObjectId): Promise<string | null> {
    const profile = await this.profileModel.findOne({ userId: new Types.ObjectId(String(hostUserId)) }, { bankDetails: 1 }).exec();
    if (!profile?.bankDetails) return null;
    if (profile.bankDetails.recipientCode) return profile.bankDetails.recipientCode;
    return this.ensureTransferRecipient(profile._id).catch((error: unknown) => {
      this.logger.warn({ msg: 'Transfer recipient unavailable', hostUserId: String(hostUserId), error: (error as Error).message });
      return null;
    });
  }

  // ---- Admin operations ----------------------------------------------------------

  async decideVerification(hostUserId: string, adminId: string, approve: boolean, note?: string): Promise<HostProfileDocument> {
    const profile = await this.getByUserId(hostUserId);
    if (approve && !profile.legalName) throw AppException.unprocessable(ErrorCode.ValidationFailed, 'Host has not submitted a legal name');
    const before = { verificationStatus: profile.verificationStatus };
    profile.verificationStatus = approve ? HostVerificationStatus.Verified : HostVerificationStatus.Rejected;
    profile.verificationNote = note ?? null;
    profile.verifiedAt = approve ? new Date() : null;
    profile.verifiedBy = approve ? new Types.ObjectId(adminId) : null;
    await profile.save();
    await this.audit.record({
      actorId: adminId,
      actorType: ActorType.Admin,
      action: approve ? AuditAction.HostVerified : AuditAction.HostVerificationRejected,
      targetType: 'HostProfile',
      targetId: profile.id,
      before,
      after: { verificationStatus: profile.verificationStatus, note },
    });
    const user = await this.users.findById(profile.userId);
    if (user?.email) {
      await this.notifications.queue({
        channel: NotificationChannel.Email,
        to: user.email,
        userId: user.id,
        template: NotificationTemplate.HostVerificationUpdate,
        variables: { status: profile.verificationStatus, note },
      });
    }
    return profile;
  }

  async updateLimits(
    hostUserId: string,
    adminId: string,
    patch: { maxCapacityOverride?: number | null; earlyPayoutEnabled?: boolean; instantSettlement?: boolean; note?: string },
  ): Promise<HostProfileDocument> {
    let profile = await this.getByUserId(hostUserId);
    const before = { maxCapacityOverride: profile.maxCapacityOverride ?? null, earlyPayoutEnabled: profile.earlyPayoutEnabled, instantSettlement: !!profile.instantSettlement };
    if (patch.instantSettlement && !profile.instantSettlement) {
      // Money leaves Slotty's control at checkout, so only verified hosts with a linked bank account qualify.
      this.assertVerified(profile);
      if (profile.suspendedAt) throw AppException.unprocessable(ErrorCode.ValidationFailed, 'This host is suspended');
      if (!profile.bankDetails) throw AppException.unprocessable(ErrorCode.PayoutAccountRequired, 'The host has no payout bank account');
      this.assertBankNotUnderReview(profile);
      await this.assertInstantEligible(profile);
      await this.ensureSubaccount(profile._id);
      profile = await this.getByUserId(hostUserId);
    }
    if (patch.maxCapacityOverride !== undefined) profile.maxCapacityOverride = patch.maxCapacityOverride;
    if (patch.earlyPayoutEnabled !== undefined) profile.earlyPayoutEnabled = patch.earlyPayoutEnabled;
    if (patch.instantSettlement !== undefined) profile.instantSettlement = patch.instantSettlement;
    await profile.save();
    await this.audit.record({
      actorId: adminId,
      actorType: ActorType.Admin,
      action: AuditAction.HostLimitsChanged,
      targetType: 'HostProfile',
      targetId: profile.id,
      before,
      after: { maxCapacityOverride: profile.maxCapacityOverride ?? null, earlyPayoutEnabled: profile.earlyPayoutEnabled, instantSettlement: profile.instantSettlement },
      ...(patch.note ? { metadata: { note: patch.note } } : {}),
    });
    return profile;
  }

  private key(): Buffer {
    return this.config.get('security', { infer: true }).dataEncryptionKey;
  }

  /**
   * Instant settlement is earned by track record: enough completed events and
   * a low refund rate (both platform settings). Throws with the host's numbers.
   */
  async instantEligibility(hostUserId: Types.ObjectId): Promise<{ eligible: boolean; endedEvents: number; refundRatePercent: number; minEndedEvents: number; maxRefundRatePercent: number }> {
    const { instantMinEndedEvents, instantMaxRefundRatePercent } = await this.settings.get('payouts');
    const [endedEvents, paidOrders, refundedOrders] = await Promise.all([
      this.eventModel.countDocuments({ hostId: hostUserId, status: EventStatus.Ended }),
      this.orderModel.countDocuments({ hostId: hostUserId, status: { $in: [OrderStatus.Paid, OrderStatus.PartiallyRefunded, OrderStatus.Refunded] }, totalMinor: { $gt: 0 } }),
      this.orderModel.countDocuments({ hostId: hostUserId, status: { $in: [OrderStatus.PartiallyRefunded, OrderStatus.Refunded] }, totalMinor: { $gt: 0 } }),
    ]);
    const refundRatePercent = paidOrders > 0 ? Math.round((refundedOrders * 10_000) / paidOrders) / 100 : 0;
    return {
      eligible: endedEvents >= instantMinEndedEvents && refundRatePercent <= instantMaxRefundRatePercent,
      endedEvents,
      refundRatePercent,
      minEndedEvents: instantMinEndedEvents,
      maxRefundRatePercent: instantMaxRefundRatePercent,
    };
  }

  private async assertInstantEligible(profile: HostProfileDocument): Promise<void> {
    const result = await this.instantEligibility(profile.userId);
    if (!result.eligible) {
      throw AppException.unprocessable(
        ErrorCode.InstantSettlementNotEligible,
        `Instant settlement needs at least ${result.minEndedEvents} completed event(s) and a refund rate of at most ${result.maxRefundRatePercent}% (this host: ${result.endedEvents} completed, ${result.refundRatePercent}% refunded).`,
        result,
      );
    }
  }

  /** Throws unless the host is verified (used for early payouts). */
  assertVerified(profile: HostProfileDocument): void {
    if (!this.isVerified(profile)) {
      throw new AppException(ErrorCode.HostNotVerified, 'Only verified hosts can do this', HttpStatus.FORBIDDEN);
    }
  }
}
