import { Body, Controller, Get, Global, HttpCode, HttpStatus, Injectable, Module, Param, Post, Query } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsEnum, IsIn, IsInt, IsOptional, IsString, Length, Max, MaxLength, Min } from 'class-validator';
import { FilterQuery, Model, mongo, Types } from 'mongoose';
import { Permission } from '../../common/constants/permissions';
import { ApiEnvelope, ApiErrors } from '../../common/decorators/api-envelope.decorator';
import { AdminPermissions, CurrentUser, Roles } from '../../common/decorators/auth.decorators';
import { ApiResult, PaginationMeta } from '../../common/dto/api-response';
import { buildPaginationMeta, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { CapacityRequestStatus, EventStatus, HostVerificationStatus, NotificationChannel, Role } from '../../common/enums';
import { AppException, ErrorCode } from '../../common/exceptions/app.exception';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { AppConfig } from '../../config/configuration';
import { TransactionRunner } from '../../database/transaction-runner.service';
import { AuditAction } from '../audit-logs/audit-actions';
import { AuditLogService } from '../audit-logs/audit-log.service';
import { ActorType } from '../audit-logs/schemas/audit-log.schema';
import { EventsService } from '../events/events.service';
import { Event } from '../events/schemas/event.schema';
import { HostProfile } from '../hosts/schemas/host-profile.schema';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationTemplate } from '../notifications/templates';
import { InventoryService } from '../ticket-types/inventory.service';
import { TicketType } from '../ticket-types/schemas/ticket-type.schema';
import { TicketTypesService } from '../ticket-types/ticket-types.service';
import { User } from '../users/schemas/user.schema';
import { CapacityRequest, CapacityRequestDocument } from './schemas/capacity-request.schema';

export class CreateCapacityRequestDto {
  @ApiProperty({ example: 250, description: 'New total capacity wanted for this ticket type' })
  @IsInt() @Min(1) @Max(1_000_000)
  requestedCapacity!: number;

  @ApiProperty({ example: 'Moved to a bigger hall' }) @IsString() @Length(5, 1000) reason!: string;
}

export class CapacityDecisionDto {
  @ApiProperty({ enum: ['APPROVE', 'REJECT'] }) @IsIn(['APPROVE', 'REJECT']) decision!: 'APPROVE' | 'REJECT';
  @ApiPropertyOptional({ description: 'Approve a different number than requested' })
  @IsOptional() @IsInt() @Min(1) @Max(1_000_000)
  approvedCapacity?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class CapacityRequestQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: CapacityRequestStatus }) @IsOptional() @IsEnum(CapacityRequestStatus) status?: CapacityRequestStatus;
}

export class HostHistoryDto {
  @ApiProperty() approved!: number;
  @ApiProperty() rejected!: number;
  @ApiProperty() eventsHosted!: number;
  @ApiProperty({ enum: HostVerificationStatus }) verificationStatus!: HostVerificationStatus;
}

export class CapacityRequestDto {
  @ApiProperty() id!: string;
  @ApiProperty() eventId!: string;
  @ApiPropertyOptional() eventTitle?: string;
  @ApiProperty() ticketTypeId!: string;
  @ApiPropertyOptional() ticketTypeName?: string;
  @ApiProperty() hostId!: string;
  @ApiPropertyOptional() hostName?: string;
  @ApiProperty({ description: 'Capacity when requested' }) currentCapacity!: number;
  @ApiProperty({ description: 'Sold when requested' }) soldAtRequest!: number;
  @ApiPropertyOptional({ description: 'Live sold count' }) soldNow?: number;
  @ApiProperty() requestedCapacity!: number;
  @ApiProperty() reason!: string;
  @ApiProperty({ enum: CapacityRequestStatus }) status!: CapacityRequestStatus;
  @ApiPropertyOptional({ nullable: true }) approvedCapacity?: number | null;
  @ApiPropertyOptional({ nullable: true }) decisionNote?: string | null;
  @ApiPropertyOptional({ nullable: true }) decidedAt?: Date | null;
  @ApiPropertyOptional({ type: HostHistoryDto }) hostHistory?: HostHistoryDto;
  @ApiProperty() createdAt!: Date;
}

const OPEN_EVENT_STATUSES = [EventStatus.Draft, EventStatus.PendingReview, EventStatus.Published, EventStatus.SoldOut];

@Injectable()
export class CapacityRequestsService {
  constructor(
    @InjectModel(CapacityRequest.name) private readonly requestModel: Model<CapacityRequest>,
    @InjectModel(TicketType.name) private readonly ticketTypeModel: Model<TicketType>,
    @InjectModel(Event.name) private readonly eventModel: Model<Event>,
    @InjectModel(User.name) private readonly userModel: Model<User>,
    @InjectModel(HostProfile.name) private readonly profileModel: Model<HostProfile>,
    private readonly events: EventsService,
    private readonly ticketTypes: TicketTypesService,
    private readonly inventory: InventoryService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditLogService,
    private readonly tx: TransactionRunner,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  async create(hostId: string, eventId: string, ticketTypeId: string, dto: CreateCapacityRequestDto): Promise<CapacityRequestDocument> {
    const event = await this.events.getOwned(hostId, eventId);
    if (!OPEN_EVENT_STATUSES.includes(event.status)) throw AppException.unprocessable(ErrorCode.EventInvalidTransition, `Event is ${event.status}`);
    if (event.status === EventStatus.Draft || event.status === EventStatus.PendingReview) {
      throw AppException.unprocessable(ErrorCode.EventInvalidTransition, 'This event is not published yet: edit the ticket capacity directly.');
    }
    const tt = await this.ticketTypes.getForEvent(event._id, ticketTypeId);
    if (dto.requestedCapacity <= tt.capacity) {
      throw AppException.unprocessable(ErrorCode.CapacityReductionNotAllowed, 'Requested capacity must be higher than the current capacity');
    }
    try {
      const request = await this.tx.run(async (session) => {
        const [created] = await this.requestModel.create(
          [
            {
              eventId: event._id,
              ticketTypeId: tt._id,
              hostId: new Types.ObjectId(hostId),
              currentCapacity: tt.capacity,
              soldAtRequest: tt.soldCount,
              requestedCapacity: dto.requestedCapacity,
              reason: dto.reason,
            },
          ],
          { session },
        );
        await this.audit.record(
          {
            actorId: hostId,
            actorType: ActorType.User,
            action: AuditAction.CapacityRequested,
            targetType: 'TicketType',
            targetId: tt.id,
            before: { capacity: tt.capacity },
            after: { requestedCapacity: dto.requestedCapacity },
            metadata: { requestId: created.id, eventId: event.id, reason: dto.reason },
          },
          session,
        );
        return created;
      });
      return request;
    } catch (error) {
      if (error instanceof mongo.MongoServerError && error.code === 11000) {
        throw AppException.conflict(ErrorCode.Conflict, 'There is already a pending capacity request for this ticket type');
      }
      throw error;
    }
  }

  /**
   * Admin decision. On approval the capacity update, the request status and
   * the audit entry commit together. The capacity is set with a conditional
   * update, so approval can never put capacity below sold + reserved.
   */
  async decide(requestId: string, adminId: string, dto: CapacityDecisionDto): Promise<CapacityRequestDocument> {
    const approve = dto.decision === 'APPROVE';
    const result = await this.tx.run(async (session) => {
      const request = await this.requestModel.findOne({ _id: requestId, status: CapacityRequestStatus.Pending }).session(session).exec();
      if (!request) throw AppException.conflict(ErrorCode.Conflict, 'This request is not pending');
      const tt = await this.ticketTypeModel.findById(request.ticketTypeId).session(session).exec();
      if (!tt) throw AppException.notFound('Ticket type');
      const newCapacity = approve ? (dto.approvedCapacity ?? request.requestedCapacity) : null;
      if (newCapacity !== null) {
        if (newCapacity <= tt.capacity) {
          throw AppException.unprocessable(ErrorCode.CapacityReductionNotAllowed, `Approved capacity must exceed the current ${tt.capacity}`);
        }
        const applied = await this.inventory.setCapacity(tt._id, newCapacity, session);
        if (!applied) throw AppException.conflict(ErrorCode.CapacityReductionNotAllowed, 'Capacity cannot be below tickets sold or held');
      }
      const updated = await this.requestModel
        .findOneAndUpdate(
          { _id: request._id, status: CapacityRequestStatus.Pending },
          {
            $set: {
              status: approve ? CapacityRequestStatus.Approved : CapacityRequestStatus.Rejected,
              approvedCapacity: newCapacity,
              decidedBy: new Types.ObjectId(adminId),
              decisionNote: dto.note ?? null,
              decidedAt: new Date(),
            },
          },
          { new: true, session },
        )
        .exec();
      if (!updated) throw AppException.conflict(ErrorCode.Conflict, 'This request is not pending');
      await this.audit.record(
        {
          actorId: adminId,
          actorType: ActorType.Admin,
          action: approve ? AuditAction.CapacityApproved : AuditAction.CapacityRejected,
          targetType: 'TicketType',
          targetId: tt.id,
          before: { capacity: tt.capacity },
          after: { capacity: newCapacity ?? tt.capacity },
          metadata: { requestId: request.id, requestedCapacity: request.requestedCapacity, note: dto.note },
        },
        session,
      );
      return { updated, ticketTypeName: tt.name };
    });
    await this.ticketTypes.refreshEvent(result.updated.eventId);
    await this.notifyHost(result.updated, result.ticketTypeName);
    return result.updated;
  }

  async list(filter: FilterQuery<CapacityRequest>, page: number, limit: number, withHistory: boolean): Promise<{ items: CapacityRequestDto[]; meta: PaginationMeta }> {
    const [items, total] = await Promise.all([
      this.requestModel.find(filter).sort({ createdAt: filter.status === CapacityRequestStatus.Pending ? 1 : -1 }).skip((page - 1) * limit).limit(limit).exec(),
      this.requestModel.countDocuments(filter),
    ]);
    return { items: await this.present(items, withHistory), meta: buildPaginationMeta(page, limit, total) };
  }

  async present(requests: CapacityRequestDocument[], withHistory: boolean): Promise<CapacityRequestDto[]> {
    const [events, types, hosts] = await Promise.all([
      this.eventModel.find({ _id: { $in: requests.map((r) => r.eventId) } }, { title: 1 }).lean().exec(),
      this.ticketTypeModel.find({ _id: { $in: requests.map((r) => r.ticketTypeId) } }, { name: 1, soldCount: 1 }).lean().exec(),
      this.profileModel.find({ userId: { $in: requests.map((r) => r.hostId) } }, { userId: 1, displayName: 1, verificationStatus: 1 }).lean().exec(),
    ]);
    const eventTitle = new Map(events.map((e) => [String(e._id), e.title]));
    const typeById = new Map(types.map((t) => [String(t._id), t]));
    const hostById = new Map(hosts.map((h) => [String(h.userId), h]));
    const histories = new Map<string, HostHistoryDto>();
    if (withHistory) {
      for (const hostId of new Set(requests.map((r) => String(r.hostId)))) {
        const [approved, rejected, eventsHosted] = await Promise.all([
          this.requestModel.countDocuments({ hostId: new Types.ObjectId(hostId), status: CapacityRequestStatus.Approved }),
          this.requestModel.countDocuments({ hostId: new Types.ObjectId(hostId), status: CapacityRequestStatus.Rejected }),
          this.eventModel.countDocuments({ hostId: new Types.ObjectId(hostId), status: { $ne: EventStatus.Draft } }),
        ]);
        histories.set(hostId, {
          approved,
          rejected,
          eventsHosted,
          verificationStatus: hostById.get(hostId)?.verificationStatus ?? HostVerificationStatus.Unverified,
        });
      }
    }
    return requests.map((r) => ({
      id: r.id,
      eventId: String(r.eventId),
      eventTitle: eventTitle.get(String(r.eventId)),
      ticketTypeId: String(r.ticketTypeId),
      ticketTypeName: typeById.get(String(r.ticketTypeId))?.name,
      hostId: String(r.hostId),
      hostName: hostById.get(String(r.hostId))?.displayName,
      currentCapacity: r.currentCapacity,
      soldAtRequest: r.soldAtRequest,
      soldNow: typeById.get(String(r.ticketTypeId))?.soldCount,
      requestedCapacity: r.requestedCapacity,
      reason: r.reason,
      status: r.status,
      approvedCapacity: r.approvedCapacity,
      decisionNote: r.decisionNote,
      decidedAt: r.decidedAt,
      hostHistory: histories.get(String(r.hostId)),
      createdAt: r.createdAt,
    }));
  }

  private async notifyHost(request: CapacityRequestDocument, ticketTypeName: string): Promise<void> {
    const [user, event] = await Promise.all([
      this.userModel.findById(request.hostId, { email: 1 }).lean().exec(),
      this.eventModel.findById(request.eventId, { title: 1 }).lean().exec(),
    ]);
    if (!user?.email) return;
    await this.notifications.queue({
      channel: NotificationChannel.Email,
      to: user.email,
      userId: request.hostId,
      template: NotificationTemplate.CapacityDecision,
      variables: {
        status: request.status,
        eventTitle: event?.title ?? '',
        ticketTypeName,
        approvedCapacity: request.approvedCapacity,
        note: request.decisionNote,
        dashboardUrl: `${this.config.get('frontendUrl', { infer: true })}/dashboard`,
      },
      dedupeKey: `capacity-decision:${request.id}`,
    });
  }
}

@ApiTags('Host - Capacity requests')
@Roles(Role.Host)
@Controller('host')
export class HostCapacityRequestsController {
  constructor(private readonly requests: CapacityRequestsService) {}

  @Post('events/:eventId/ticket-types/:ticketTypeId/capacity-requests')
  @ApiOperation({ summary: 'Request more capacity for a ticket type' })
  @ApiEnvelope(CapacityRequestDto, { status: HttpStatus.CREATED })
  @ApiErrors(HttpStatus.CONFLICT, HttpStatus.UNPROCESSABLE_ENTITY, HttpStatus.NOT_FOUND)
  async create(
    @CurrentUser() user: AuthUser,
    @Param('eventId', ParseObjectIdPipe) eventId: string,
    @Param('ticketTypeId', ParseObjectIdPipe) ticketTypeId: string,
    @Body() dto: CreateCapacityRequestDto,
  ): Promise<ApiResult<CapacityRequestDto>> {
    const [presented] = await this.requests.present([await this.requests.create(user.id, eventId, ticketTypeId, dto)], false);
    return new ApiResult(presented, 'Capacity request submitted');
  }

  @Get('capacity-requests')
  @ApiOperation({ summary: 'My capacity requests and their status' })
  @ApiEnvelope(CapacityRequestDto, { paginated: true })
  async list(@CurrentUser() user: AuthUser, @Query() query: CapacityRequestQueryDto): Promise<ApiResult<CapacityRequestDto[]>> {
    const { items, meta } = await this.requests.list(
      { hostId: new Types.ObjectId(user.id), ...(query.status ? { status: query.status } : {}) },
      query.page,
      query.limit,
      false,
    );
    return ApiResult.paginated(items, meta);
  }
}

@ApiTags('Admin - Capacity requests')
@Controller('admin/capacity-requests')
export class AdminCapacityRequestsController {
  constructor(private readonly requests: CapacityRequestsService) {}

  @AdminPermissions(Permission.CapacityReview)
  @Get()
  @ApiOperation({ summary: 'Capacity request queue (with host history)' })
  @ApiEnvelope(CapacityRequestDto, { paginated: true })
  async list(@Query() query: CapacityRequestQueryDto): Promise<ApiResult<CapacityRequestDto[]>> {
    const { items, meta } = await this.requests.list({ status: query.status ?? CapacityRequestStatus.Pending }, query.page, query.limit, true);
    return ApiResult.paginated(items, meta);
  }

  @AdminPermissions(Permission.CapacityReview)
  @Post(':requestId/decision')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve, approve a different amount, or reject' })
  @ApiEnvelope(CapacityRequestDto)
  @ApiErrors(HttpStatus.CONFLICT, HttpStatus.UNPROCESSABLE_ENTITY)
  async decide(@CurrentUser() user: AuthUser, @Param('requestId', ParseObjectIdPipe) requestId: string, @Body() dto: CapacityDecisionDto): Promise<CapacityRequestDto> {
    const [presented] = await this.requests.present([await this.requests.decide(requestId, user.id, dto)], true);
    return presented;
  }
}

@Global()
@Module({
  controllers: [HostCapacityRequestsController, AdminCapacityRequestsController],
  providers: [CapacityRequestsService],
  exports: [CapacityRequestsService],
})
export class CapacityRequestsModule {}
