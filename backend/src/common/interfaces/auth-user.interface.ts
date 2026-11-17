import type { Request } from 'express';
import { Permission } from '../constants/permissions';
import { Role } from '../enums';

/** The authenticated principal attached to the request by JwtAuthGuard. */
export interface AuthUser {
  id: string;
  sessionId: string;
  roles: Role[];
  /** True when this session passed admin TOTP verification. */
  mfaVerified: boolean;
  email?: string | null;
  phone?: string | null;
  fullName?: string;
  /** Populated by AdminPermissionsGuard for admin routes. */
  admin?: { isSuperAdmin: boolean; permissions: Set<Permission> };
}

export interface AccessTokenPayload {
  sub: string;
  sid: string;
  mfa: boolean;
  typ: 'access';
}

export type AuthenticatedRequest = Request & { user?: AuthUser };
