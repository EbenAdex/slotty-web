import { HttpStatus, Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model, mongo, Types } from 'mongoose';
import { Permission, SUPER_ADMIN_ROLE, SYSTEM_ADMIN_ROLES } from '../../common/constants/permissions';
import { buildPaginationMeta } from '../../common/dto/pagination.dto';
import { PaginationMeta } from '../../common/dto/api-response';
import {
  ApprovalStatus,
  ApprovalType,
  CapacityRequestStatus,
  DataRequestStatus,
  EventStatus,
  HostVerificationStatus,
  OrderStatus,
  RefundStatus,
  ReportStatus,
  Role,
  TicketStatus,
  UserSource,
  UserStatus,
} from '../../common/enums';
import { AppException, ErrorCode } from '../../common/exceptions/app.exception';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { escapeRegex, toCsv } from '../../common/utils/misc.util';
import { normalizeEmail } from '../../common/utils/identity.util';
import { TransactionRunner } from '../../database/transaction-runner.service';
import { ApprovalsService } from '../approvals/approvals.service';
import { AuditAction } from '../audit-logs/audit-actions';
import { AuditLogService } from '../audit-logs/audit-log.service';
import { ActorType } from '../audit-logs/schemas/audit-log.schema';
import { AnalyticsService } from '../analytics/analytics.module';
import { TokenService } from '../auth/token.service';
import { CapacityRequest } from '../capacity-requests/schemas/capacity-request.schema';
import { DataRequest } from '../consents/schemas/consent.schemas';
import { Event } from '../events/schemas/event.schema';
import { HostProfile } from '../hosts/schemas/host-profile.schema';
import { Order } from '../orders/schemas/order.schema';
import { Refund } from '../refunds/schemas/refund.schema';
import { ReportedEvent } from '../reports/schemas/reported-event.schema';
import { Ticket } from '../tickets/schemas/ticket.schema';
import { User, UserDocument } from '../users/schemas/user.schema';
import { COUNTED_USER_FILTER, UsersService } from '../users/users.service';
import {
  AdminDashboardDto,
  AdminUserDetailDto,
  AdminUserListItemDto,
  AdminUserQueryDto,
  ApprovalDto,
  CreateRoleDto,
  GrantAdminDto,
  UpdateRoleDto,
} from './dto/admin.dto';
import { AdminRole, AdminRoleDocument, AdminUser, AdminUserDocument } from './schemas/admin.schemas';

/** Admin roles and admin accounts (spec 8.6). */
@Injectable()
export class AdminAccessService implements OnApplicationBootstrap {
  private readonly logger = new Logger(AdminAccessService.name);

  constructor(
    @InjectModel(AdminRole.name) private readonly roleModel: Model<AdminRole>,
    @InjectModel(AdminUser.name) private readonly adminModel: Model<AdminUser>,
    @InjectModel(User.name) private readonly userModel: Model<User>,
    private readonly users: UsersService,
    private readonly tokens: TokenService,
    private readonly audit: AuditLogService,
  ) {}

  /** Keeps built-in roles in sync with the code on every start. */
  async onApplicationBootstrap(): Promise<void> {
    for (const [key, def] of Object.entries(SYSTEM_ADMIN_ROLES)) {
      await this.roleModel.updateOne(
        { key },
        { $set: { name: key.replace(/_/g, ' '), description: def.description, permissions: def.permissions, isSystem: true } },
        { upsert: true },
      );
    }
  }

  listRoles(): Promise<AdminRoleDocument[]> {
    return this.roleModel.find().sort({ isSystem: -1, key: 1 }).exec();
  }

  async createRole(dto: CreateRoleDto, actorId: string): Promise<AdminRoleDocument> {
    try {
      const role = await this.roleModel.create({ key: dto.key, name: dto.name, description: dto.description, permissions: dto.permissions, isSystem: false });
      await this.audit.record({ actorId, actorType: ActorType.Admin, action: AuditAction.AdminRoleCreated, targetType: 'AdminRole', targetId: role.key, after: { permissions: role.permissions } });
      return role;
    } catch (error) {
      if (error instanceof mongo.MongoServerError && error.code === 11000) throw AppException.conflict(ErrorCode.Conflict, 'Role key already exists');
      throw error;
    }
  }

  async updateRole(key: string, dto: UpdateRoleDto, actorId: string): Promise<AdminRoleDocument> {
    const role = await this.roleModel.findOne({ key }).exec();
    if (!role) throw AppException.notFound('Role');
    if (role.isSystem) throw AppException.forbidden('Built-in roles cannot be edited; create a custom role instead');
    const before = { permissions: role.permissions, name: role.name };
    if (dto.name) role.name = dto.name;
    if (dto.description !== undefined) role.description = dto.description;
    if (dto.permissions) role.permissions = dto.permissions;
    await role.save();
    await this.audit.record({ actorId, actorType: ActorType.Admin, action: AuditAction.AdminRoleUpdated, targetType: 'AdminRole', targetId: key, before, after: { permissions: role.permissions, name: role.name } });
    return role;
  }

  async deleteRole(key: string, actorId: string): Promise<void> {
    const role = await this.roleModel.findOne({ key }).exec();
    if (!role) throw AppException.notFound('Role');
    if (role.isSystem) throw AppException.forbidden('Built-in roles cannot be deleted');
    if (await this.adminModel.exists({ roleKeys: key, isActive: true })) throw AppException.conflict(ErrorCode.Conflict, 'Role is still assigned to admins');
    await this.roleModel.deleteOne({ _id: role._id });
    await this.audit.record({ actorId, actorType: ActorType.Admin, action: AuditAction.AdminRoleDeleted, targetType: 'AdminRole', targetId: key });
  }

  listAdmins(): Promise<AdminUserDocument[]> {
    return this.adminModel.find().sort({ createdAt: 1 }).exec();
  }

  /**
   * Grants admin access. The account must already exist (the person signs up
   * normally first), and must enable TOTP before any admin route works.
   * Granting SUPER_ADMIN requires being a super admin.
   */
  async grant(dto: GrantAdminDto, actor: AuthUser): Promise<AdminUserDocument> {
    await this.assertRolesExist(dto.roleKeys);
    if (dto.roleKeys.includes(SUPER_ADMIN_ROLE) && !actor.admin?.isSuperAdmin) throw AppException.forbidden('Only a super admin can grant super admin');
    const user = await this.userModel.findOne({ email: normalizeEmail(dto.email), status: UserStatus.Active }).exec();
    if (!user) throw AppException.notFound('Active user with this email');
    const admin = await this.adminModel
      .findOneAndUpdate(
        { userId: user._id },
        { $set: { roleKeys: dto.roleKeys, isActive: true }, $setOnInsert: { createdBy: new Types.ObjectId(actor.id) } },
        { upsert: true, new: true },
      )
      .exec();
    await this.users.addRole(user._id, Role.Admin);
    await this.audit.record({ actorId: actor.id, actorType: ActorType.Admin, action: AuditAction.AdminUserGranted, targetType: 'AdminUser', targetId: admin.id, after: { userId: user.id, roleKeys: dto.roleKeys } });
    return admin;
  }

  async updateAdmin(adminId: string, patch: { roleKeys?: string[]; isActive?: boolean }, actor: AuthUser): Promise<AdminUserDocument> {
    const admin = await this.adminModel.findById(adminId).exec();
    if (!admin) throw AppException.notFound('Admin');
    if (String(admin.userId) === actor.id) throw AppException.forbidden('You cannot change your own admin access');
    const touchesSuper = admin.roleKeys.includes(SUPER_ADMIN_ROLE) || (patch.roleKeys ?? []).includes(SUPER_ADMIN_ROLE);
    if (touchesSuper && !actor.admin?.isSuperAdmin) throw AppException.forbidden('Only a super admin can change super admin access');
    if (patch.roleKeys) await this.assertRolesExist(patch.roleKeys);
    if (admin.roleKeys.includes(SUPER_ADMIN_ROLE) && (patch.isActive === false || (patch.roleKeys && !patch.roleKeys.includes(SUPER_ADMIN_ROLE)))) {
      const others = await this.adminModel.countDocuments({ _id: { $ne: admin._id }, roleKeys: SUPER_ADMIN_ROLE, isActive: true });
      if (others === 0) throw AppException.conflict(ErrorCode.Conflict, 'There must always be at least one active super admin');
    }
    const before = { roleKeys: admin.roleKeys, isActive: admin.isActive };
    if (patch.roleKeys) admin.roleKeys = patch.roleKeys;
    if (patch.isActive !== undefined) admin.isActive = patch.isActive;
    await admin.save();
    if (patch.isActive === false) {
      await this.users.removeRole(admin.userId, Role.Admin);
      await this.tokens.revokeAllForUser(admin.userId, 'admin_access_revoked');
    } else if (patch.isActive === true) {
      await this.users.addRole(admin.userId, Role.Admin);
    }
    await this.audit.record({ actorId: actor.id, actorType: ActorType.Admin, action: AuditAction.AdminUserUpdated, targetType: 'AdminUser', targetId: admin.id, before, after: { roleKeys: admin.roleKeys, isActive: admin.isActive } });
    return admin;
  }

  /** Lets an admin who lost their authenticator re-enrol (super admin only, audited). */
  async resetTwoFactor(adminId: string, actor: AuthUser): Promise<void> {
    const admin = await this.adminModel.findByIdAndUpdate(adminId, { $set: { totpSecretEncrypted: null, twoFactorEnabledAt: null, lastTotpStep: null } }).exec();
    if (!admin) throw AppException.notFound('Admin');
    await this.tokens.revokeAllForUser(admin.userId, 'admin_2fa_reset');
    await this.audit.record({ actorId: actor.id, actorType: ActorType.Admin, action: AuditAction.AdminUserUpdated, targetType: 'AdminUser', targetId: adminId, metadata: { twoFactorReset: true } });
  }

  private async assertRolesExist(keys: string[]): Promise<void> {
    const found = await this.roleModel.countDocuments({ key: { $in: keys } });
    if (found !== new Set(keys).size) throw AppException.badRequest(ErrorCode.ValidationFailed, 'Unknown role key');
  }
}

/** Dashboard metrics (spec 8.1 and 9). */
@Injectable()
export class AdminDashboardService {
  constructor(
    @InjectModel(Event.name) private readonly eventModel: Model<Event>,
    @InjectModel(Order.name) private readonly orderModel: Model<Order>,
    @InjectModel(Ticket.name) private readonly ticketModel: Model<Ticket>,
    @InjectModel(CapacityRequest.name) private readonly capacityModel: Model<CapacityRequest>,
    @InjectModel(HostProfile.name) private readonly profileModel: Model<HostProfile>,
    @InjectModel(ReportedEvent.name) private readonly reportModel: Model<ReportedEvent>,
    @InjectModel(Refund.name) private readonly refundModel: Model<Refund>,
    @InjectModel(DataRequest.name) private readonly dataRequestModel: Model<DataRequest>,
    private readonly users: UsersService,
    private readonly approvals: ApprovalsService,
    private readonly analytics: AnalyticsService,
  ) {}

  async dashboard(days = 30): Promise<AdminDashboardDto> {
    const now = new Date();
    const paid = [OrderStatus.Paid, OrderStatus.PartiallyRefunded, OrderStatus.Refunded];
    const [counter, growth, visitors, totalEvents, liveEvents, ticketsSold, sales, capacity, verifications, reports, refunds, approvals, dataRequests] = await Promise.all([
      this.users.counterStats(now),
      this.users.growthSeries(days, now),
      this.analytics.series(days),
      this.eventModel.countDocuments({ status: { $ne: EventStatus.Draft } }),
      this.eventModel.countDocuments({ status: { $in: [EventStatus.Published, EventStatus.SoldOut] }, endAt: { $gte: now } }),
      this.ticketModel.countDocuments({ status: { $in: [TicketStatus.Valid, TicketStatus.Used] } }),
      this.orderModel
        .aggregate<{ gross: number; fees: number; refunded: number }>([
          { $match: { status: { $in: paid } } },
          { $group: { _id: null, gross: { $sum: '$totalMinor' }, fees: { $sum: '$feeMinor' }, refunded: { $sum: '$refundedMinor' } } },
        ])
        .exec(),
      this.capacityModel.countDocuments({ status: CapacityRequestStatus.Pending }),
      this.profileModel.countDocuments({ verificationStatus: HostVerificationStatus.Pending }),
      this.reportModel.countDocuments({ status: { $in: [ReportStatus.Open, ReportStatus.Reviewing] } }),
      this.refundModel.countDocuments({ status: { $in: [RefundStatus.Requested, RefundStatus.AwaitingSecondApproval] } }),
      this.approvals.countPending(),
      this.dataRequestModel.countDocuments({ status: { $in: [DataRequestStatus.Pending, DataRequestStatus.InProgress] } }),
    ]);
    const uniqueVisitors = visitors.reduce((n, d) => n + d.uniqueVisitors, 0);
    const newUsersInPeriod = growth.reduce((n, d) => n + d.newUsers, 0);
    return {
      users: counter,
      growth,
      visitors,
      visitorConversionRate: uniqueVisitors > 0 ? Number((newUsersInPeriod / uniqueVisitors).toFixed(4)) : null,
      totalEvents,
      liveEvents,
      ticketsSold,
      grossSalesMinor: sales[0]?.gross ?? 0,
      slottyFeeRevenueMinor: sales[0]?.fees ?? 0,
      refundedMinor: sales[0]?.refunded ?? 0,
      pending: { capacityRequests: capacity, hostVerifications: verifications, reportedEvents: reports, refundRequests: refunds, approvals, dataRequests },
    };
  }
}

/** User management (spec 8.2). Every profile view and export is audit-logged. */
@Injectable()
export class AdminUsersService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<User>,
    @InjectModel(Order.name) private readonly orderModel: Model<Order>,
    @InjectModel(Event.name) private readonly eventModel: Model<Event>,
    @InjectModel(Ticket.name) private readonly ticketModel: Model<Ticket>,
    private readonly tokens: TokenService,
    private readonly audit: AuditLogService,
  ) {}

  async search(query: AdminUserQueryDto): Promise<{ items: AdminUserListItemDto[]; meta: PaginationMeta }> {
    const filter: FilterQuery<User> = { ...COUNTED_USER_FILTER };
    if (query.status) filter.status = query.status;
    if (query.role) filter.roles = query.role;
    if (query.source) filter.firstSeenSource = query.source;
    if (query.q) {
      const term = escapeRegex(query.q.trim());
      filter.$or = [{ email: { $regex: term, $options: 'i' } }, { phone: { $regex: term } }, { fullName: { $regex: term, $options: 'i' } }];
    }
    const [users, total] = await Promise.all([
      this.userModel.find(filter).sort({ createdAt: query.order === 'asc' ? 1 : -1 }).skip(query.skip).limit(query.limit).exec(),
      this.userModel.countDocuments(filter),
    ]);
    return { items: await this.withCounts(users), meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  async detail(userId: string, admin: AuthUser): Promise<AdminUserDetailDto> {
    const user = await this.userModel.findById(userId).exec();
    if (!user) throw AppException.notFound('User');
    // Spec 8.2: every view of a profile is logged.
    await this.audit.record({ actorId: admin.id, actorType: ActorType.Admin, action: AuditAction.AdminViewedUser, targetType: 'User', targetId: userId });
    const [item] = await this.withCounts([user]);
    const [orders, hosted] = await Promise.all([
      this.orderModel.find({ userId: user._id }).sort({ createdAt: -1 }).limit(50).lean().exec(),
      this.eventModel.find({ hostId: user._id }, { title: 1, status: 1, startAt: 1 }).sort({ startAt: -1 }).limit(50).lean().exec(),
    ]);
    return {
      ...item,
      lastLoginAt: user.lastLoginAt,
      suspendedAt: user.suspendedAt,
      suspensionReason: user.suspensionReason,
      recentOrders: orders.map((o) => ({ reference: o.reference, status: o.status, totalMinor: o.totalMinor, ticketCount: o.ticketCount, createdAt: o.createdAt })),
      hostedEvents: hosted.map((e) => ({ id: String(e._id), title: e.title, status: e.status, startAt: e.startAt })),
    };
  }

  async suspend(userId: string, admin: AuthUser, reason: string): Promise<void> {
    if (userId === admin.id) throw AppException.forbidden('You cannot suspend yourself');
    const user = await this.userModel.findOneAndUpdate({ _id: userId, status: UserStatus.Active }, { $set: { status: UserStatus.Suspended, suspendedAt: new Date(), suspensionReason: reason } }).exec();
    if (!user) throw AppException.conflict(ErrorCode.Conflict, 'User is not active');
    await this.tokens.revokeAllForUser(user._id, 'suspended');
    await this.audit.record({ actorId: admin.id, actorType: ActorType.Admin, action: AuditAction.UserSuspended, targetType: 'User', targetId: userId, before: { status: UserStatus.Active }, after: { status: UserStatus.Suspended, reason } });
  }

  async reactivate(userId: string, admin: AuthUser): Promise<void> {
    const user = await this.userModel.findOneAndUpdate({ _id: userId, status: UserStatus.Suspended }, { $set: { status: UserStatus.Active, suspendedAt: null, suspensionReason: null } }).exec();
    if (!user) throw AppException.conflict(ErrorCode.Conflict, 'User is not suspended');
    await this.audit.record({ actorId: admin.id, actorType: ActorType.Admin, action: AuditAction.UserReactivated, targetType: 'User', targetId: userId, before: { status: UserStatus.Suspended }, after: { status: UserStatus.Active } });
  }

  /** Correction request handling: admins may fix a name (identifiers change only via OTP verification). */
  async correctName(userId: string, admin: AuthUser, fullName: string): Promise<void> {
    const user = await this.userModel.findById(userId).exec();
    if (!user) throw AppException.notFound('User');
    const before = { fullName: user.fullName };
    user.fullName = fullName;
    await user.save();
    await this.audit.record({ actorId: admin.id, actorType: ActorType.Admin, action: AuditAction.UserDataCorrected, targetType: 'User', targetId: userId, before, after: { fullName } });
  }

  /** Bulk export of personal data. Super admin permission + audit (spec 8.2). */
  async exportCsv(admin: AuthUser): Promise<string> {
    const users = await this.userModel.find(COUNTED_USER_FILTER).sort({ createdAt: 1 }).limit(200_000).exec();
    await this.audit.record({ actorId: admin.id, actorType: ActorType.Admin, action: AuditAction.AdminExportedUsers, targetType: 'User', metadata: { count: users.length } });
    const rows = await this.withCounts(users);
    return toCsv(
      ['User ID', 'Name', 'Email', 'Phone', 'Status', 'Roles', 'Joined via', 'Signed up', 'Tickets bought', 'Events hosted'],
      rows.map((u) => [u.id, u.fullName, u.email, u.phone, u.status, u.roles.join(' '), u.joinedVia, u.createdAt, u.ticketsBought, u.eventsHosted]),
    );
  }

  private async withCounts(users: UserDocument[]): Promise<AdminUserListItemDto[]> {
    const ids = users.map((u) => u._id);
    const [tickets, events] = await Promise.all([
      this.ticketModel.aggregate<{ _id: Types.ObjectId; n: number }>([{ $match: { ownerUserId: { $in: ids } } }, { $group: { _id: '$ownerUserId', n: { $sum: 1 } } }]).exec(),
      this.eventModel.aggregate<{ _id: Types.ObjectId; n: number }>([{ $match: { hostId: { $in: ids } } }, { $group: { _id: '$hostId', n: { $sum: 1 } } }]).exec(),
    ]);
    const ticketCount = new Map(tickets.map((t) => [String(t._id), t.n]));
    const eventCount = new Map(events.map((e) => [String(e._id), e.n]));
    return users.map((u) => ({
      id: u.id,
      fullName: u.fullName,
      email: u.email ?? null,
      phone: u.phone ?? null,
      status: u.status,
      roles: u.roles,
      joinedVia: u.firstSeenSource as UserSource,
      createdAt: u.createdAt,
      ticketsBought: ticketCount.get(u.id as string) ?? 0,
      eventsHosted: eventCount.get(u.id as string) ?? 0,
    }));
  }
}

/** Second-approval queue: dispatches to the domain handler for each approval type. */
@Injectable()
export class AdminApprovalsService {
  private readonly requiredPermission: Record<ApprovalType, Permission> = {
    [ApprovalType.LargeRefund]: Permission.RefundsSecondApprove,
    [ApprovalType.BankDetailsChange]: Permission.BankDetailsApprove,
  };

  constructor(
    private readonly approvals: ApprovalsService,
    private readonly tx: TransactionRunner,
  ) {}

  async list(status: ApprovalStatus, page: number, limit: number): Promise<{ items: ApprovalDto[]; meta: PaginationMeta }> {
    const { items, total } = await this.approvals.list({ status }, (page - 1) * limit, limit);
    return {
      items: items.map((a) => ({
        id: a.id,
        type: a.type,
        targetType: a.targetType,
        targetId: String(a.targetId),
        summary: a.summary,
        requestedBy: String(a.requestedBy),
        status: a.status,
        decidedBy: a.decidedBy ? String(a.decidedBy) : null,
        decidedAt: a.decidedAt,
        note: a.note,
        createdAt: a.createdAt,
      })),
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async decide(approvalId: string, admin: AuthUser, approve: boolean, note?: string): Promise<void> {
    let type: ApprovalType | null = null;
    const decided = await this.tx.run(async (session) => {
      const approval = await this.approvals.claimDecision(approvalId, admin.id, approve, note, session);
      type = approval.type;
      if (!admin.admin?.permissions.has(this.requiredPermission[approval.type])) {
        throw new AppException(ErrorCode.Forbidden, 'Your admin role cannot decide this approval', HttpStatus.FORBIDDEN);
      }
      const handler = this.approvals.handlerFor(approval.type);
      const ctx = { approval, approverId: admin.id, note };
      if (approve) await handler.onApproved(ctx, session);
      else await handler.onRejected(ctx, session);
      return approval;
    });
    if (type) await this.approvals.handlerFor(type).afterDecision?.({ approval: decided, approverId: admin.id, note }, approve);
  }
}
