import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { AppException, ErrorCode } from '../../common/exceptions/app.exception';
import { decryptSecret, encryptSecret } from '../../common/utils/crypto.util';
import { buildOtpAuthUrl, generateTotpSecret, matchTotpStep } from '../../common/utils/totp.util';
import { AppConfig } from '../../config/configuration';
import { AdminUser } from '../admin/schemas/admin.schemas';
import { AuditAction } from '../audit-logs/audit-actions';
import { AuditLogService } from '../audit-logs/audit-log.service';
import { ActorType } from '../audit-logs/schemas/audit-log.schema';

/** TOTP two-factor authentication, mandatory for every admin account. */
@Injectable()
export class MfaService {
  constructor(
    @InjectModel(AdminUser.name) private readonly adminUserModel: Model<AdminUser>,
    private readonly audit: AuditLogService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  /** Generates a new secret. Allowed only until 2FA is enabled; resetting requires a super admin. */
  async beginSetup(userId: string, accountLabel: string): Promise<{ secret: string; otpauthUrl: string }> {
    const admin = await this.getAdmin(userId);
    if (admin.twoFactorEnabledAt) {
      throw AppException.conflict(ErrorCode.Conflict, 'Two-factor authentication is already enabled');
    }
    const secret = generateTotpSecret();
    await this.adminUserModel.updateOne({ _id: admin._id }, { $set: { totpSecretEncrypted: encryptSecret(secret, this.key()) } });
    return { secret, otpauthUrl: buildOtpAuthUrl(secret, accountLabel) };
  }

  async enable(userId: string, code: string): Promise<void> {
    const admin = await this.getAdmin(userId);
    if (admin.twoFactorEnabledAt) throw AppException.conflict(ErrorCode.Conflict, 'Two-factor authentication is already enabled');
    await this.verifyCode(admin._id, admin.totpSecretEncrypted, code);
    await this.adminUserModel.updateOne({ _id: admin._id }, { $set: { twoFactorEnabledAt: new Date() } });
    await this.audit.record({ actorId: userId, actorType: ActorType.Admin, action: AuditAction.AdminTwoFactorEnabled, targetType: 'AdminUser', targetId: admin.id });
  }

  async verify(userId: string, code: string): Promise<void> {
    const admin = await this.getAdmin(userId);
    if (!admin.twoFactorEnabledAt) {
      throw new AppException(ErrorCode.MfaRequired, 'Set up two-factor authentication first', HttpStatus.FORBIDDEN, { details: { setupRequired: true } });
    }
    await this.verifyCode(admin._id, admin.totpSecretEncrypted, code);
  }

  /** Rejects reuse of an already accepted code (time-step replay). */
  private async verifyCode(adminId: Types.ObjectId, encrypted: string | null | undefined, code: string): Promise<void> {
    if (!encrypted) throw AppException.badRequest(ErrorCode.MfaInvalid, 'Start two-factor setup first');
    const step = matchTotpStep(decryptSecret(encrypted, this.key()), code);
    if (step === null) throw new AppException(ErrorCode.MfaInvalid, 'Invalid authentication code', HttpStatus.UNAUTHORIZED);
    const accepted = await this.adminUserModel.updateOne(
      { _id: adminId, $or: [{ lastTotpStep: null }, { lastTotpStep: { $exists: false } }, { lastTotpStep: { $lt: step } }] },
      { $set: { lastTotpStep: step } },
    );
    if (accepted.modifiedCount === 0) {
      throw new AppException(ErrorCode.MfaInvalid, 'This code was already used. Wait for the next one.', HttpStatus.UNAUTHORIZED);
    }
  }

  private async getAdmin(userId: string) {
    const admin = await this.adminUserModel
      .findOne({ userId: new Types.ObjectId(userId), isActive: true })
      .select('+totpSecretEncrypted')
      .exec();
    if (!admin) throw AppException.forbidden('Two-factor setup is only for admin accounts');
    return admin;
  }

  private key(): Buffer {
    return this.config.get('security', { infer: true }).dataEncryptionKey;
  }
}
