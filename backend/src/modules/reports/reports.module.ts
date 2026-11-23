import { Body, Controller, Get, HttpCode, HttpStatus, Injectable, Module, Param, Post, Query, Req } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsEmail, IsEnum, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import type { Request } from 'express';
import { Model, Types } from 'mongoose';
import { Permission } from '../../common/constants/permissions';
import { ApiEnvelope, ApiErrors } from '../../common/decorators/api-envelope.decorator';
import { AdminPermissions, CurrentUser, MaybeCurrentUser, OptionalAuth } from '../../common/decorators/auth.decorators';
import { ApiResult } from '../../common/dto/api-response';
import { buildPaginationMeta, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { PUBLIC_EVENT_STATUSES, ReportReason, ReportStatus } from '../../common/enums';
import { AppException, ErrorCode } from '../../common/exceptions/app.exception';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { hmacSha256 } from '../../common/utils/crypto.util';
import { AppConfig } from '../../config/configuration';
import { AuditAction } from '../audit-logs/audit-actions';
import { AuditLogService } from '../audit-logs/audit-log.service';
import { ActorType } from '../audit-logs/schemas/audit-log.schema';
import { Event } from '../events/schemas/event.schema';
import { ReportedEvent, ReportedEventDocument } from './schemas/reported-event.schema';

export class ReportEventDto {
  @ApiProperty({ enum: ReportReason }) @IsEnum(ReportReason) reason!: ReportReason;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) details?: string;
  @ApiPropertyOptional({ description: 'Contact email for guests' }) @IsOptional() @IsEmail() reporterEmail?: string;
}

export class ResolveReportDto {
  @ApiProperty({ enum: [ReportStatus.Reviewing, ReportStatus.ActionTaken, ReportStatus.Dismissed] })
  @IsIn([ReportStatus.Reviewing, ReportStatus.ActionTaken, ReportStatus.Dismissed])
  status!: ReportStatus;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class ReportQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ReportStatus }) @IsOptional() @IsEnum(ReportStatus) status?: ReportStatus;
}

export class ReportDto {
  @ApiProperty() id!: string;
  @ApiProperty() eventId!: string;
  @ApiPropertyOptional() eventTitle?: string;
  @ApiProperty({ enum: ReportReason }) reason!: ReportReason;
  @ApiPropertyOptional() details?: string;
  @ApiProperty({ enum: ReportStatus }) status!: ReportStatus;
  @ApiPropertyOptional({ nullable: true }) resolutionNote?: string | null;
  @ApiProperty() createdAt!: Date;
}

@Injectable()
export class ReportsService {
  constructor(
    @InjectModel(ReportedEvent.name) private readonly reportModel: Model<ReportedEvent>,
    @InjectModel(Event.name) private readonly eventModel: Model<Event>,
    private readonly audit: AuditLogService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  async create(eventId: string, dto: ReportEventDto, user: AuthUser | undefined, ip: string | undefined): Promise<void> {
    const event = await this.eventModel.exists({ _id: eventId, status: { $in: PUBLIC_EVENT_STATUSES } });
    if (!event) throw AppException.notFound('Event');
    // Salted hash, so repeat reports from one IP can be limited without storing the IP.
    const ipHash = ip ? hmacSha256(this.config.get('security', { infer: true }).otpPepper, `report|${ip}`) : undefined;
    if (ipHash) {
      const recent = await this.reportModel.countDocuments({ eventId: new Types.ObjectId(eventId), reporterIpHash: ipHash, createdAt: { $gte: new Date(Date.now() - 86_400_000) } });
      if (recent >= 2) return; // silently accept: avoid giving abusers feedback
    }
    await this.reportModel.create({
      eventId: new Types.ObjectId(eventId),
      reporterUserId: user ? new Types.ObjectId(user.id) : null,
      reporterEmail: user ? null : dto.reporterEmail?.toLowerCase() ?? null,
      reason: dto.reason,
      details: dto.details,
      reporterIpHash: ipHash,
    });
  }

  async list(query: ReportQueryDto): Promise<{ items: ReportDto[]; total: number }> {
    const filter = query.status ? { status: query.status } : { status: { $in: [ReportStatus.Open, ReportStatus.Reviewing] } };
    const [reports, total] = await Promise.all([
      this.reportModel.find(filter).sort({ createdAt: 1 }).skip(query.skip).limit(query.limit).exec(),
      this.reportModel.countDocuments(filter),
    ]);
    return { items: await this.present(reports), total };
  }

  async resolve(reportId: string, adminId: string, dto: ResolveReportDto): Promise<ReportDto> {
    const report = await this.reportModel
      .findByIdAndUpdate(reportId, { $set: { status: dto.status, resolutionNote: dto.note ?? null, handledBy: new Types.ObjectId(adminId) } }, { new: true })
      .exec();
    if (!report) throw AppException.notFound('Report');
    await this.audit.record({ actorId: adminId, actorType: ActorType.Admin, action: AuditAction.ReportResolved, targetType: 'ReportedEvent', targetId: reportId, after: { status: dto.status, note: dto.note } });
    const [presented] = await this.present([report]);
    return presented;
  }

  private async present(reports: ReportedEventDocument[]): Promise<ReportDto[]> {
    const events = await this.eventModel.find({ _id: { $in: reports.map((r) => r.eventId) } }, { title: 1 }).lean().exec();
    const titles = new Map(events.map((e) => [String(e._id), e.title]));
    return reports.map((r) => ({
      id: r.id,
      eventId: String(r.eventId),
      eventTitle: titles.get(String(r.eventId)),
      reason: r.reason,
      details: r.details,
      status: r.status,
      resolutionNote: r.resolutionNote,
      createdAt: r.createdAt,
    }));
  }
}

@ApiTags('Events (public)')
@Controller('events')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @OptionalAuth()
  @Throttle({ default: { limit: 5, ttl: 3_600_000 } })
  @Post(':eventId/reports')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Report this event' })
  @ApiEnvelope(null, { status: HttpStatus.ACCEPTED })
  @ApiErrors(HttpStatus.NOT_FOUND, HttpStatus.TOO_MANY_REQUESTS)
  async report(
    @Param('eventId', ParseObjectIdPipe) eventId: string,
    @Body() dto: ReportEventDto,
    @MaybeCurrentUser() user: AuthUser | undefined,
    @Req() req: Request,
  ): Promise<ApiResult<null>> {
    if (!user && !dto.reporterEmail) throw AppException.badRequest(ErrorCode.ValidationFailed, 'Please add an email so we can follow up');
    await this.reports.create(eventId, dto, user, req.ip);
    return new ApiResult(null, 'Thank you. Our team will review this event.');
  }
}

@ApiTags('Admin - Events')
@Controller('admin/reports')
export class AdminReportsController {
  constructor(private readonly reports: ReportsService) {}

  @AdminPermissions(Permission.ReportsManage)
  @Get()
  @ApiOperation({ summary: 'Reported events (open and reviewing by default)' })
  @ApiEnvelope(ReportDto, { paginated: true })
  async list(@Query() query: ReportQueryDto): Promise<ApiResult<ReportDto[]>> {
    const { items, total } = await this.reports.list(query);
    return ApiResult.paginated(items, buildPaginationMeta(query.page, query.limit, total));
  }

  @AdminPermissions(Permission.ReportsManage)
  @Post(':reportId/resolve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update a report (suspend the event separately if needed)' })
  @ApiEnvelope(ReportDto)
  resolve(@CurrentUser() user: AuthUser, @Param('reportId', ParseObjectIdPipe) reportId: string, @Body() dto: ResolveReportDto): Promise<ReportDto> {
    return this.reports.resolve(reportId, user.id, dto);
  }
}

@Module({ controllers: [ReportsController, AdminReportsController], providers: [ReportsService] })
export class ReportsModule {}
