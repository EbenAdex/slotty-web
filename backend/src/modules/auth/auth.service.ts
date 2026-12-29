import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import * as argon2 from 'argon2';
import { Model, mongo, Types } from 'mongoose';
import { OtpChannel, OtpPurpose, Role, UserSource, UserStatus } from '../../common/enums';
import { AppException, ErrorCode } from '../../common/exceptions/app.exception';
import { isEmailIdentifier, normalizeEmail, normalizePhone } from '../../common/utils/identity.util';
import { AdminUser } from '../admin/schemas/admin.schemas';
import { toUserResponse } from '../users/dto/user.dto';
import { User, UserDocument } from '../users/schemas/user.schema';
import { DirectorsService } from '../directors/directors.service';
import { UsersService } from '../users/users.service';
import { AuthTokensDto, ContactKind } from './dto/auth.dto';
import { GoogleAuthService } from './google-auth.service';
import { OtpService } from './otp.service';
import { TokenService } from './token.service';

interface ParsedIdentifier {
  value: string;
  channel: OtpChannel;
  email: string | null;
  phone: string | null;
}

const ARGON2_OPTIONS: argon2.HashOptions & { raw: false } = { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1, raw: false };

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  /** Hash of a random string, verified against when a user does not exist so timing does not reveal accounts. */
  private dummyHashPromise: Promise<string> | null = null;

  constructor(
    private readonly users: UsersService,
    private readonly otp: OtpService,
    private readonly tokens: TokenService,
    private readonly google: GoogleAuthService,
    @InjectModel(User.name) private readonly userModel: Model<User>,
    @InjectModel(AdminUser.name) private readonly adminUserModel: Model<AdminUser>,
    private readonly directors: DirectorsService,
  ) {}

  parseIdentifier(raw: string): ParsedIdentifier {
    if (isEmailIdentifier(raw)) {
      const email = normalizeEmail(raw);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw AppException.badRequest(ErrorCode.ValidationFailed, 'Email address is not valid');
      return { value: email, channel: OtpChannel.Email, email, phone: null };
    }
    const phone = normalizePhone(raw);
    if (!phone) throw AppException.badRequest(ErrorCode.ValidationFailed, 'Enter a valid email address or phone number');
    return { value: phone, channel: OtpChannel.Sms, email: null, phone };
  }

  /**
   * Sends a sign-in code. Works for new and existing people alike (the
   * account is created on verification), so the response never reveals
   * whether an account exists.
   */
  async requestLoginOtp(identifier: string): Promise<void> {
    const parsed = this.parseIdentifier(identifier);
    await this.otp.issue(parsed.value, parsed.channel, OtpPurpose.Login);
  }

  /**
   * Registration = a sign-in code with profile details attached. The account
   * and password are only created after the code proves ownership.
   */
  async register(input: { fullName: string; email?: string; phone?: string; password?: string; directorCode?: string }): Promise<void> {
    const parsed = this.parseIdentifier(input.email ?? input.phone ?? '');
    // A code the person typed must be valid now; it is checked again when the account is created.
    const directorCode = input.directorCode ? (await this.directors.requireUsable(input.directorCode, 'signup')).code.code : undefined;
    const existing = await this.users.findByIdentifier(parsed);
    const pending = existing
      ? undefined // never let registration overwrite an existing account's details
      : { fullName: input.fullName.trim(), passwordHash: input.password ? await this.hashPassword(input.password) : undefined, directorCode };
    await this.otp.issue(parsed.value, parsed.channel, OtpPurpose.Login, { pending });
  }

  async verifyLoginOtp(identifier: string, code: string): Promise<AuthTokensDto> {
    const parsed = this.parseIdentifier(identifier);
    const { pending } = await this.otp.verify(parsed.value, OtpPurpose.Login, code);
    const now = new Date();
    const { user, created } = await this.users.findOrCreate(
      { email: parsed.email, phone: parsed.phone, fullName: pending?.fullName },
      pending ? UserSource.Registration : UserSource.OtpLogin,
      {
        emailVerifiedAt: parsed.email ? now : null,
        phoneVerifiedAt: parsed.phone ? now : null,
        passwordHash: pending?.passwordHash ?? null,
      },
    );
    if (created && pending?.directorCode) await this.attributeDirector(user._id, pending.directorCode);
    // Owning the inbox/phone verifies it for existing (e.g. guest-checkout) accounts too.
    const verifiedField = parsed.email ? 'emailVerifiedAt' : 'phoneVerifiedAt';
    if (!created && !user[verifiedField]) {
      await this.userModel.updateOne({ _id: user._id }, { $set: { [verifiedField]: now } });
      user.set(verifiedField, now);
    }
    return this.completeLogin(user, created);
  }

  async loginWithPassword(identifier: string, password: string): Promise<AuthTokensDto> {
    const parsed = this.parseIdentifier(identifier);
    const user = await this.userModel
      .findOne(parsed.email ? { email: parsed.email } : { phone: parsed.phone })
      .select('+passwordHash')
      .exec();
    const hash = user?.passwordHash ?? (await this.dummyHash());
    const valid = await argon2.verify(hash, password).catch(() => false);
    // Password sign-in only for identifiers the person has verified.
    const identifierVerified = parsed.email ? !!user?.emailVerifiedAt : !!user?.phoneVerifiedAt;
    if (!user || !user.passwordHash || !valid || !identifierVerified) {
      throw new AppException(ErrorCode.InvalidCredentials, 'Incorrect sign-in details', HttpStatus.UNAUTHORIZED);
    }
    return this.completeLogin(user, false);
  }

  /** Director attribution must never block sign-in. */
  private async attributeDirector(userId: Types.ObjectId, code: string): Promise<void> {
    await this.directors.attributeSignup(userId, code).catch((error: unknown) => {
      this.logger.error({ msg: 'Director attribution failed', userId: String(userId), error: (error as Error).message });
    });
  }

  async loginWithGoogle(idToken: string, directorCode?: string): Promise<AuthTokensDto> {
    if (directorCode) await this.directors.requireUsable(directorCode, 'signup');
    const identity = await this.google.verifyIdToken(idToken);
    if (!identity.emailVerified) {
      throw new AppException(ErrorCode.InvalidCredentials, 'Your Google email address is not verified', HttpStatus.UNAUTHORIZED);
    }
    const email = normalizeEmail(identity.email);
    const bySubject = await this.userModel.findOne({ googleSubject: identity.subject }).exec();
    if (bySubject) return this.completeLogin(bySubject, false);

    const { user, created } = await this.users.findOrCreate({ email, fullName: identity.name }, UserSource.Google, {
      emailVerifiedAt: new Date(),
      googleSubject: identity.subject,
    });
    if (created && directorCode) await this.attributeDirector(user._id, directorCode);
    if (!created) {
      // Google verified the email, so linking to the account with that email is safe.
      await this.userModel.updateOne(
        { _id: user._id },
        { $set: { googleSubject: identity.subject, ...(user.emailVerifiedAt ? {} : { emailVerifiedAt: new Date() }) } },
      );
    }
    return this.completeLogin(user, created);
  }

  async refresh(refreshToken: string) {
    const { userId, pair } = await this.tokens.rotate(refreshToken);
    const user = await this.users.findById(userId);
    if (!user || user.status !== UserStatus.Active) {
      await this.tokens.revokeAllForUser(userId, 'account_inactive');
      throw new AppException(ErrorCode.AccountSuspended, 'This account cannot sign in', HttpStatus.FORBIDDEN);
    }
    return pair;
  }

  logout(sessionId: string): Promise<void> {
    return this.tokens.revokeSession(sessionId, 'logout');
  }

  logoutAll(userId: string): Promise<void> {
    return this.tokens.revokeAllForUser(userId, 'logout_all');
  }

  async requestPasswordReset(identifier: string): Promise<void> {
    const parsed = this.parseIdentifier(identifier);
    const user = await this.users.findByIdentifier(parsed);
    // Silently do nothing for unknown or inactive accounts (no account enumeration).
    if (!user || user.status !== UserStatus.Active) return;
    await this.otp.issue(parsed.value, parsed.channel, OtpPurpose.PasswordReset, { userId: user.id });
  }

  async resetPassword(identifier: string, code: string, newPassword: string): Promise<void> {
    const parsed = this.parseIdentifier(identifier);
    await this.otp.verify(parsed.value, OtpPurpose.PasswordReset, code);
    const user = await this.users.findByIdentifier(parsed);
    if (!user || user.status !== UserStatus.Active) throw AppException.badRequest(ErrorCode.OtpInvalid, 'Invalid or expired code');
    const verifiedField = parsed.email ? 'emailVerifiedAt' : 'phoneVerifiedAt';
    await this.userModel.updateOne(
      { _id: user._id },
      { $set: { passwordHash: await this.hashPassword(newPassword), ...(user[verifiedField] ? {} : { [verifiedField]: new Date() }) } },
    );
    // A reset means the old credentials may be compromised: end every session.
    await this.tokens.revokeAllForUser(user._id, 'password_reset');
  }

  async changePassword(userId: string, currentSessionId: string, current: string | undefined, next: string): Promise<void> {
    const user = await this.userModel.findById(userId).select('+passwordHash').exec();
    if (!user) throw AppException.notFound('User');
    if (user.passwordHash) {
      const ok = current ? await argon2.verify(user.passwordHash, current).catch(() => false) : false;
      if (!ok) throw new AppException(ErrorCode.InvalidCredentials, 'Current password is incorrect', HttpStatus.UNAUTHORIZED);
    }
    await this.userModel.updateOne({ _id: user._id }, { $set: { passwordHash: await this.hashPassword(next) } });
    // Keep this session; end the others.
    await this.tokens.revokeAllForUser(user._id, 'password_changed', currentSessionId);
  }

  async requestContactVerification(userId: string, kind: ContactKind, value: string): Promise<void> {
    const parsed = this.parseContact(kind, value);
    const owner = await this.users.findByIdentifier(parsed);
    if (owner && owner.id !== userId) {
      throw AppException.conflict(ErrorCode.IdentityConflict, 'This contact is already linked to another account');
    }
    await this.otp.issue(parsed.value, parsed.channel, kind === ContactKind.Email ? OtpPurpose.VerifyEmail : OtpPurpose.VerifyPhone, { userId });
  }

  async confirmContactVerification(userId: string, kind: ContactKind, value: string, code: string): Promise<UserDocument> {
    const parsed = this.parseContact(kind, value);
    const purpose = kind === ContactKind.Email ? OtpPurpose.VerifyEmail : OtpPurpose.VerifyPhone;
    const verified = await this.otp.verify(parsed.value, purpose, code);
    if (!verified.userId || String(verified.userId) !== userId) throw AppException.badRequest(ErrorCode.OtpInvalid, 'Invalid or expired code');
    const update =
      kind === ContactKind.Email ? { email: parsed.email, emailVerifiedAt: new Date() } : { phone: parsed.phone, phoneVerifiedAt: new Date() };
    try {
      const user = await this.userModel.findByIdAndUpdate(userId, { $set: update }, { new: true }).exec();
      if (!user) throw AppException.notFound('User');
      return user;
    } catch (error) {
      if (error instanceof mongo.MongoServerError && error.code === 11000) {
        throw AppException.conflict(ErrorCode.IdentityConflict, 'This contact is already linked to another account');
      }
      throw error;
    }
  }

  private parseContact(kind: ContactKind, value: string): ParsedIdentifier {
    const parsed = this.parseIdentifier(value);
    if ((kind === ContactKind.Email) !== (parsed.channel === OtpChannel.Email)) {
      throw AppException.badRequest(ErrorCode.ValidationFailed, `Value is not a valid ${kind.toLowerCase()}`);
    }
    return parsed;
  }

  private async completeLogin(user: UserDocument, isNewUser: boolean): Promise<AuthTokensDto> {
    if (user.status === UserStatus.Suspended) {
      throw new AppException(ErrorCode.AccountSuspended, 'This account is suspended. Contact support.', HttpStatus.FORBIDDEN);
    }
    if (user.status === UserStatus.Deleted) {
      throw new AppException(ErrorCode.InvalidCredentials, 'Incorrect sign-in details', HttpStatus.UNAUTHORIZED);
    }
    await this.userModel.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() } });
    const pair = await this.tokens.createSession(user.id);
    const isAdmin = user.roles.includes(Role.Admin)
      ? !!(await this.adminUserModel.exists({ userId: new Types.ObjectId(user.id), isActive: true }))
      : false;
    const withHash = await this.userModel.findById(user._id, { passwordHash: 1 }).select('+passwordHash').lean().exec();
    return { ...pair, user: toUserResponse(user, !!withHash?.passwordHash), isNewUser, mfaRequired: isAdmin };
  }

  private hashPassword(password: string): Promise<string> {
    return argon2.hash(password, ARGON2_OPTIONS);
  }

  private dummyHash(): Promise<string> {
    const pending = this.dummyHashPromise ?? argon2.hash(`dummy-${Math.random()}`, ARGON2_OPTIONS);
    this.dummyHashPromise = pending;
    return pending;
  }
}
