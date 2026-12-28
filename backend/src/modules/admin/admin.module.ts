import { Body, Controller, Delete, Get, Global, HttpCode, HttpStatus, Module, Param, Patch, Post, Query, StreamableFile } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiOperation, ApiProduces, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { FilterQuery, Model } from 'mongoose';
import { Permission } from '../../common/constants/permissions';
import { ApiEnvelope, ApiErrors } from '../../common/decorators/api-envelope.decorator';
import { AdminPermissions, CurrentUser } from '../../common/decorators/auth.decorators';
import { ApiResult } from '../../common/dto/api-response';
import { buildPaginationMeta, PaginationQueryDto } from '../../common/dto/pagination.dto';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { CSV_BOM, escapeRegex } from '../../common/utils/misc.util';
import { AuditLogService } from '../audit-logs/audit-log.service';
import { HostProfileResponseDto, toHostProfileResponse } from '../hosts/dto/host.dto';
import { HostsService } from '../hosts/hosts.service';
import { HostProfile } from '../hosts/schemas/host-profile.schema';
import { PlatformSettingsService, SettingsMap } from '../platform-settings/platform-settings.service';
import { AdminAccessService, AdminApprovalsService, AdminAuditService, AdminDashboardService, AdminSessionsService, AdminUsersService } from './admin.services';
import {
  AdminAccountDto,
  AdminDashboardDto,
  AdminHostQueryDto,
  AdminSessionDto,
  AdminUserDetailDto,
  AdminUserListItemDto,
  AdminUserQueryDto,
  ApprovalDecisionDto,
  ApprovalDto,
  ApprovalQueryDto,
  AuditEntryDto,
  AuditQueryDto,
  AuditVerificationDto,
  CheckoutSettingsDto,
  CorrectUserDto,
  CreateRoleDto,
  DashboardQueryDto,
  FeeSettingsDto,
  GrantAdminDto,
  HostLimitSettingsDto,
  HostLimitsDto,
  BankReviewDecisionDto,
  HostVerificationDecisionDto,
  ModerationSettingsDto,
  PayoutSettingsDto,
  RefundSettingsDto,
  RoleDto,
  SuspendUserDto,
  UpdateAdminDto,
  UpdateRoleDto,
} from './dto/admin.dto';
import { AdminRoleDocument, AdminUserDocument } from './schemas/admin.schemas';

const roleDto = (r: AdminRoleDocument): RoleDto => ({ key: r.key, name: r.name, description: r.description, permissions: r.permissions, isSystem: r.isSystem });
const adminDto = (a: AdminUserDocument): AdminAccountDto => ({
  id: a.id,
  userId: String(a.userId),
  roleKeys: a.roleKeys,
  isActive: a.isActive,
  twoFactorEnabled: !!a.twoFactorEnabledAt,
  createdAt: a.createdAt,
});

class AuditVerifyQueryDto {
  @ApiPropertyOptional({ default: 1 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) fromSeq = 1;
  @ApiPropertyOptional({ default: 10000 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100_000) limit = 10_000;
}

@ApiTags('Admin - Dashboard')
@Controller('admin/dashboard')
export class AdminDashboardController {
  constructor(private readonly dashboard: AdminDashboardService) {}

  @AdminPermissions(Permission.DashboardRead)
  @Get()
  @ApiOperation({ summary: 'Registered user counter, growth, sales and pending queues' })
  @ApiEnvelope(AdminDashboardDto)
  get(@Query() query: DashboardQueryDto): Promise<AdminDashboardDto> {
    return this.dashboard.dashboard(query.days);
  }
}

@ApiTags('Admin - Users')
@Controller('admin/users')
export class AdminUsersController {
  constructor(private readonly users: AdminUsersService) {}

  @AdminPermissions(Permission.UsersRead)
  @Get()
  @ApiOperation({ summary: 'Search users' })
  @ApiEnvelope(AdminUserListItemDto, { paginated: true })
  async search(@Query() query: AdminUserQueryDto): Promise<ApiResult<AdminUserListItemDto[]>> {
    const { items, meta } = await this.users.search(query);
    return ApiResult.paginated(items, meta);
  }

  @AdminPermissions(Permission.UsersExport)
  @Get('export.csv')
  @ApiOperation({ summary: 'Export all users as CSV (super admin; audited)' })
  @ApiProduces('text/csv')
  async export(@CurrentUser() user: AuthUser): Promise<StreamableFile> {
    const csv = await this.users.exportCsv(user);
    return new StreamableFile(Buffer.from(`${CSV_BOM}${csv}`, 'utf8'), { type: 'text/csv; charset=utf-8', disposition: 'attachment; filename="slotty-users.csv"' });
  }

  @AdminPermissions(Permission.UsersRead)
  @Get(':userId')
  @ApiOperation({ summary: 'User profile with order history and activity (view is audit-logged)' })
  @ApiEnvelope(AdminUserDetailDto)
  @ApiErrors(HttpStatus.NOT_FOUND)
  detail(@CurrentUser() user: AuthUser, @Param('userId', ParseObjectIdPipe) userId: string): Promise<AdminUserDetailDto> {
    return this.users.detail(userId, user);
  }

  @AdminPermissions(Permission.UsersSuspend)
  @Post(':userId/suspend')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Suspend an account (ends all sessions)' })
  @ApiEnvelope(null)
  @ApiErrors(HttpStatus.CONFLICT)
  async suspend(@CurrentUser() user: AuthUser, @Param('userId', ParseObjectIdPipe) userId: string, @Body() dto: SuspendUserDto): Promise<ApiResult<null>> {
    await this.users.suspend(userId, user, dto.reason);
    return new ApiResult(null, 'Account suspended');
  }

  @AdminPermissions(Permission.UsersSuspend)
  @Post(':userId/reactivate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reactivate a suspended account' })
  @ApiEnvelope(null)
  async reactivate(@CurrentUser() user: AuthUser, @Param('userId', ParseObjectIdPipe) userId: string): Promise<ApiResult<null>> {
    await this.users.reactivate(userId, user);
    return new ApiResult(null, 'Account reactivated');
  }

  @AdminPermissions(Permission.DataRequestsManage)
  @Patch(':userId/name')
  @ApiOperation({ summary: "Correct a user's name (data correction request)" })
  @ApiEnvelope(null)
  async correct(@CurrentUser() user: AuthUser, @Param('userId', ParseObjectIdPipe) userId: string, @Body() dto: CorrectUserDto): Promise<ApiResult<null>> {
    await this.users.correctName(userId, user, dto.fullName);
    return new ApiResult(null, 'Name updated');
  }
}

@ApiTags('Admin - Hosts')
@Controller('admin/hosts')
export class AdminHostsController {
  constructor(
    @InjectModel(HostProfile.name) private readonly profileModel: Model<HostProfile>,
    private readonly hosts: HostsService,
  ) {}

  @AdminPermissions(Permission.EventsRead)
  @Get()
  @ApiOperation({ summary: 'Hosts with verification status and limits', description: 'Bank details are only included for admins with finance access.' })
  @ApiEnvelope(HostProfileResponseDto, { paginated: true })
  async list(@CurrentUser() user: AuthUser, @Query() query: AdminHostQueryDto): Promise<ApiResult<HostProfileResponseDto[]>> {
    const filter: FilterQuery<HostProfile> = {};
    if (query.verificationStatus) filter.verificationStatus = query.verificationStatus;
    if (query.q) filter.displayName = { $regex: escapeRegex(query.q), $options: 'i' };
    if (query.bankFlagged) filter['bankReview.status'] = 'FLAGGED';
    const [profiles, total] = await Promise.all([
      this.profileModel.find(filter).sort({ verificationSubmittedAt: -1, createdAt: -1 }).skip(query.skip).limit(query.limit).exec(),
      this.profileModel.countDocuments(filter),
    ]);
    const finance = !!user.admin?.permissions.has(Permission.FinanceRead);
    const items = await Promise.all(
      profiles.map(async (p) => {
        const dto = toHostProfileResponse(p, await this.hosts.capacityCapFor(p), finance);
        if (!finance || !p.bankDetails) return dto;
        // Live check, so pairs linked before flagging existed show up too.
        const others = await this.hosts.hostsSharingAccount(p._id, { fingerprint: p.bankDetails.accountFingerprint ?? null, recipientCode: p.bankDetails.recipientCode ?? null });
        return {
          ...dto,
          sharedBankAccountWith: others.map((o) => ({ hostId: String(o.userId), displayName: o.displayName, organisationName: o.organisationName, suspended: !!o.suspendedAt })),
        };
      }),
    );
    return ApiResult.paginated(items, buildPaginationMeta(query.page, query.limit, total));
  }

  @AdminPermissions(Permission.HostsVerify, Permission.FinanceRead)
  @Post(':hostId/bank-review')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Review a payout account shared with another host',
    description: 'CLEAR releases held payouts (e.g. both accounts belong to the same person); FLAG holds them. Audit-logged. Accepts the host user id or profile id.',
  })
  @ApiEnvelope(HostProfileResponseDto)
  async bankReview(@CurrentUser() user: AuthUser, @Param('hostId', ParseObjectIdPipe) hostId: string, @Body() dto: BankReviewDecisionDto): Promise<HostProfileResponseDto> {
    const profile = await this.hosts.reviewBankAccount(hostId, user.id, dto.decision === 'CLEAR', dto.note);
    return toHostProfileResponse(profile, await this.hosts.capacityCapFor(profile), true);
  }

  @AdminPermissions(Permission.HostsVerify)
  @Post(':hostId/verification')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve or reject host verification (verified badge)' })
  @ApiEnvelope(HostProfileResponseDto)
  async verify(@CurrentUser() user: AuthUser, @Param('hostId', ParseObjectIdPipe) hostId: string, @Body() dto: HostVerificationDecisionDto): Promise<HostProfileResponseDto> {
    const profile = await this.hosts.decideVerification(hostId, user.id, dto.decision === 'APPROVE', dto.note);
    return toHostProfileResponse(profile, await this.hosts.capacityCapFor(profile), !!user.admin?.permissions.has(Permission.FinanceRead));
  }

  @AdminPermissions(Permission.HostsVerify)
  @Patch(':hostId/limits')
  @ApiOperation({ summary: 'Set per-host capacity cap and early payout eligibility' })
  @ApiEnvelope(HostProfileResponseDto)
  async limits(@CurrentUser() user: AuthUser, @Param('hostId', ParseObjectIdPipe) hostId: string, @Body() dto: HostLimitsDto): Promise<HostProfileResponseDto> {
    const profile = await this.hosts.updateLimits(hostId, user.id, dto);
    return toHostProfileResponse(profile, await this.hosts.capacityCapFor(profile), !!user.admin?.permissions.has(Permission.FinanceRead));
  }
}

@ApiTags('Admin - Settings')
@Controller('admin')
export class AdminAccessController {
  constructor(
    private readonly access: AdminAccessService,
    private readonly sessionsService: AdminSessionsService,
  ) {}

  @AdminPermissions(Permission.RolesManage)
  @Get('roles')
  @ApiOperation({ summary: 'Admin roles and their permissions' })
  @ApiEnvelope(RoleDto, { isArray: true })
  async roles(): Promise<RoleDto[]> {
    return (await this.access.listRoles()).map(roleDto);
  }

  @AdminPermissions(Permission.RolesManage)
  @Post('roles')
  @ApiOperation({ summary: 'Create a custom role' })
  @ApiEnvelope(RoleDto, { status: HttpStatus.CREATED })
  async createRole(@CurrentUser() user: AuthUser, @Body() dto: CreateRoleDto): Promise<RoleDto> {
    return roleDto(await this.access.createRole(dto, user.id));
  }

  @AdminPermissions(Permission.RolesManage)
  @Patch('roles/:key')
  @ApiOperation({ summary: 'Edit a custom role' })
  @ApiEnvelope(RoleDto)
  async updateRole(@CurrentUser() user: AuthUser, @Param('key') key: string, @Body() dto: UpdateRoleDto): Promise<RoleDto> {
    return roleDto(await this.access.updateRole(key, dto, user.id));
  }

  @AdminPermissions(Permission.RolesManage)
  @Delete('roles/:key')
  @ApiOperation({ summary: 'Delete a custom role' })
  @ApiEnvelope(null)
  async deleteRole(@CurrentUser() user: AuthUser, @Param('key') key: string): Promise<null> {
    await this.access.deleteRole(key, user.id);
    return null;
  }

  @AdminPermissions(Permission.RolesManage)
  @Get('admins')
  @ApiOperation({ summary: 'Admin accounts' })
  @ApiEnvelope(AdminAccountDto, { isArray: true })
  async admins(): Promise<AdminAccountDto[]> {
    return (await this.access.listAdmins()).map(adminDto);
  }

  @AdminPermissions(Permission.RolesManage)
  @Post('admins')
  @ApiOperation({ summary: 'Grant admin access to an existing account' })
  @ApiEnvelope(AdminAccountDto, { status: HttpStatus.CREATED })
  async grant(@CurrentUser() user: AuthUser, @Body() dto: GrantAdminDto): Promise<AdminAccountDto> {
    return adminDto(await this.access.grant(dto, user));
  }

  @AdminPermissions(Permission.RolesManage)
  @Patch('admins/:adminId')
  @ApiOperation({ summary: "Change an admin's roles or deactivate them" })
  @ApiEnvelope(AdminAccountDto)
  async updateAdmin(@CurrentUser() user: AuthUser, @Param('adminId', ParseObjectIdPipe) adminId: string, @Body() dto: UpdateAdminDto): Promise<AdminAccountDto> {
    return adminDto(await this.access.updateAdmin(adminId, dto, user));
  }

  @AdminPermissions(Permission.RolesManage)
  @Get('sessions')
  @ApiOperation({ summary: 'Signed-in admin sessions', description: 'Active (not expired or revoked) sessions of admin accounts, most recently used first.' })
  @ApiEnvelope(AdminSessionDto, { paginated: true })
  async sessions(@CurrentUser() user: AuthUser, @Query() query: PaginationQueryDto): Promise<ApiResult<AdminSessionDto[]>> {
    const { items, meta } = await this.sessionsService.list(user, query.page, query.limit);
    return ApiResult.paginated(items, meta);
  }

  @AdminPermissions(Permission.RolesManage)
  @Delete('sessions/:sessionId')
  @ApiOperation({ summary: 'Revoke an admin session', description: 'Takes effect immediately: the next request with that session is rejected. Audit-logged.' })
  @ApiEnvelope(null)
  @ApiErrors(HttpStatus.NOT_FOUND)
  async revokeSession(@CurrentUser() user: AuthUser, @Param('sessionId', ParseObjectIdPipe) sessionId: string): Promise<null> {
    await this.sessionsService.revoke(sessionId, user);
    return null;
  }

  @AdminPermissions(Permission.RolesManage)
  @Post('admins/:adminId/reset-2fa')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Reset an admin's two-factor (they must enrol again)" })
  @ApiEnvelope(null)
  async reset2fa(@CurrentUser() user: AuthUser, @Param('adminId', ParseObjectIdPipe) adminId: string): Promise<null> {
    await this.access.resetTwoFactor(adminId, user);
    return null;
  }
}

@ApiTags('Admin - Approvals')
@Controller('admin/approvals')
export class AdminApprovalsController {
  constructor(private readonly approvals: AdminApprovalsService) {}

  @AdminPermissions(Permission.DashboardRead)
  @Get()
  @ApiOperation({ summary: 'Second-approval queue (large refunds, bank detail changes)' })
  @ApiEnvelope(ApprovalDto, { paginated: true })
  async list(@Query() query: ApprovalQueryDto): Promise<ApiResult<ApprovalDto[]>> {
    const { items, meta } = await this.approvals.list(query.status, query.page, query.limit);
    return ApiResult.paginated(items, meta);
  }

  @AdminPermissions()
  @Post(':approvalId/decision')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve or reject', description: 'Requires the permission for the approval type and a different admin from the requester.' })
  @ApiEnvelope(null)
  @ApiErrors(HttpStatus.CONFLICT)
  async decide(@CurrentUser() user: AuthUser, @Param('approvalId', ParseObjectIdPipe) approvalId: string, @Body() dto: ApprovalDecisionDto): Promise<ApiResult<null>> {
    await this.approvals.decide(approvalId, user, dto.decision === 'APPROVE', dto.note);
    return new ApiResult(null, dto.decision === 'APPROVE' ? 'Approved' : 'Rejected');
  }
}

@ApiTags('Admin - Compliance')
@Controller('admin/audit-logs')
export class AdminAuditController {
  constructor(
    private readonly audit: AuditLogService,
    private readonly auditReader: AdminAuditService,
  ) {}

  @AdminPermissions(Permission.AuditRead)
  @Get()
  @ApiOperation({
    summary: 'Audit log viewer (append-only)',
    description: 'Filter by actor (id or email), action, target and date range. Entries cannot be edited or deleted through any API.',
  })
  @ApiEnvelope(AuditEntryDto, { paginated: true })
  async list(@Query() query: AuditQueryDto): Promise<ApiResult<AuditEntryDto[]>> {
    const { items, meta } = await this.auditReader.list(query);
    return ApiResult.paginated(items, meta);
  }

  @AdminPermissions(Permission.AuditRead)
  @Get('verify')
  @ApiOperation({ summary: 'Verify audit log integrity (sequence gaps and signatures)' })
  @ApiEnvelope(AuditVerificationDto)
  verify(@Query() query: AuditVerifyQueryDto): Promise<AuditVerificationDto> {
    return this.audit.verify(query.fromSeq, query.limit);
  }
}

@ApiTags('Admin - Settings')
@Controller('admin/settings')
export class AdminSettingsController {
  constructor(private readonly settings: PlatformSettingsService) {}

  @AdminPermissions(Permission.DashboardRead)
  @Get()
  @ApiOperation({ summary: 'All platform settings (open business decisions as configuration)' })
  @ApiEnvelope(null)
  all(): Promise<SettingsMap> {
    return this.settings.getAll();
  }

  @AdminPermissions(Permission.DashboardRead)
  @Get('fees')
  @ApiOperation({
    summary: 'Current fee settings',
    description: 'percentBps is basis points (250 = 2.5%); flat amounts are kobo. Orders keep the fees they were charged, so changes affect new checkouts only.',
  })
  @ApiEnvelope(null)
  feeSettings() {
    return this.settings.get('fees');
  }

  @AdminPermissions(Permission.DashboardRead)
  @Get('checkout')
  @ApiOperation({ summary: 'Current checkout settings (max tickets per order, hold minutes, pending-order limit)' })
  @ApiEnvelope(null)
  checkoutSettings() {
    return this.settings.get('checkout');
  }

  @AdminPermissions(Permission.FeesManage)
  @Patch('fees')
  @ApiOperation({ summary: 'Fee settings (percentage + flat, who pays, free events)' })
  @ApiEnvelope(null)
  fees(@CurrentUser() user: AuthUser, @Body() dto: FeeSettingsDto) {
    return this.settings.update('fees', dto, user.id);
  }

  @AdminPermissions(Permission.SettingsManage)
  @Patch('payouts')
  @ApiOperation({ summary: 'Payout schedule and early payout rules' })
  @ApiEnvelope(null)
  payouts(@CurrentUser() user: AuthUser, @Body() dto: PayoutSettingsDto) {
    return this.settings.update('payouts', dto, user.id);
  }

  @AdminPermissions(Permission.SettingsManage)
  @Patch('host-limits')
  @ApiOperation({ summary: 'Default capacity caps for unverified/verified hosts' })
  @ApiEnvelope(null)
  hostLimits(@CurrentUser() user: AuthUser, @Body() dto: HostLimitSettingsDto) {
    return this.settings.update('hostLimits', dto, user.id);
  }

  @AdminPermissions(Permission.SettingsManage)
  @Patch('moderation')
  @ApiOperation({ summary: 'Event moderation policy (review before publish or not)' })
  @ApiEnvelope(null)
  moderation(@CurrentUser() user: AuthUser, @Body() dto: ModerationSettingsDto) {
    return this.settings.update('moderation', dto, user.id);
  }

  @AdminPermissions(Permission.SettingsManage)
  @Patch('refunds')
  @ApiOperation({ summary: 'Large refund (second approval) threshold' })
  @ApiEnvelope(null)
  refunds(@CurrentUser() user: AuthUser, @Body() dto: RefundSettingsDto) {
    return this.settings.update('refunds', dto, user.id);
  }

  @AdminPermissions(Permission.SettingsManage)
  @Patch('checkout')
  @ApiOperation({ summary: 'Checkout anti-hoarding limits' })
  @ApiEnvelope(null)
  checkout(@CurrentUser() user: AuthUser, @Body() dto: CheckoutSettingsDto) {
    return this.settings.update('checkout', dto, user.id);
  }
}

@Global()
@Module({
  controllers: [
    AdminDashboardController,
    AdminUsersController,
    AdminHostsController,
    AdminAccessController,
    AdminApprovalsController,
    AdminAuditController,
    AdminSettingsController,
  ],
  providers: [AdminAccessService, AdminDashboardService, AdminUsersService, AdminApprovalsService, AdminAuditService, AdminSessionsService],
  exports: [AdminAccessService],
})
export class AdminModule {}
