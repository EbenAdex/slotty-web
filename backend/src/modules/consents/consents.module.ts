import { Body, Controller, Get, Global, HttpCode, HttpStatus, Injectable, Module, Param, Post, Query } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsBoolean, IsEnum, IsIn, IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';
import { Model, Types } from 'mongoose';
import { Permission } from '../../common/constants/permissions';
import { ApiEnvelope, ApiErrors } from '../../common/decorators/api-envelope.decorator';
import { AdminPermissions, Authenticated, CurrentUser, MaybeCurrentUser, OptionalAuth } from '../../common/decorators/auth.decorators';
import { ApiResult } from '../../common/dto/api-response';
import { buildPaginationMeta, PaginationQueryDto } from '../../common/dto/pagination.dto';
import {
  ConsentType,
  DataRequestStatus,
  DataRequestType,
  EventStatus,

  PayoutStatus,
  RefundStatus,
  TicketStatus,
  UserStatus,
} from '../../common/enums';
import { AppException, ErrorCode } from '../../common/exceptions/app.exception';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { sha256Hex } from '../../common/utils/crypto.util';
import { normalizeEmail } from '../../common/utils/identity.util';
import { TransactionRunner } from '../../database/transaction-runner.service';
import { AuditAction } from '../audit-logs/audit-actions';
import { AuditLogService } from '../audit-logs/audit-log.service';
import { ActorType } from '../audit-logs/schemas/audit-log.schema';
import { TokenService } from '../auth/token.service';
import { Event } from '../events/schemas/event.schema';
import { HostProfile } from '../hosts/schemas/host-profile.schema';
import { Order } from '../orders/schemas/order.schema';
import { Payout } from '../payouts/schemas/payout.schema';
import { Refund } from '../refunds/schemas/refund.schema';
import { SupportService } from '../support/support.module';
import { Ticket } from '../tickets/schemas/ticket.schema';
import { User } from '../users/schemas/user.schema';
import { Consent, ConsentDocument, DataRequest, DataRequestDocument } from './schemas/consent.schemas';

export class RecordConsentDto {
  @ApiProperty({ enum: ConsentType }) @IsEnum(ConsentType) type!: ConsentType;
  @ApiProperty() @IsBoolean() granted!: boolean;
  @ApiProperty({ example: '2026-11-01' }) @IsString() @Length(1, 40) policyVersion!: string;
  @ApiPropertyOptional({ description: 'Random browser id for visitors without an account' })
  @IsOptional() @Matches(/^[A-Za-z0-9_-]{16,64}$/)
  anonymousId?: string;
  @ApiPropertyOptional({ example: 'cookie_banner' }) @IsOptional() @IsString() @MaxLength(40) source?: string;
}

export class ConsentDto {
  @ApiProperty({ enum: ConsentType }) type!: ConsentType;
  @ApiProperty() granted!: boolean;
  @ApiProperty() policyVersion!: string;
  @ApiPropertyOptional() source?: string;
  @ApiProperty() createdAt!: Date;
}

export class CreateDataRequestDto {
  @ApiProperty({ enum: DataRequestType }) @IsEnum(DataRequestType) type!: DataRequestType;
  @ApiPropertyOptional({ description: 'For corrections: what should change' }) @IsOptional() @IsString() @MaxLength(2000) details?: string;
}

export class DataRequestDto {
  @ApiProperty() id!: string;
  @ApiProperty() userId!: string;
  @ApiProperty({ enum: DataRequestType }) type!: DataRequestType;
  @ApiProperty({ enum: DataRequestStatus }) status!: DataRequestStatus;
  @ApiPropertyOptional() details?: string;
  @ApiPropertyOptional({ nullable: true }) resolutionNote?: string | null;
  @ApiPropertyOptional({ nullable: true }) completedAt?: Date | null;
  @ApiProperty() createdAt!: Date;
}

export class HandleDataRequestDto {
  @ApiProperty({ enum: [DataRequestStatus.InProgress, DataRequestStatus.Completed, DataRequestStatus.Rejected] })
  @IsIn([DataRequestStatus.InProgress, DataRequestStatus.Completed, DataRequestStatus.Rejected])
  status!: DataRequestStatus;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) note?: string;
}

export class DataRequestQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: DataRequestStatus }) @IsOptional() @IsEnum(DataRequestStatus) status?: DataRequestStatus;
}

export class AdminConsentQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional() @IsOptional() @Matches(/^[a-f0-9]{24}$/) userId?: string;
  @ApiPropertyOptional({ description: 'User email (exact)' }) @IsOptional() @IsString() @MaxLength(254) email?: string;
  @ApiPropertyOptional({ enum: ConsentType }) @IsOptional() @IsEnum(ConsentType) type?: ConsentType;
  @ApiPropertyOptional({ enum: ['true', 'false'] }) @IsOptional() @IsIn(['true', 'false']) granted?: 'true' | 'false';
}

export class AdminConsentDto {
  @ApiProperty() id!: string;
  @ApiPropertyOptional({ type: String, nullable: true, description: 'Null for anonymous (cookie banner) consents' }) userId!: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) userEmail!: string | null;
  @ApiProperty({ enum: ConsentType }) type!: ConsentType;
  @ApiProperty() granted!: boolean;
  @ApiProperty() policyVersion!: string;
  @ApiPropertyOptional() source?: string;
  @ApiProperty() createdAt!: Date;
}

const toConsentDto = (c: ConsentDocument): ConsentDto => ({ type: c.type, granted: c.granted, policyVersion: c.policyVersion, source: c.source, createdAt: c.createdAt });
const toRequestDto = (r: DataRequestDocument): DataRequestDto => ({
  id: r.id,
  userId: String(r.userId),
  type: r.type,
  status: r.status,
  details: r.details,
  resolutionNote: r.resolutionNote,
  completedAt: r.completedAt,
  createdAt: r.createdAt,
});

/**
 * Consent and data-subject rights (spec 10, NDPA 2023). This implements the
 * mechanics; the policies, retention periods and lawful bases must be
 * confirmed by a qualified Nigerian data protection professional.
 */
@Injectable()
export class PrivacyService {
  constructor(
    @InjectModel(Consent.name) private readonly consentModel: Model<Consent>,
    @InjectModel(DataRequest.name) private readonly requestModel: Model<DataRequest>,
    @InjectModel(User.name) private readonly userModel: Model<User>,
    @InjectModel(Order.name) private readonly orderModel: Model<Order>,
    @InjectModel(Ticket.name) private readonly ticketModel: Model<Ticket>,
    @InjectModel(Event.name) private readonly eventModel: Model<Event>,
    @InjectModel(HostProfile.name) private readonly profileModel: Model<HostProfile>,
    @InjectModel(Payout.name) private readonly payoutModel: Model<Payout>,
    @InjectModel(Refund.name) private readonly refundModel: Model<Refund>,
    private readonly tokens: TokenService,
    private readonly audit: AuditLogService,
    private readonly tx: TransactionRunner,
    private readonly support: SupportService,
  ) {}

  async recordConsent(dto: RecordConsentDto, user: AuthUser | undefined): Promise<ConsentDocument> {
    if (!user && !dto.anonymousId) throw AppException.badRequest(ErrorCode.ValidationFailed, 'anonymousId is required when not signed in');
    return this.consentModel.create({
      userId: user ? new Types.ObjectId(user.id) : null,
      anonymousId: user ? (dto.anonymousId ?? null) : dto.anonymousId,
      type: dto.type,
      granted: dto.granted,
      policyVersion: dto.policyVersion,
      source: dto.source,
    });
  }

  myConsents(userId: string): Promise<ConsentDocument[]> {
    return this.consentModel.find({ userId: new Types.ObjectId(userId) }).sort({ createdAt: -1 }).limit(200).exec();
  }

  /** Latest analytics consent for an anonymous browser id. */
  async hasAnalyticsConsent(anonymousId: string): Promise<boolean> {
    const latest = await this.consentModel.findOne({ anonymousId, type: ConsentType.Analytics }).sort({ createdAt: -1 }).lean().exec();
    return latest?.granted === true;
  }

  async createRequest(userId: string, dto: CreateDataRequestDto): Promise<DataRequestDocument> {
    const open = await this.requestModel.exists({ userId: new Types.ObjectId(userId), type: dto.type, status: { $in: [DataRequestStatus.Pending, DataRequestStatus.InProgress] } });
    if (open) throw AppException.conflict(ErrorCode.Conflict, 'You already have an open request of this type');
    return this.requestModel.create({ userId: new Types.ObjectId(userId), type: dto.type, details: dto.details });
  }

  myRequests(userId: string): Promise<DataRequestDocument[]> {
    return this.requestModel.find({ userId: new Types.ObjectId(userId) }).sort({ createdAt: -1 }).exec();
  }

  /** Right of access: everything Slotty holds about the person, as JSON. */
  async exportFor(userId: string, actor: { id: string; type: ActorType }): Promise<Record<string, unknown>> {
    const uid = new Types.ObjectId(userId);
    const [user, orders, tickets, consents, hostProfile, requests] = await Promise.all([
      this.userModel.findById(uid, { passwordHash: 0, googleSubject: 0 }).lean().exec(),
      this.orderModel.find({ userId: uid }, { idempotencyKey: 0 }).lean().exec(),
      this.ticketModel.find({ ownerUserId: uid }, { qrNonce: 0 }).lean().exec(),
      this.consentModel.find({ userId: uid }).lean().exec(),
      this.profileModel.findOne({ userId: uid }, { 'bankDetails.accountNumberEncrypted': 0, 'bankDetails.recipientCode': 0 }).lean().exec(),
      this.requestModel.find({ userId: uid }).lean().exec(),
    ]);
    if (!user) throw AppException.notFound('User');
    const supportMessages = await this.support.forExport(uid, user.email);
    await this.audit.record({ actorId: actor.id, actorType: actor.type, action: AuditAction.UserDataExported, targetType: 'User', targetId: userId });
    return { generatedAt: new Date().toISOString(), controller: 'SlottyAfrica Limited', user, hostProfile, orders, tickets, consents, dataRequests: requests, supportMessages };
  }

  /** Consent history (append-only: each change is a new record), newest first. */
  async listConsents(query: AdminConsentQueryDto): Promise<{ items: AdminConsentDto[]; total: number }> {
    const filter: Record<string, unknown> = {};
    if (query.userId) filter.userId = new Types.ObjectId(query.userId);
    if (query.email) {
      const user = await this.userModel.findOne({ email: normalizeEmail(query.email) }, { _id: 1 }).lean().exec();
      filter.userId = user?._id ?? new Types.ObjectId('000000000000000000000000');
    }
    if (query.type) filter.type = query.type;
    if (query.granted) filter.granted = query.granted === 'true';
    const [items, total] = await Promise.all([
      this.consentModel.find(filter).sort({ createdAt: -1, _id: -1 }).skip(query.skip).limit(query.limit).exec(),
      this.consentModel.countDocuments(filter),
    ]);
    const users = await this.userModel.find({ _id: { $in: items.map((c) => c.userId).filter(Boolean) } }, { email: 1 }).lean().exec();
    const emails = new Map(users.map((u) => [String(u._id), u.email ?? null]));
    return {
      items: items.map((c) => ({
        id: c.id as string,
        userId: c.userId ? String(c.userId) : null,
        userEmail: c.userId ? (emails.get(String(c.userId)) ?? null) : null,
        type: c.type,
        granted: c.granted,
        policyVersion: c.policyVersion,
        source: c.source,
        createdAt: c.createdAt,
      })),
      total,
    };
  }

  async listRequests(query: DataRequestQueryDto): Promise<{ items: DataRequestDocument[]; total: number }> {
    const filter = query.status ? { status: query.status } : {};
    const [items, total] = await Promise.all([
      this.requestModel.find(filter).sort({ createdAt: 1 }).skip(query.skip).limit(query.limit).exec(),
      this.requestModel.countDocuments(filter),
    ]);
    return { items, total };
  }

  /** Completing a DELETION request anonymises the account (see deleteUser). */
  async handleRequest(requestId: string, adminId: string, dto: HandleDataRequestDto): Promise<DataRequestDocument> {
    const request = await this.requestModel.findById(requestId).exec();
    if (!request) throw AppException.notFound('Data request');
    if ([DataRequestStatus.Completed, DataRequestStatus.Rejected].includes(request.status)) {
      throw AppException.conflict(ErrorCode.Conflict, 'This request is already closed');
    }
    if (request.type === DataRequestType.Deletion && dto.status === DataRequestStatus.Completed) {
      await this.deleteUser(String(request.userId), adminId);
    }
    request.status = dto.status;
    request.resolutionNote = dto.note ?? null;
    request.handledBy = new Types.ObjectId(adminId);
    if (dto.status === DataRequestStatus.Completed || dto.status === DataRequestStatus.Rejected) request.completedAt = new Date();
    await request.save();
    await this.audit.record({ actorId: adminId, actorType: ActorType.Admin, action: AuditAction.DataRequestHandled, targetType: 'DataRequest', targetId: request.id, after: { type: request.type, status: dto.status } });
    return request;
  }

  /**
   * Right to erasure. Personal data is scrubbed; financial records (orders,
   * payments, refunds, payouts) are KEPT with buyer details replaced, because
   * accounting and tax law require retaining transaction records.
   * Blocked while the person has upcoming tickets, live hosted events or
   * money in flight, which would otherwise be lost.
   */
  async deleteUser(userId: string, actorId: string): Promise<void> {
    const uid = new Types.ObjectId(userId);
    const [liveEvents, inFlightPayouts, openRefunds, upcomingTickets] = await Promise.all([
      this.eventModel.exists({ hostId: uid, status: { $in: [EventStatus.Published, EventStatus.SoldOut, EventStatus.PendingReview] }, endAt: { $gte: new Date() } }),
      this.payoutModel.exists({ hostId: uid, status: { $in: [PayoutStatus.Requested, PayoutStatus.Approved, PayoutStatus.Processing] } }),
      this.refundModel.exists({ buyerUserId: uid, status: { $in: [RefundStatus.Requested, RefundStatus.AwaitingSecondApproval, RefundStatus.Approved, RefundStatus.Processing] } }),
      this.ticketModel.exists({ ownerUserId: uid, status: TicketStatus.Valid }),
    ]);
    const blockers = [
      liveEvents && 'live hosted events',
      inFlightPayouts && 'payouts in progress',
      openRefunds && 'refunds in progress',
      upcomingTickets && 'valid tickets',
    ].filter(Boolean);
    if (blockers.length) throw AppException.unprocessable(ErrorCode.Conflict, `Account cannot be deleted yet: ${blockers.join(', ')}`, { blockers });

    const placeholder = `deleted-${sha256Hex(userId).slice(0, 12)}`;
    const previousEmail = (await this.userModel.findById(uid, { email: 1 }).lean().exec())?.email ?? null;
    await this.tx.run(async (session) => {
      await this.userModel.updateOne(
        { _id: uid },
        {
          $set: { status: UserStatus.Deleted, deletedAt: new Date(), fullName: 'Deleted user', email: null, phone: null, googleSubject: null, passwordHash: null, emailVerifiedAt: null, phoneVerifiedAt: null },
          $unset: { socials: '' },
        },
        { session },
      );
      await this.support.eraseFor(uid, previousEmail, session);
      await this.orderModel.updateMany(
        { userId: uid },
        { $set: { 'buyer.name': 'Deleted user', 'buyer.email': `${placeholder}@deleted.invalid`, 'buyer.phone': null, answers: [] } },
        { session },
      );
      await this.ticketModel.updateMany({ ownerUserId: uid }, { $set: { holderName: 'Deleted user' } }, { session });
      await this.profileModel.updateOne({ userId: uid }, { $set: { legalName: null, bio: null, avatarUrl: null }, $unset: { socials: '' } }, { session });
      await this.consentModel.deleteMany({ userId: uid }, { session });
      await this.audit.record({ actorId, actorType: ActorType.Admin, action: AuditAction.UserDeleted, targetType: 'User', targetId: userId }, session);
    });
    await this.tokens.revokeAllForUser(uid, 'account_deleted');
  }
}

@ApiTags('Privacy')
@Controller()
export class PrivacyController {
  constructor(private readonly privacy: PrivacyService) {}

  @OptionalAuth()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('consents')
  @ApiOperation({ summary: 'Record a consent decision (cookie banner, marketing, terms)', description: 'Append-only history.' })
  @ApiEnvelope(ConsentDto, { status: HttpStatus.CREATED })
  async record(@Body() dto: RecordConsentDto, @MaybeCurrentUser() user: AuthUser | undefined): Promise<ConsentDto> {
    return toConsentDto(await this.privacy.recordConsent(dto, user));
  }

  @Authenticated()
  @Get('consents/me')
  @ApiOperation({ summary: 'My consent history' })
  @ApiEnvelope(ConsentDto, { isArray: true })
  async mine(@CurrentUser() user: AuthUser): Promise<ConsentDto[]> {
    return (await this.privacy.myConsents(user.id)).map(toConsentDto);
  }

  @Authenticated()
  @Throttle({ default: { limit: 5, ttl: 3_600_000 } })
  @Get('privacy/export')
  @ApiOperation({ summary: 'Download all my personal data (right of access)' })
  @ApiEnvelope(null)
  export(@CurrentUser() user: AuthUser): Promise<Record<string, unknown>> {
    return this.privacy.exportFor(user.id, { id: user.id, type: ActorType.User });
  }

  @Authenticated()
  @Throttle({ default: { limit: 5, ttl: 3_600_000 } })
  @Post('privacy/requests')
  @ApiOperation({ summary: 'Request correction or deletion of my data' })
  @ApiEnvelope(DataRequestDto, { status: HttpStatus.CREATED })
  @ApiErrors(HttpStatus.CONFLICT)
  async createRequest(@CurrentUser() user: AuthUser, @Body() dto: CreateDataRequestDto): Promise<DataRequestDto> {
    return toRequestDto(await this.privacy.createRequest(user.id, dto));
  }

  @Authenticated()
  @Get('privacy/requests')
  @ApiOperation({ summary: 'My data requests' })
  @ApiEnvelope(DataRequestDto, { isArray: true })
  async myRequests(@CurrentUser() user: AuthUser): Promise<DataRequestDto[]> {
    return (await this.privacy.myRequests(user.id)).map(toRequestDto);
  }
}

@ApiTags('Admin - Compliance')
@Controller('admin/data-requests')
export class AdminDataRequestsController {
  constructor(private readonly privacy: PrivacyService) {}

  @AdminPermissions(Permission.DataRequestsManage)
  @Get()
  @ApiOperation({ summary: 'Data subject requests queue' })
  @ApiEnvelope(DataRequestDto, { paginated: true })
  async list(@Query() query: DataRequestQueryDto): Promise<ApiResult<DataRequestDto[]>> {
    const { items, total } = await this.privacy.listRequests(query);
    return ApiResult.paginated(items.map(toRequestDto), buildPaginationMeta(query.page, query.limit, total));
  }

  @AdminPermissions(Permission.DataRequestsManage)
  @Post(':requestId/handle')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update a data request', description: 'Completing a DELETION request anonymises the account; financial records are retained without personal details.' })
  @ApiEnvelope(DataRequestDto)
  @ApiErrors(HttpStatus.CONFLICT, HttpStatus.UNPROCESSABLE_ENTITY)
  async handle(@CurrentUser() user: AuthUser, @Param('requestId', ParseObjectIdPipe) requestId: string, @Body() dto: HandleDataRequestDto): Promise<DataRequestDto> {
    return toRequestDto(await this.privacy.handleRequest(requestId, user.id, dto));
  }

  @AdminPermissions(Permission.DataRequestsManage)
  @Get('users/:userId/export')
  @ApiOperation({ summary: "Export a user's personal data (for an access request)" })
  @ApiEnvelope(null)
  exportUser(@CurrentUser() user: AuthUser, @Param('userId', ParseObjectIdPipe) userId: string): Promise<Record<string, unknown>> {
    return this.privacy.exportFor(userId, { id: user.id, type: ActorType.Admin });
  }
}

@ApiTags('Admin - Compliance')
@Controller('admin/privacy')
export class AdminPrivacyController {
  constructor(private readonly privacy: PrivacyService) {}

  @AdminPermissions(Permission.DataRequestsManage)
  @Get('consents')
  @ApiOperation({ summary: 'Consent records, newest first', description: 'Each grant or withdrawal is a separate record, so this is the full consent history.' })
  @ApiEnvelope(AdminConsentDto, { paginated: true })
  async consents(@Query() query: AdminConsentQueryDto): Promise<ApiResult<AdminConsentDto[]>> {
    const { items, total } = await this.privacy.listConsents(query);
    return ApiResult.paginated(items, buildPaginationMeta(query.page, query.limit, total));
  }

  @AdminPermissions(Permission.DataRequestsManage)
  @Get('export/:userId')
  @ApiOperation({ summary: "Export a user's personal data (same as /admin/data-requests/users/{userId}/export; audit-logged)" })
  @ApiEnvelope(null)
  exportUser(@CurrentUser() user: AuthUser, @Param('userId', ParseObjectIdPipe) userId: string): Promise<Record<string, unknown>> {
    return this.privacy.exportFor(userId, { id: user.id, type: ActorType.Admin });
  }
}

@Global()
@Module({ controllers: [PrivacyController, AdminDataRequestsController, AdminPrivacyController], providers: [PrivacyService], exports: [PrivacyService] })
export class ConsentsModule {}

