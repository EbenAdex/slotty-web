import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { RequestContext } from '../../common/context/request-context';
import { AppException, ErrorCode } from '../../common/exceptions/app.exception';
import type { AccessTokenPayload } from '../../common/interfaces/auth-user.interface';
import { randomToken, safeEqual, sha256Hex } from '../../common/utils/crypto.util';
import { parseDurationSeconds } from '../../common/utils/duration.util';
import { addSeconds } from '../../common/utils/misc.util';
import { AppConfig } from '../../config/configuration';
import { RefreshSession, RefreshSessionDocument } from './schemas/refresh-session.schema';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresIn: number;
  refreshTokenExpiresAt: Date;
}

@Injectable()
export class TokenService {
  private readonly logger = new Logger(TokenService.name);

  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService<AppConfig, true>,
    @InjectModel(RefreshSession.name) private readonly sessionModel: Model<RefreshSession>,
  ) {}

  /** Starts a new session (login) and returns its first token pair. */
  async createSession(userId: string, options: { mfaVerified?: boolean } = {}): Promise<TokenPair> {
    const ctx = RequestContext.get();
    const sessionId = new Types.ObjectId();
    const refreshToken = this.composeRefreshToken(sessionId.toHexString());
    const expiresAt = addSeconds(new Date(), parseDurationSeconds(this.config.get('jwt', { infer: true }).refreshExpiration));
    await this.sessionModel.create({
      _id: sessionId,
      userId: new Types.ObjectId(userId),
      currentTokenHash: sha256Hex(refreshToken),
      expiresAt,
      mfaVerifiedAt: options.mfaVerified ? new Date() : null,
      userAgent: ctx?.userAgent,
      ip: ctx?.ip,
      lastUsedAt: new Date(),
    });
    return this.buildPair(userId, sessionId.toHexString(), refreshToken, expiresAt, !!options.mfaVerified);
  }

  /**
   * Single-use rotation. The compare-and-set on `currentTokenHash` ensures
   * only one caller can rotate a given token. Presenting a token that was
   * already rotated revokes the session: it means the token leaked.
   */
  async rotate(refreshToken: string): Promise<{ userId: string; pair: TokenPair }> {
    const sessionId = refreshToken.split('.')[0];
    if (!sessionId || !Types.ObjectId.isValid(sessionId)) throw this.invalid();
    const session = await this.sessionModel.findById(sessionId).select('+currentTokenHash +previousTokenHashes').exec();
    if (!session || session.revokedAt || session.expiresAt < new Date()) throw this.invalid();

    const presentedHash = sha256Hex(refreshToken);
    if (!safeEqual(presentedHash, session.currentTokenHash)) {
      if (session.previousTokenHashes.includes(presentedHash)) {
        await this.revokeSession(session.id, 'refresh_token_reuse');
        this.logger.warn({ msg: 'Refresh token reuse detected; session revoked', sessionId: session.id, userId: String(session.userId) });
        throw new AppException(ErrorCode.RefreshTokenReused, 'Session ended for your security. Please sign in again.', HttpStatus.UNAUTHORIZED);
      }
      throw this.invalid();
    }

    const nextToken = this.composeRefreshToken(session.id);
    const rotated = await this.sessionModel.updateOne(
      { _id: session._id, currentTokenHash: presentedHash, revokedAt: null },
      {
        $set: { currentTokenHash: sha256Hex(nextToken), lastUsedAt: new Date() },
        $push: { previousTokenHashes: { $each: [presentedHash], $slice: -50 } },
      },
    );
    if (rotated.modifiedCount === 0) {
      // Another request rotated this token first: treat as reuse.
      await this.revokeSession(session.id, 'refresh_token_race');
      throw new AppException(ErrorCode.RefreshTokenReused, 'Session ended for your security. Please sign in again.', HttpStatus.UNAUTHORIZED);
    }
    const userId = String(session.userId);
    return { userId, pair: await this.buildPair(userId, session.id, nextToken, session.expiresAt, !!session.mfaVerifiedAt) };
  }

  async markMfaVerified(sessionId: string, userId: string): Promise<TokenPair['accessToken']> {
    await this.sessionModel.updateOne({ _id: sessionId, revokedAt: null }, { $set: { mfaVerifiedAt: new Date() } });
    return this.signAccess(userId, sessionId, true);
  }

  async revokeSession(sessionId: string, reason: string): Promise<void> {
    await this.sessionModel.updateOne({ _id: sessionId, revokedAt: null }, { $set: { revokedAt: new Date(), revokedReason: reason } });
  }

  async revokeAllForUser(userId: string | Types.ObjectId, reason: string, exceptSessionId?: string): Promise<void> {
    await this.sessionModel.updateMany(
      {
        userId: new Types.ObjectId(String(userId)),
        revokedAt: null,
        ...(exceptSessionId ? { _id: { $ne: new Types.ObjectId(exceptSessionId) } } : {}),
      },
      { $set: { revokedAt: new Date(), revokedReason: reason } },
    );
  }

  listActiveSessions(userId: string): Promise<RefreshSessionDocument[]> {
    return this.sessionModel
      .find({ userId: new Types.ObjectId(userId), revokedAt: null, expiresAt: { $gt: new Date() } })
      .sort({ lastUsedAt: -1 })
      .exec();
  }

  private async buildPair(userId: string, sessionId: string, refreshToken: string, refreshExpiresAt: Date, mfa: boolean): Promise<TokenPair> {
    return {
      accessToken: await this.signAccess(userId, sessionId, mfa),
      refreshToken,
      accessTokenExpiresIn: parseDurationSeconds(this.config.get('jwt', { infer: true }).accessExpiration),
      refreshTokenExpiresAt: refreshExpiresAt,
    };
  }

  private signAccess(userId: string, sessionId: string, mfa: boolean): Promise<string> {
    const jwt = this.config.get('jwt', { infer: true });
    const payload: AccessTokenPayload = { sub: userId, sid: sessionId, mfa, typ: 'access' };
    return this.jwt.signAsync(payload, {
      secret: jwt.accessSecret,
      expiresIn: parseDurationSeconds(jwt.accessExpiration),
      issuer: jwt.issuer,
      algorithm: 'HS256',
    });
  }

  /** Opaque token "<sessionId>.<random>". Only its SHA-256 is stored. */
  private composeRefreshToken(sessionId: string): string {
    return `${sessionId}.${randomToken(48)}`;
  }

  private invalid(): AppException {
    return new AppException(ErrorCode.RefreshTokenInvalid, 'Invalid refresh token', HttpStatus.UNAUTHORIZED);
  }
}
