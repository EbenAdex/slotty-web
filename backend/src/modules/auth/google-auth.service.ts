import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OAuth2Client } from 'google-auth-library';
import { AppException, ErrorCode } from '../../common/exceptions/app.exception';
import { AppConfig } from '../../config/configuration';

export interface GoogleIdentity {
  subject: string;
  email: string;
  emailVerified: boolean;
  name?: string;
}

/**
 * Google Sign-In: the frontend obtains an ID token with Google Identity
 * Services and posts it here. We verify signature, audience, issuer and
 * expiry with Google's library; no client secret is needed for this flow.
 */
@Injectable()
export class GoogleAuthService {
  private client: OAuth2Client | null = null;

  constructor(private readonly config: ConfigService<AppConfig, true>) {}

  get isConfigured(): boolean {
    return !!this.config.get('google', { infer: true }).clientId;
  }

  async verifyIdToken(idToken: string): Promise<GoogleIdentity> {
    const { clientId } = this.config.get('google', { infer: true });
    if (!clientId) {
      throw new AppException(ErrorCode.ServiceUnavailable, 'Google sign-in is not available', HttpStatus.SERVICE_UNAVAILABLE);
    }
    this.client ??= new OAuth2Client(clientId);
    try {
      const ticket = await this.client.verifyIdToken({ idToken, audience: clientId });
      const payload = ticket.getPayload();
      if (!payload?.sub || !payload.email) throw new Error('Token is missing subject or email');
      return { subject: payload.sub, email: payload.email, emailVerified: payload.email_verified === true, name: payload.name };
    } catch {
      throw new AppException(ErrorCode.InvalidCredentials, 'Google sign-in failed', HttpStatus.UNAUTHORIZED);
    }
  }
}
