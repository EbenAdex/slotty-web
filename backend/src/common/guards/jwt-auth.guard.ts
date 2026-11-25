import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { AppConfig } from '../../config/configuration';
import { RefreshSession } from '../../modules/auth/schemas/refresh-session.schema';
import { User } from '../../modules/users/schemas/user.schema';
import { RequestContext } from '../context/request-context';
import { IS_PUBLIC_KEY, OPTIONAL_AUTH_KEY } from '../decorators/auth.decorators';
import { UserStatus } from '../enums';
import { AppException, ErrorCode } from '../exceptions/app.exception';
import type { AccessTokenPayload, AuthenticatedRequest } from '../interfaces/auth-user.interface';

/** Admin two-factor verification lasts at most one working day per session. */
export const ADMIN_MFA_MAX_AGE_MS = 12 * 3600 * 1000;

/**
 * Global guard. Verifies the access token, then re-checks the session and the
 * user in the database on every request, so logout, refresh-token reuse
 * detection and account suspension take effect immediately rather than when
 * the access token expires.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly config: ConfigService<AppConfig, true>,
    @InjectModel(User.name) private readonly userModel: Model<User>,
    @InjectModel(RefreshSession.name) private readonly sessionModel: Model<RefreshSession>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    const targets = [context.getHandler(), context.getClass()];
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets);
    const isOptional = this.reflector.getAllAndOverride<boolean>(OPTIONAL_AUTH_KEY, targets);
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = this.extractToken(req);

    if (isPublic && !isOptional) return true;
    if (!token) {
      if (isOptional || isPublic) return true;
      throw new AppException(ErrorCode.Unauthorized, 'Authentication required', HttpStatus.UNAUTHORIZED);
    }

    let payload: AccessTokenPayload;
    try {
      const jwt = this.config.get('jwt', { infer: true });
      payload = await this.jwt.verifyAsync<AccessTokenPayload>(token, { secret: jwt.accessSecret, issuer: jwt.issuer, algorithms: ['HS256'] });
    } catch {
      throw new AppException(ErrorCode.Unauthorized, 'Invalid or expired access token', HttpStatus.UNAUTHORIZED);
    }
    if (payload.typ !== 'access' || !Types.ObjectId.isValid(payload.sub) || !Types.ObjectId.isValid(payload.sid)) {
      throw new AppException(ErrorCode.Unauthorized, 'Invalid access token', HttpStatus.UNAUTHORIZED);
    }

    const [session, user] = await Promise.all([
      this.sessionModel.findById(payload.sid, { userId: 1, revokedAt: 1, expiresAt: 1, mfaVerifiedAt: 1 }).lean().exec(),
      this.userModel.findById(payload.sub, { roles: 1, status: 1, email: 1, phone: 1, fullName: 1 }).lean().exec(),
    ]);
    if (!session || session.revokedAt || session.expiresAt < new Date() || String(session.userId) !== payload.sub) {
      throw new AppException(ErrorCode.Unauthorized, 'Session has ended, please sign in again', HttpStatus.UNAUTHORIZED);
    }
    if (!user || user.status === UserStatus.Deleted) {
      throw new AppException(ErrorCode.Unauthorized, 'Account not found', HttpStatus.UNAUTHORIZED);
    }
    if (user.status === UserStatus.Suspended) {
      throw new AppException(ErrorCode.AccountSuspended, 'This account is suspended. Contact support.', HttpStatus.FORBIDDEN);
    }

    req.user = {
      id: payload.sub,
      sessionId: payload.sid,
      roles: user.roles,
      // MFA must be recorded on the session itself (not just claimed in the
      // token) and is re-required after ADMIN_MFA_MAX_AGE_MS.
      mfaVerified:
        payload.mfa === true &&
        !!session.mfaVerifiedAt &&
        Date.now() - new Date(session.mfaVerifiedAt).getTime() < ADMIN_MFA_MAX_AGE_MS,
      email: user.email,
      phone: user.phone,
      fullName: user.fullName,
    };
    RequestContext.setUserId(payload.sub);
    return true;
  }

  private extractToken(req: AuthenticatedRequest): string | undefined {
    const header = req.headers.authorization;
    if (!header) return undefined;
    // Tolerate extra whitespace (e.g. a token pasted with a leading space or newline).
    const match = /^bearer\s+(\S+)\s*$/i.exec(header.trim());
    return match?.[1];
  }
}
