import { applyDecorators, createParamDecorator, ExecutionContext, HttpStatus, SetMetadata, UseGuards } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { Permission } from '../constants/permissions';
import { Role } from '../enums';
import { AppException, ErrorCode } from '../exceptions/app.exception';
import { AdminPermissionsGuard } from '../guards/admin-permissions.guard';
import { RolesGuard } from '../guards/roles.guard';
import type { AuthenticatedRequest, AuthUser } from '../interfaces/auth-user.interface';
import { ApiErrors } from './api-envelope.decorator';

export const IS_PUBLIC_KEY = 'isPublic';
export const OPTIONAL_AUTH_KEY = 'optionalAuth';
export const ROLES_KEY = 'roles';
export const PERMISSIONS_KEY = 'permissions';

/** No authentication. */
export const Public = (): MethodDecorator & ClassDecorator => SetMetadata(IS_PUBLIC_KEY, true);

/** Authenticates if a token is sent (e.g. checkout for guests and signed-in users). */
export const OptionalAuth = (): MethodDecorator & ClassDecorator =>
  applyDecorators(SetMetadata(OPTIONAL_AUTH_KEY, true), ApiBearerAuth());

/** Authenticated user holding at least one of the roles. */
export const Roles = (...roles: Role[]): MethodDecorator & ClassDecorator =>
  applyDecorators(
    SetMetadata(ROLES_KEY, roles),
    UseGuards(RolesGuard),
    ApiBearerAuth(),
    ApiErrors(HttpStatus.UNAUTHORIZED, HttpStatus.FORBIDDEN),
  );

/**
 * Admin route: requires an active admin account, a session that passed TOTP
 * two-factor verification, and ALL listed permissions (super admins pass).
 */
export const AdminPermissions = (...permissions: Permission[]): MethodDecorator & ClassDecorator =>
  applyDecorators(
    SetMetadata(PERMISSIONS_KEY, permissions),
    UseGuards(AdminPermissionsGuard),
    ApiBearerAuth(),
    ApiErrors(HttpStatus.UNAUTHORIZED, HttpStatus.FORBIDDEN),
  );

/** Requires authentication (any role). */
export const Authenticated = (): MethodDecorator & ClassDecorator =>
  applyDecorators(ApiBearerAuth(), ApiErrors(HttpStatus.UNAUTHORIZED));

export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthUser => {
  const req = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
  if (!req.user) throw new AppException(ErrorCode.Unauthorized, 'Authentication required', HttpStatus.UNAUTHORIZED);
  return req.user;
});

/** Same as CurrentUser but returns undefined for anonymous callers on @OptionalAuth routes. */
export const MaybeCurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser | undefined => ctx.switchToHttp().getRequest<AuthenticatedRequest>().user,
);
