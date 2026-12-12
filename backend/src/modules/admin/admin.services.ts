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
import { addDays, escapeRegex, startOfDayInLagos, toCsv } from '../../common/utils/misc.util';
import { normalizeEmail } from '../../common/utils/identity.util';
import { TransactionRunner } from '../../database/transaction-runner.service';
import { ApprovalsService } from '../approvals/approvals.service';
import { AuditAction } from '../audit-logs/audit-actions';
import { AuditLogService } from '../audit-logs/audit-log.service';
import { ActorType, AuditLog, AuditLogDocument } from '../audit-logs/schemas/audit-log.schema';
import { AnalyticsService } from '../analytics/analytics.module';
import { TokenService } from '../auth/token.service';
import { RefreshSession } from '../auth/schemas/refresh-session.schema';
import { ADMIN_MFA_MAX_AGE_MS } from '../../common/guards/jwt-auth.guard';
import { CapacityRequest } from '../capacity-requests/schemas/capacity-request.schema';
import { DataRequest } from '../consents/schemas/consent.schemas';
import { Event } from '../events/schemas/event.schema';
import { BreachesService } from '../compliance/breaches.module';
import { DisputesService } from '../disputes/disputes.module';
import { SupportService } from '../support/support.module';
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
  AdminSessionDto,
  ApprovalDto,
  AuditEntryDto,
  AuditQueryDto,
  CreateRoleDto,
  GrantAdminDto,
  JOIN_SOURCE_GROUPS,
  joinSourceOf,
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

const SALES_CACHE_MS = 60_000;

interface SalesFigures {
  totalEvents: number;
  liveEvents: number;
  soldOutEvents: number;
  ticketsSold: number;
  grossSalesMinor: number;
  slottyFeeRevenueMinor: number;
  refundedMinor: number;
  issuedRefundsMinor: number;
  salesByDay: Map<string, { gross: number; fees: number; orders: number }>;
  computedAt: Date;
}

/**
 * Dashboard metrics (spec 8.1 and 9). The registered-user counter, growth
 * and pending queues are live (indexed counts). Sales, ticket and event
 * totals are full aggregations over growing collections, so they are cached
 * per period for 60 seconds and shared by concurrent requests.
 */
@Injectable()
export class AdminDashboardService {
  private readonly salesCache = new Map<number, { value: Promise<SalesFigures>; expiresAt: number }>();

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
    private readonly disputes: DisputesService,
    private readonly breaches: BreachesService,
    private readonly support: SupportService,
  ) {}

  async dashboard(days = 30): Promise<AdminDashboardDto> {
    const now = new Date();
    const [counter, growth, visitors, figures, capacity, verifications, reports, refunds, approvals, dataRequests, disputes, breaches, support] = await Promise.all([
      this.users.counterStats(now),
      this.users.growthSeries(days, now),
      this.analytics.series(days),
      this.salesFigures(days),
      this.capacityModel.countDocuments({ status: CapacityRequestStatus.Pending }),
      this.profileModel.countDocuments({ verificationStatus: HostVerificationStatus.Pending }),
      this.reportModel.countDocuments({ status: { $in: [ReportStatus.Open, ReportStatus.Reviewing] } }),
      this.refundModel.countDocuments({ status: { $in: [RefundStatus.Requested, RefundStatus.AwaitingSecondApproval] } }),
      this.approvals.countPending(),
      this.dataRequestModel.countDocuments({ status: { $in: [DataRequestStatus.Pending, DataRequestStatus.InProgress] } }),
      this.disputes.countAwaitingEvidence(),
      this.breaches.countAwaitingNdpc(),
      this.support.countNew(),
    ]);
    const uniqueVisitors = visitors.reduce((n, d) => n + d.uniqueVisitors, 0);
    const newUsersInPeriod = growth.reduce((n, d) => n + d.newUsers, 0);
    return {
      users: counter,
      growth,
      visitors,
      visitorConversionRate: uniqueVisitors > 0 ? Number((newUsersInPeriod / uniqueVisitors).toFixed(4)) : null,
      totalEvents: figures.totalEvents,
      liveEvents: figures.liveEvents,
      ticketsSold: figures.ticketsSold,
      grossSalesMinor: figures.grossSalesMinor,
      slottyFeeRevenueMinor: figures.slottyFeeRevenueMinor,
      refundedMinor: figures.refundedMinor,
      issuedRefundsMinor: figures.issuedRefundsMinor,
      soldOutEvents: figures.soldOutEvents,
      anonymousVisitorsTotal: uniqueVisitors,
      dailySeries: growth.map((g) => {
        const day = figures.salesByDay.get(g.date);
        return { date: g.date, grossSalesMinor: day?.gross ?? 0, feeRevenueMinor: day?.fees ?? 0, ordersPaid: day?.orders ?? 0, newSignups: g.newUsers };
      }),
      generatedAt: figures.computedAt,
      pending: {
        capacityRequests: capacity,
        hostVerifications: verifications,
        reportedEvents: reports,
        refundRequests: refunds,
        approvals,
        dataRequests,
        disputesAwaitingEvidence: disputes,
        breachesAwaitingNdpc: breaches,
        newComplaints: support.complaints,
        newContactMessages: support.contactMessages,
      },
    };
  }

  private salesFigures(days: number): Promise<SalesFigures> {
    const hit = this.salesCache.get(days);
    if (hit && hit.expiresAt > Date.now()) return hit.value;
    // Cache the promise so concurrent loads share one computation; forget it on failure.
    const value = this.computeSales(days).catch((error: unknown) => {
      this.salesCache.delete(days);
      throw error;
    });
    this.salesCache.set(days, { value, expiresAt: Date.now() + SALES_CACHE_MS });
    return value;
  }

  private async computeSales(days: number): Promise<SalesFigures> {
    const now = new Date();
    const paid = [OrderStatus.Paid, OrderStatus.PartiallyRefunded, OrderStatus.Refunded];
    const from = addDays(startOfDayInLagos(now), -(days - 1));
    const [totalEvents, liveEvents, soldOutEvents, ticketsSold, sales, processed, byDay] = await Promise.all([
      this.eventModel.countDocuments({ status: { $ne: EventStatus.Draft } }),
      this.eventModel.countDocuments({ status: { $in: [EventStatus.Published, EventStatus.SoldOut] }, endAt: { $gte: now } }),
      this.eventModel.countDocuments({ status: EventStatus.SoldOut, endAt: { $gte: now } }),
      this.ticketModel.countDocuments({ status: { $in: [TicketStatus.Valid, TicketStatus.Used] } }),
      this.orderModel
        .aggregate<{ gross: number; fees: number; refunded: number }>([
          { $match: { status: { $in: paid } } },
          { $group: { _id: null, gross: { $sum: '$totalMinor' }, fees: { $sum: '$feeMinor' }, refunded: { $sum: '$refundedMinor' } } },
        ])
        .exec(),
      this.refundModel.aggregate<{ total: number }>([{ $match: { status: RefundStatus.Processed } }, { $group: { _id: null, total: { $sum: '$amountMinor' } } }]).exec(),
      this.orderModel
        .aggregate<{ _id: string; gross: number; fees: number; orders: number }>([
          { $match: { paidAt: { $gte: from }, status: { $in: paid }, totalMinor: { $gt: 0 } } },
          {
            $group: {
              _id: { $dateToString: { format: '%Y-%m-%d', date: '$paidAt', timezone: 'Africa/Lagos' } },
              gross: { $sum: '$totalMinor' },
              fees: { $sum: '$feeMinor' },
              orders: { $sum: 1 },
            },
          },
        ])
        .exec(),
    ]);
    return {
      totalEvents,
      liveEvents,
      soldOutEvents,
      ticketsSold,
      grossSalesMinor: sales[0]?.gross ?? 0,
      slottyFeeRevenueMinor: sales[0]?.fees ?? 0,
      refundedMinor: sales[0]?.refunded ?? 0,
      issuedRefundsMinor: processed[0]?.total ?? 0,
      salesByDay: new Map(byDay.map((r) => [r._id, { gross: r.gross, fees: r.fees, orders: r.orders }])),
      computedAt: now,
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
    else if (query.joinSource) filter.firstSeenSource = { $in: JOIN_SOURCE_GROUPS[query.joinSource] };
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
    const [tickets, events, orders] = await Promise.all([
      this.ticketModel.aggregate<{ _id: Types.ObjectId; n: number }>([{ $match: { ownerUserId: { $in: ids } } }, { $group: { _id: '$ownerUserId', n: { $sum: 1 } } }]).exec(),
      this.eventModel.aggregate<{ _id: Types.ObjectId; n: number }>([{ $match: { hostId: { $in: ids } } }, { $group: { _id: '$hostId', n: { $sum: 1 } } }]).exec(),
      this.orderModel
        .aggregate<{ _id: Types.ObjectId; n: number; spent: number }>([
          { $match: { userId: { $in: ids }, status: { $in: [OrderStatus.Paid, OrderStatus.PartiallyRefunded, OrderStatus.Refunded] } } },
          { $group: { _id: '$userId', n: { $sum: 1 }, spent: { $sum: { $subtract: ['$totalMinor', '$refundedMinor'] } } } },
        ])
        .exec(),
    ]);
    const ticketCount = new Map(tickets.map((t) => [String(t._id), t.n]));
    const eventCount = new Map(events.map((e) => [String(e._id), e.n]));
    const orderStats = new Map(orders.map((o) => [String(o._id), o]));
    return users.map((u) => ({
      id: u.id,
      fullName: u.fullName,
      email: u.email ?? null,
      phone: u.phone ?? null,
      status: u.status,
      roles: u.roles,
      joinedVia: u.firstSeenSource as UserSource,
      joinSource: joinSourceOf(u.firstSeenSource as UserSource),
      createdAt: u.createdAt,
      ticketsBought: ticketCount.get(u.id as string) ?? 0,
      eventsHosted: eventCount.get(u.id as string) ?? 0,
      ordersCount: orderStats.get(u.id as string)?.n ?? 0,
      totalSpentMinor: orderStats.get(u.id as string)?.spent ?? 0,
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

/**
 * Signed-in admin sessions. Revoking takes effect on the next request: the
 * access guard checks the session on every call, so the revoked session's
 * access token stops working immediately.
 */
@Injectable()
export class AdminSessionsService {
  constructor(
    @InjectModel(RefreshSession.name) private readonly sessionModel: Model<RefreshSession>,
    @InjectModel(AdminUser.name) private readonly adminModel: Model<AdminUser>,
    @InjectModel(User.name) private readonly userModel: Model<User>,
    private readonly tokens: TokenService,
    private readonly audit: AuditLogService,
  ) {}

  async list(admin: AuthUser, page: number, limit: number): Promise<{ items: AdminSessionDto[]; meta: PaginationMeta }> {
    const admins = await this.adminModel.find({ isActive: true }, { userId: 1, roleKeys: 1 }).lean().exec();
    const roles = new Map(admins.map((a) => [String(a.userId), a.roleKeys]));
    const filter = { userId: { $in: admins.map((a) => a.userId) }, revokedAt: null, expiresAt: { $gt: new Date() } };
    const [sessions, total] = await Promise.all([
      this.sessionModel.find(filter).sort({ lastUsedAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean().exec(),
      this.sessionModel.countDocuments(filter),
    ]);
    const users = await this.userModel.find({ _id: { $in: sessions.map((s) => s.userId) } }, { fullName: 1, email: 1 }).lean().exec();
    const byId = new Map(users.map((u) => [String(u._id), u]));
    const now = Date.now();
    return {
      items: sessions.map((s) => ({
        id: String(s._id),
        userId: String(s.userId),
        name: byId.get(String(s.userId))?.fullName ?? null,
        email: byId.get(String(s.userId))?.email ?? null,
        roleKeys: roles.get(String(s.userId)) ?? [],
        ip: s.ip ?? null,
        userAgent: s.userAgent ?? null,
        createdAt: (s as unknown as { createdAt: Date }).createdAt,
        lastUsedAt: s.lastUsedAt ?? null,
        mfaVerified: !!s.mfaVerifiedAt && now - new Date(s.mfaVerifiedAt).getTime() < ADMIN_MFA_MAX_AGE_MS,
        mfaVerifiedAt: s.mfaVerifiedAt ?? null,
        expiresAt: s.expiresAt,
        current: String(s._id) === admin.sessionId,
      })),
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async revoke(sessionId: string, admin: AuthUser): Promise<void> {
    const session = await this.sessionModel.findOne({ _id: sessionId, revokedAt: null }, { userId: 1 }).lean().exec();
    if (!session || !(await this.adminModel.exists({ userId: session.userId }))) throw AppException.notFound('Admin session');
    await this.tokens.revokeSession(sessionId, 'revoked_by_admin');
    await this.audit.record({
      actorId: admin.id,
      actorType: ActorType.Admin,
      action: AuditAction.AdminSessionRevoked,
      targetType: 'User',
      targetId: String(session.userId),
      metadata: { sessionId, self: String(session.userId) === admin.id },
    });
  }
}

/**
 * Audit log reader. Entries are append-only and never rewritten; names and
 * labels are looked up at read time, so erased (NDPA) accounts show no name.
 */
@Injectable()
export class AdminAuditService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<User>,
    @InjectModel(AdminUser.name) private readonly adminModel: Model<AdminUser>,
    @InjectModel(Event.name) private readonly eventModel: Model<Event>,
    @InjectModel(Order.name) private readonly orderModel: Model<Order>,
    @InjectModel(HostProfile.name) private readonly profileModel: Model<HostProfile>,
    private readonly audit: AuditLogService,
  ) {}

  async list(query: AuditQueryDto): Promise<{ items: AuditEntryDto[]; meta: PaginationMeta }> {
    const filter: FilterQuery<AuditLog> = {};
    if (query.action) filter.action = query.action;
    if (query.targetType) filter.targetType = query.targetType;
    if (query.targetId) filter.targetId = query.targetId;
    if (query.actorId) filter.actorId = new Types.ObjectId(query.actorId);
    if (query.actor) {
      const actor = await this.userModel.findOne({ email: normalizeEmail(query.actor) }, { _id: 1 }).lean().exec();
      // Unknown email: return nothing rather than ignoring the filter.
      filter.actorId = actor?._id ?? new Types.ObjectId('000000000000000000000000');
    }
    if (query.from || query.to) filter.createdAt = { ...(query.from ? { $gte: query.from } : {}), ...(query.to ? { $lt: query.to } : {}) };
    const { items, total } = await this.audit.list(filter, query.skip, query.limit);
    return { items: await this.present(items), meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  private async present(entries: AuditLogDocument[]): Promise<AuditEntryDto[]> {
    const actorIds = [...new Set(entries.filter((e) => e.actorId).map((e) => String(e.actorId)))].map((id) => new Types.ObjectId(id));
    const idsOf = (type: string) => [...new Set(entries.filter((e) => e.targetType === type && e.targetId && Types.ObjectId.isValid(e.targetId)).map((e) => e.targetId!))];
    const userTargets = idsOf('User');
    const [users, admins, events, orders, hosts] = await Promise.all([
      this.userModel.find({ _id: { $in: [...actorIds, ...userTargets.map((id) => new Types.ObjectId(id))] } }, { fullName: 1, email: 1 }).lean().exec(),
      this.adminModel.find({ userId: { $in: actorIds } }, { userId: 1, roleKeys: 1 }).lean().exec(),
      this.eventModel.find({ _id: { $in: idsOf('Event') } }, { title: 1 }).lean().exec(),
      this.orderModel.find({ _id: { $in: idsOf('Order') } }, { reference: 1 }).lean().exec(),
      this.profileModel.find({ _id: { $in: idsOf('HostProfile') } }, { displayName: 1 }).lean().exec(),
    ]);
    const userById = new Map(users.map((u) => [String(u._id), u]));
    const rolesByUser = new Map(admins.map((a) => [String(a.userId), a.roleKeys.join(',')]));
    const labels = new Map<string, string>([
      ...events.map((e) => [`Event:${String(e._id)}`, e.title] as [string, string]),
      ...orders.map((o) => [`Order:${String(o._id)}`, o.reference] as [string, string]),
      ...hosts.map((h) => [`HostProfile:${String(h._id)}`, h.displayName] as [string, string]),
      ...userTargets.map((id) => [`User:${id}`, userById.get(id)?.fullName ?? userById.get(id)?.email ?? ''] as [string, string]),
    ]);
    return entries.map((e) => {
      const actor = e.actorId ? userById.get(String(e.actorId)) : undefined;
      const role = e.actorType === ActorType.System ? 'SYSTEM' : e.actorId ? (rolesByUser.get(String(e.actorId)) ?? (e.actorType === ActorType.Admin ? 'ADMIN' : 'USER')) : null;
      return {
        seq: e.seq,
        actorId: e.actorId ? String(e.actorId) : null,
        actorType: e.actorType,
        actorName: actor?.fullName ?? null,
        actorEmail: actor?.email ?? null,
        actorRole: role,
        action: e.action,
        targetType: e.targetType,
        targetId: e.targetId,
        entityLabel: (e.targetId && labels.get(`${e.targetType}:${e.targetId}`)) || null,
        before: e.before,
        after: e.after,
        metadata: e.metadata,
        ip: e.ip,
        correlationId: e.correlationId,
        createdAt: e.createdAt,
      };
    });
  }
}
