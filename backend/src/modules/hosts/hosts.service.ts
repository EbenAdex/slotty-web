import { HttpStatus, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, mongo, Types } from 'mongoose';
import { ApprovalType, HostVerificationStatus, NotificationChannel, Role } from '../../common/enums';
import { AppException, ErrorCode } from '../../common/exceptions/app.exception';
import { decryptSecret, encryptSecret } from '../../common/utils/crypto.util';
import { AppConfig } from '../../config/configuration';
import { TransactionRunner } from '../../database/transaction-runner.service';
import { ApprovalDecisionContext, ApprovalHandler, ApprovalsService } from '../approvals/approvals.service';
import { AuditAction } from '../audit-logs/audit-actions';
import { AuditLogService } from '../audit-logs/audit-log.service';
import { ActorType } from '../audit-logs/schemas/audit-log.schema';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationTemplate } from '../notifications/templates';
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
    private readonly users: UsersService,
    private readonly settings: PlatformSettingsService,
    private readonly approvals: ApprovalsService,
    private readonly payments: PaymentProvider,
    private readonly audit: AuditLogService,
    private readonly notifications: NotificationsService,
    private readonly tx: TransactionRunner,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  onModuleInit(): void {
    this.approvals.registerHandler(ApprovalType.BankDetailsChange, this);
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
    try {
      const profile = await this.tx.run(async (session) => {
        const [created] = await this.profileModel.create(
          [{ userId: user._id, displayName: dto.displayName.trim(), organisationName: dto.organisationName?.trim(), bio: dto.bio }],
          { session },
        );
        await this.users.addRole(user._id, Role.Host, session);
        return created;
      });
      return profile;
    } catch (error) {
      if (error instanceof mongo.MongoServerError && error.code === 11000) {
        throw AppException.conflict(ErrorCode.Conflict, 'You are already a host');
      }
      throw error;
    }
  }

  async getByUserId(userId: string | Types.ObjectId, session?: ClientSession): Promise<HostProfileDocument> {
    const profile = await this.profileModel.findOne({ userId: new Types.ObjectId(String(userId)) }).session(session ?? null).exec();
    if (!profile) throw AppException.notFound('Host profile');
    return profile;
  }

  findByUserIds(userIds: Types.ObjectId[]): Promise<HostProfileDocument[]> {
    return this.profileModel.find({ userId: { $in: userIds } }).exec();
  }

  async update(userId: string, dto: UpdateHostProfileDto): Promise<HostProfileDocument> {
    const profile = await this.profileModel.findOneAndUpdate({ userId: new Types.ObjectId(userId) }, { $set: dto }, { new: true }).exec();
    if (!profile) throw AppException.notFound('Host profile');
    return profile;
  }

  async submitVerification(userId: string, legalName: string): Promise<HostProfileDocument> {
    const profile = await this.getByUserId(userId);
    if (profile.verificationStatus === HostVerificationStatus.Verified) {
      throw AppException.conflict(ErrorCode.Conflict, 'You are already verified');
    }
    profile.legalName = legalName.trim();
    profile.verificationStatus = HostVerificationStatus.Pending;
    profile.verificationSubmittedAt = new Date();
    profile.verificationNote = null;
    return profile.save();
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
   * Requests new payout bank details. The account is resolved with the bank
   * via Paystack, the name is compared with the verified legal name, and the
   * change only applies after an admin approves it (second approval).
   */
  async requestBankDetailsChange(userId: string, bankCode: string, accountNumber: string): Promise<BankChangeRequestResponseDto> {
    const profile = await this.getByUserId(userId);
    if (!profile.legalName) {
      throw AppException.unprocessable(ErrorCode.HostNotVerified, 'Submit your legal name for verification before adding a bank account');
    }
    const banks = await this.payments.listBanks();
    const bank = banks.find((b) => b.code === bankCode);
    if (!bank) throw AppException.badRequest(ErrorCode.ValidationFailed, 'Unknown bank');
    const resolved = await this.payments.resolveAccount(accountNumber, bankCode);
    const nameMatches = namesMatch(resolved.accountName, profile.legalName);
    if (!nameMatches) {
      throw AppException.unprocessable(
        ErrorCode.BankNameMismatch,
        `The account name "${resolved.accountName}" does not match your verified name. Payouts can only go to your own account.`,
      );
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
        accountNumberLast4: accountNumber.slice(-4),
        accountName: resolved.accountName,
        nameMatches,
        replacesExisting: !!profile.bankDetails,
      },
      encryptedPayload: encryptSecret(JSON.stringify(payload), this.key()),
    });
    await this.audit.record({
      actorId: userId,
      actorType: ActorType.User,
      action: AuditAction.BankDetailsChangeRequested,
      targetType: 'HostProfile',
      targetId: profile.id,
      after: { bankName: bank.name, accountNumberLast4: accountNumber.slice(-4), accountName: resolved.accountName },
    });
    return {
      approvalId: approval.id,
      bankName: bank.name,
      accountNumberLast4: accountNumber.slice(-4),
      accountName: resolved.accountName,
      nameMatches,
      status: approval.status,
    };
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
            // Transfer recipient is created after commit (external call).
            recipientCode: null,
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
    // Create the Paystack transfer recipient now; payouts retry this if it fails here.
    await this.ensureTransferRecipient(approval.targetId).catch((error: unknown) =>
      this.logger.error({ msg: 'Could not create transfer recipient', hostProfileId: String(approval.targetId), error: (error as Error).message }),
    );
  }

  /** Returns the Paystack recipient code, creating it if needed. */
  async ensureTransferRecipient(profileId: Types.ObjectId): Promise<string> {
    const profile = await this.profileModel.findById(profileId).select('+bankDetails.accountNumberEncrypted').exec();
    if (!profile?.bankDetails) throw AppException.unprocessable(ErrorCode.PayoutNotAllowed, 'No approved bank account on file');
    if (profile.bankDetails.recipientCode) return profile.bankDetails.recipientCode;
    const code = await this.payments.createTransferRecipient({
      name: profile.bankDetails.accountName,
      accountNumber: decryptSecret(profile.bankDetails.accountNumberEncrypted, this.key()),
      bankCode: profile.bankDetails.bankCode,
    });
    await this.profileModel.updateOne({ _id: profile._id }, { $set: { 'bankDetails.recipientCode': code } });
    return code;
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
    patch: { maxCapacityOverride?: number | null; earlyPayoutEnabled?: boolean },
  ): Promise<HostProfileDocument> {
    const profile = await this.getByUserId(hostUserId);
    const before = { maxCapacityOverride: profile.maxCapacityOverride ?? null, earlyPayoutEnabled: profile.earlyPayoutEnabled };
    if (patch.maxCapacityOverride !== undefined) profile.maxCapacityOverride = patch.maxCapacityOverride;
    if (patch.earlyPayoutEnabled !== undefined) profile.earlyPayoutEnabled = patch.earlyPayoutEnabled;
    await profile.save();
    await this.audit.record({
      actorId: adminId,
      actorType: ActorType.Admin,
      action: AuditAction.HostLimitsChanged,
      targetType: 'HostProfile',
      targetId: profile.id,
      before,
      after: { maxCapacityOverride: profile.maxCapacityOverride ?? null, earlyPayoutEnabled: profile.earlyPayoutEnabled },
    });
    return profile;
  }

  private key(): Buffer {
    return this.config.get('security', { infer: true }).dataEncryptionKey;
  }

  /** Throws unless the host is verified (used for early payouts). */
  assertVerified(profile: HostProfileDocument): void {
    if (!this.isVerified(profile)) {
      throw new AppException(ErrorCode.HostNotVerified, 'Only verified hosts can do this', HttpStatus.FORBIDDEN);
    }
  }
}
