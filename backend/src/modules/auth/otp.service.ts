import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { NotificationChannel, OtpChannel, OtpPurpose } from '../../common/enums';
import { AppException, ErrorCode } from '../../common/exceptions/app.exception';
import { randomNumericCode, safeEqual, sha256Hex } from '../../common/utils/crypto.util';
import { addSeconds } from '../../common/utils/misc.util';
import { AppConfig } from '../../config/configuration';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationTemplate } from '../notifications/templates';
import { OtpCode } from './schemas/otp-code.schema';

/** Max codes per identifier+purpose within the window (on top of per-IP rate limiting). */
const MAX_CODES_PER_WINDOW = 5;
const WINDOW_SECONDS = 15 * 60;

export interface IssueOtpOptions {
  userId?: string | null;
  pending?: { fullName?: string; passwordHash?: string; directorCode?: string };
}

export interface VerifiedOtp {
  userId: Types.ObjectId | null;
  pending: { fullName?: string; passwordHash?: string; directorCode?: string } | null;
}

@Injectable()
export class OtpService {
  constructor(
    @InjectModel(OtpCode.name) private readonly otpModel: Model<OtpCode>,
    private readonly notifications: NotificationsService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  /** Creates and delivers a new code, invalidating earlier unused codes for the same purpose. */
  async issue(identifier: string, channel: OtpChannel, purpose: OtpPurpose, options: IssueOtpOptions = {}): Promise<void> {
    const since = addSeconds(new Date(), -WINDOW_SECONDS);
    const recent = await this.otpModel.countDocuments({ identifier, purpose, createdAt: { $gte: since } });
    if (recent >= MAX_CODES_PER_WINDOW) {
      throw new AppException(ErrorCode.RateLimited, 'Too many codes requested. Please wait a few minutes.', HttpStatus.TOO_MANY_REQUESTS);
    }
    if (channel === OtpChannel.Sms && !this.notifications.smsEnabled) {
      throw AppException.badRequest(ErrorCode.ValidationFailed, 'SMS codes are not available right now. Please use your email address.');
    }
    const { ttlSeconds } = this.config.get('otp', { infer: true });
    const code = randomNumericCode(6);
    await this.otpModel.updateMany({ identifier, purpose, consumedAt: null }, { $set: { consumedAt: new Date() } });
    await this.otpModel.create({
      identifier,
      channel,
      purpose,
      codeHash: this.hash(identifier, purpose, code),
      expiresAt: addSeconds(new Date(), ttlSeconds),
      userId: options.userId ? new Types.ObjectId(options.userId) : null,
      pending: options.pending ?? null,
    });
    await this.notifications.sendSensitiveNow({
      channel: channel === OtpChannel.Email ? NotificationChannel.Email : NotificationChannel.Sms,
      to: identifier,
      template: NotificationTemplate.OtpCode,
      variables: { code, minutes: Math.round(ttlSeconds / 60), purpose },
      userId: options.userId ?? null,
    });
  }

  /**
   * Verifies a code. An attempt is claimed atomically BEFORE comparing, so
   * parallel guesses cannot exceed the attempt limit, and a correct code can
   * only be consumed once.
   */
  async verify(identifier: string, purpose: OtpPurpose, code: string): Promise<VerifiedOtp> {
    const { maxAttempts } = this.config.get('otp', { infer: true });
    const latest = await this.otpModel
      .findOne({ identifier, purpose, consumedAt: null })
      .sort({ createdAt: -1 })
      .select('+codeHash +pending')
      .exec();
    if (!latest) throw AppException.badRequest(ErrorCode.OtpInvalid, 'Invalid or expired code');
    if (latest.expiresAt < new Date()) throw AppException.badRequest(ErrorCode.OtpExpired, 'This code has expired. Request a new one.');

    const claimed = await this.otpModel.updateOne(
      { _id: latest._id, consumedAt: null, attempts: { $lt: maxAttempts } },
      { $inc: { attempts: 1 } },
    );
    if (claimed.modifiedCount === 0) {
      throw AppException.badRequest(ErrorCode.OtpAttemptsExceeded, 'Too many incorrect attempts. Request a new code.');
    }
    if (!/^\d{6}$/.test(code) || !safeEqual(this.hash(identifier, purpose, code), latest.codeHash)) {
      throw AppException.badRequest(ErrorCode.OtpInvalid, 'Invalid or expired code');
    }
    const consumed = await this.otpModel.updateOne({ _id: latest._id, consumedAt: null }, { $set: { consumedAt: new Date() } });
    if (consumed.modifiedCount === 0) throw AppException.badRequest(ErrorCode.OtpInvalid, 'Invalid or expired code');
    return { userId: latest.userId ?? null, pending: latest.pending ?? null };
  }

  private hash(identifier: string, purpose: OtpPurpose, code: string): string {
    return sha256Hex(`${this.config.get('security', { infer: true }).otpPepper}|${identifier}|${purpose}|${code}`);
  }
}
