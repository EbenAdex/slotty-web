import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { AdminRole, AdminUser } from '../../modules/admin/schemas/admin.schemas';
import { Permission, SUPER_ADMIN_ROLE } from '../constants/permissions';
import { PERMISSIONS_KEY } from '../decorators/auth.decorators';
import { Role } from '../enums';
import { AppException, ErrorCode } from '../exceptions/app.exception';
import type { AuthenticatedRequest } from '../interfaces/auth-user.interface';

/**
 * Admin authorization. Permissions are loaded from the database on every
 * request (no caching), so revoking a role takes effect immediately.
 */
@Injectable()
export class AdminPermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @InjectModel(AdminUser.name) private readonly adminUserModel: Model<AdminUser>,
    @InjectModel(AdminRole.name) private readonly adminRoleModel: Model<AdminRole>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<Permission[]>(PERMISSIONS_KEY, [context.getHandler(), context.getClass()]) ?? [];
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = req.user;
    if (!user) throw new AppException(ErrorCode.Unauthorized, 'Authentication required', HttpStatus.UNAUTHORIZED);
    if (!user.roles.includes(Role.Admin)) throw AppException.forbidden();

    const admin = await this.adminUserModel.findOne({ userId: new Types.ObjectId(user.id), isActive: true }).lean().exec();
    if (!admin) throw AppException.forbidden();
    if (!admin.twoFactorEnabledAt) {
      throw new AppException(ErrorCode.MfaRequired, 'Set up two-factor authentication before using admin tools', HttpStatus.FORBIDDEN, {
        details: { setupRequired: true },
      });
    }
    if (!user.mfaVerified) {
      throw new AppException(ErrorCode.MfaRequired, 'Two-factor verification required', HttpStatus.FORBIDDEN, {
        details: { setupRequired: false },
      });
    }

    const isSuperAdmin = admin.roleKeys.includes(SUPER_ADMIN_ROLE);
    let permissions: Set<Permission>;
    if (isSuperAdmin) {
      permissions = new Set(Object.values(Permission));
    } else {
      const roles = await this.adminRoleModel.find({ key: { $in: admin.roleKeys } }, { permissions: 1 }).lean().exec();
      permissions = new Set(roles.flatMap((r) => r.permissions));
    }
    const missing = required.filter((p) => !permissions.has(p));
    if (missing.length > 0) throw AppException.forbidden('Your admin role does not allow this action');

    user.admin = { isSuperAdmin, permissions };
    return true;
  }
}
