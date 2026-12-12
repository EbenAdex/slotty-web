import { Body, Controller, Get, Global, HttpCode, HttpStatus, Injectable, Logger, Module, Param, Post, Query } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDate, IsIn, IsInt, IsOptional, IsString, Length, MaxLength, Min } from 'class-validator';
import { Model, Types } from 'mongoose';
import { Permission, SUPER_ADMIN_ROLE } from '../../common/constants/permissions';
import { ApiEnvelope, ApiErrors } from '../../common/decorators/api-envelope.decorator';
import { AdminPermissions, CurrentUser } from '../../common/decorators/auth.decorators';
import { ApiResult } from '../../common/dto/api-response';
import { buildPaginationMeta, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { NotificationChannel } from '../../common/enums';
import { AppException, ErrorCode } from '../../common/exceptions/app.exception';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { AdminUser } from '../admin/schemas/admin.schemas';
import { AuditAction } from '../audit-logs/audit-actions';
import { AuditLogService } from '../audit-logs/audit-log.service';
import { ActorType } from '../audit-logs/schemas/audit-log.schema';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationTemplate } from '../notifications/templates';
import { User } from '../users/schemas/user.schema';

import { BREACH_SEVERITIES as SEVERITIES, BreachSeverity as Severity, DataBreach, DataBreachDocument, NDPC_DEADLINE_HOURS } from './breach.schema';
export { NDPC_DEADLINE_HOURS };

// ---- DTOs -------------------------------------------------------------------------

export class CreateBreachDto {
  @ApiProperty({ example: 'Order export emailed to the wrong recipient' }) @IsString() @Length(5, 200) title!: string;
  @ApiProperty({ enum: SEVERITIES }) @IsIn(SEVERITIES) severity!: Severity;
  @ApiProperty({ example: 120 }) @IsInt() @Min(0) affectedUsersCount!: number;
  @ApiProperty({ description: 'When Slotty became aware of the breach (starts the 72-hour NDPC clock)' }) @Type(() => Date) @IsDate() detectedAt!: Date;
  @ApiProperty({ description: 'What happened, which data, likely consequences, measures taken' }) @IsString() @Length(20, 5000) summary!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) note?: string;
}

export class BreachNoteDto {
  @ApiProperty() @IsString() @Length(3, 2000) note!: string;
}

export class NdpcNotifiedDto {
  @ApiPropertyOptional({ description: 'When the NDPC was notified (default: now)' }) @IsOptional() @Type(() => Date) @IsDate() reportedAt?: Date;
  @ApiPropertyOptional({ example: 'NDPC/BR/2026/0042' }) @IsOptional() @IsString() @MaxLength(200) reference?: string;
  @ApiProperty() @IsString() @Length(3, 2000) note!: string;
}

export class CloseBreachDto {
  @ApiProperty({ description: 'How the breach was resolved' }) @IsString() @Length(5, 2000) note!: string;
  @ApiPropertyOptional({ description: 'Required to close without NDPC notification: why notification was not required (e.g. no risk to data subjects)' })
  @IsOptional() @IsString() @Length(20, 2000)
  ndpcNotRequiredReason?: string;
}

export class BreachQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ['OPEN', 'CLOSED'] }) @IsOptional() @IsIn(['OPEN', 'CLOSED']) status?: 'OPEN' | 'CLOSED';
}

export class BreachNoteResponseDto {
  @ApiProperty() note!: string;
  @ApiProperty() by!: string;
  @ApiProperty() at!: Date;
}

export class BreachDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ enum: SEVERITIES }) severity!: Severity;
  @ApiProperty() affectedUsersCount!: number;
  @ApiProperty() detectedAt!: Date;
  @ApiProperty() summary!: string;
  @ApiProperty({ enum: ['OPEN', 'CLOSED'] }) status!: string;
  @ApiProperty() ndpcReported!: boolean;
  @ApiPropertyOptional({ type: Date, nullable: true }) ndpcReportedAt!: Date | null;
  @ApiPropertyOptional({ type: String, nullable: true }) ndpcReference!: string | null;
  @ApiProperty({ description: 'detectedAt + 72 hours' }) ndpcDeadline!: Date;
  @ApiProperty({ description: 'NDPC not yet notified and the deadline has passed' }) ndpcOverdue!: boolean;
  @ApiPropertyOptional({ type: Number, nullable: true, description: 'Hours left to notify the NDPC (negative when overdue; null once notified)' })
  hoursToNdpcDeadline!: number | null;
  @ApiPropertyOptional({ type: String, nullable: true }) ndpcNotRequiredReason!: string | null;
  @ApiPropertyOptional({ type: String, nullable: true, description: 'Latest note' }) note!: string | null;
  @ApiProperty({ type: [BreachNoteResponseDto] }) notes!: BreachNoteResponseDto[];
  @ApiPropertyOptional({ type: Date, nullable: true }) closedAt!: Date | null;
  @ApiProperty() createdAt!: Date;
}

// ---- Service ----------------------------------------------------------------------

@Injectable()
export class BreachesService {
  private readonly logger = new Logger(BreachesService.name);

  constructor(
    @InjectModel(DataBreach.name) private readonly breachModel: Model<DataBreach>,
    @InjectModel(AdminUser.name) private readonly adminModel: Model<AdminUser>,
    @InjectModel(User.name) private readonly userModel: Model<User>,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditLogService,
  ) {}

  async create(dto: CreateBreachDto, admin: AuthUser): Promise<BreachDto> {
    if (dto.detectedAt.getTime() > Date.now() + 5 * 60_000) throw AppException.badRequest(ErrorCode.ValidationFailed, 'detectedAt cannot be in the future');
    const now = new Date();
    const breach = await this.breachModel.create({
      title: dto.title.trim(),
      summary: dto.summary.trim(),
      severity: dto.severity,
      affectedUsersCount: dto.affectedUsersCount,
      detectedAt: dto.detectedAt,
      ndpcDeadline: new Date(dto.detectedAt.getTime() + NDPC_DEADLINE_HOURS * 3600_000),
      recordedBy: new Types.ObjectId(admin.id),
      notes: dto.note ? [{ note: dto.note, by: new Types.ObjectId(admin.id), at: now }] : [],
    });
    await this.audit.record({
      actorId: admin.id,
      actorType: ActorType.Admin,
      action: AuditAction.BreachRecorded,
      targetType: 'DataBreach',
      targetId: breach.id,
      after: { title: breach.title, severity: breach.severity, affectedUsersCount: breach.affectedUsersCount, detectedAt: breach.detectedAt },
    });
    await this.alertSuperAdmins(breach).catch((error: unknown) => this.logger.error({ msg: 'Breach alert email failed', error: (error as Error).message }));
    return this.toDto(breach);
  }

  async list(query: BreachQueryDto): Promise<ApiResult<BreachDto[]>> {
    const filter = query.status ? { status: query.status } : {};
    const [items, total] = await Promise.all([
      // Open breaches first, nearest NDPC deadline first.
      this.breachModel.find(filter).sort({ status: -1, ndpcReported: 1, ndpcDeadline: 1, _id: -1 }).skip(query.skip).limit(query.limit).exec(),
      this.breachModel.countDocuments(filter),
    ]);
    return ApiResult.paginated(items.map((b) => this.toDto(b)), buildPaginationMeta(query.page, query.limit, total));
  }

  async addNote(id: string, admin: AuthUser, note: string): Promise<BreachDto> {
    const breach = await this.breachModel.findByIdAndUpdate(id, { $push: { notes: { note, by: new Types.ObjectId(admin.id), at: new Date() } } }, { new: true }).exec();
    if (!breach) throw AppException.notFound('Breach');
    await this.audit.record({ actorId: admin.id, actorType: ActorType.Admin, action: AuditAction.BreachNoteAdded, targetType: 'DataBreach', targetId: id, metadata: { note } });
    return this.toDto(breach);
  }

  async markNdpcNotified(id: string, admin: AuthUser, dto: NdpcNotifiedDto): Promise<BreachDto> {
    const reportedAt = dto.reportedAt ?? new Date();
    if (reportedAt.getTime() > Date.now() + 5 * 60_000) throw AppException.badRequest(ErrorCode.ValidationFailed, 'reportedAt cannot be in the future');
    const breach = await this.breachModel
      .findOneAndUpdate(
        { _id: id, ndpcReported: false },
        {
          $set: { ndpcReported: true, ndpcReportedAt: reportedAt, ndpcReference: dto.reference ?? null },
          $push: { notes: { note: dto.note, by: new Types.ObjectId(admin.id), at: new Date() } },
        },
        { new: true },
      )
      .exec();
    if (!breach) {
      if (!(await this.breachModel.exists({ _id: id }))) throw AppException.notFound('Breach');
      throw AppException.conflict(ErrorCode.Conflict, 'NDPC notification is already recorded for this breach');
    }
    await this.audit.record({
      actorId: admin.id,
      actorType: ActorType.Admin,
      action: AuditAction.BreachNdpcNotified,
      targetType: 'DataBreach',
      targetId: id,
      after: { ndpcReportedAt: reportedAt, reference: dto.reference ?? null, withinDeadline: reportedAt <= breach.ndpcDeadline },
    });
    return this.toDto(breach);
  }

  async close(id: string, admin: AuthUser, dto: CloseBreachDto): Promise<BreachDto> {
    const current = await this.breachModel.findById(id).exec();
    if (!current) throw AppException.notFound('Breach');
    if (current.status === 'CLOSED') throw AppException.conflict(ErrorCode.Conflict, 'Breach is already closed');
    if (!current.ndpcReported && !dto.ndpcNotRequiredReason) {
      throw AppException.unprocessable(ErrorCode.ValidationFailed, 'Record the NDPC notification first, or explain why notification was not required (ndpcNotRequiredReason)');
    }
    const breach = await this.breachModel
      .findOneAndUpdate(
        { _id: id, status: 'OPEN' },
        {
          $set: { status: 'CLOSED', closedAt: new Date(), ...(current.ndpcReported ? {} : { ndpcNotRequiredReason: dto.ndpcNotRequiredReason }) },
          $push: { notes: { note: dto.note, by: new Types.ObjectId(admin.id), at: new Date() } },
        },
        { new: true },
      )
      .exec();
    if (!breach) throw AppException.conflict(ErrorCode.Conflict, 'Breach is already closed');
    await this.audit.record({
      actorId: admin.id,
      actorType: ActorType.Admin,
      action: AuditAction.BreachClosed,
      targetType: 'DataBreach',
      targetId: id,
      after: { ndpcReported: breach.ndpcReported, ndpcNotRequiredReason: breach.ndpcNotRequiredReason ?? null },
      metadata: { note: dto.note },
    });
    return this.toDto(breach);
  }

  /** Open breaches the NDPC has not been told about yet (dashboard). */
  countAwaitingNdpc(): Promise<number> {
    return this.breachModel.countDocuments({ status: 'OPEN', ndpcReported: false, ndpcNotRequiredReason: null });
  }

  private async alertSuperAdmins(breach: DataBreachDocument): Promise<void> {
    const admins = await this.adminModel.find({ roleKeys: SUPER_ADMIN_ROLE, isActive: true }, { userId: 1 }).lean().exec();
    const users = await this.userModel.find({ _id: { $in: admins.map((a) => a.userId) }, email: { $type: 'string' } }, { email: 1 }).lean().exec();
    for (const user of users) {
      await this.notifications.queue({
        channel: NotificationChannel.Email,
        to: user.email!,
        userId: user._id,
        template: NotificationTemplate.BreachAlert,
        variables: { title: breach.title, severity: breach.severity, affectedUsersCount: breach.affectedUsersCount, detectedAt: breach.detectedAt, ndpcDeadline: breach.ndpcDeadline },
        dedupeKey: `breach:${breach.id}:${String(user._id)}`,
      });
    }
  }

  private toDto(b: DataBreachDocument): BreachDto {
    const now = Date.now();
    const hours = b.ndpcReported ? null : Math.round(((b.ndpcDeadline.getTime() - now) / 3600_000) * 10) / 10;
    return {
      id: b.id,
      title: b.title,
      severity: b.severity,
      affectedUsersCount: b.affectedUsersCount,
      detectedAt: b.detectedAt,
      summary: b.summary,
      status: b.status,
      ndpcReported: b.ndpcReported,
      ndpcReportedAt: b.ndpcReportedAt ?? null,
      ndpcReference: b.ndpcReference ?? null,
      ndpcDeadline: b.ndpcDeadline,
      ndpcOverdue: !b.ndpcReported && !b.ndpcNotRequiredReason && b.ndpcDeadline.getTime() < now,
      hoursToNdpcDeadline: hours,
      ndpcNotRequiredReason: b.ndpcNotRequiredReason ?? null,
      note: b.notes.length ? b.notes[b.notes.length - 1].note : null,
      notes: b.notes.map((n) => ({ note: n.note, by: String(n.by), at: n.at })),
      closedAt: b.closedAt ?? null,
      createdAt: b.createdAt,
    };
  }
}

// ---- Controller -------------------------------------------------------------------

@ApiTags('Admin - Compliance')
@Controller('admin/privacy/breaches')
export class AdminBreachesController {
  constructor(private readonly breaches: BreachesService) {}

  @AdminPermissions(Permission.BreachesManage)
  @Get()
  @ApiOperation({ summary: 'Data-breach register (open first, nearest NDPC deadline first)' })
  @ApiEnvelope(BreachDto, { paginated: true })
  list(@Query() query: BreachQueryDto): Promise<ApiResult<BreachDto[]>> {
    return this.breaches.list(query);
  }

  @AdminPermissions(Permission.BreachesManage)
  @Post()
  @ApiOperation({ summary: 'Record a personal data breach', description: 'Starts the 72-hour NDPC clock from detectedAt and emails every super admin.' })
  @ApiEnvelope(BreachDto, { status: HttpStatus.CREATED })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateBreachDto): Promise<BreachDto> {
    return this.breaches.create(dto, user);
  }

  @AdminPermissions(Permission.BreachesManage)
  @Post(':id/notes')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Append a note (breach records are never edited)' })
  @ApiEnvelope(BreachDto)
  @ApiErrors(HttpStatus.NOT_FOUND)
  note(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: BreachNoteDto): Promise<BreachDto> {
    return this.breaches.addNote(id, user, dto.note);
  }

  @AdminPermissions(Permission.BreachesManage)
  @Post(':id/ndpc-notified')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Record that the NDPC was notified' })
  @ApiEnvelope(BreachDto)
  @ApiErrors(HttpStatus.CONFLICT, HttpStatus.NOT_FOUND)
  ndpcNotified(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: NdpcNotifiedDto): Promise<BreachDto> {
    return this.breaches.markNdpcNotified(id, user, dto);
  }

  @AdminPermissions(Permission.BreachesManage)
  @Post(':id/close')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Close a breach', description: 'Requires the NDPC notification to be recorded, or ndpcNotRequiredReason.' })
  @ApiEnvelope(BreachDto)
  @ApiErrors(HttpStatus.CONFLICT, HttpStatus.NOT_FOUND, HttpStatus.UNPROCESSABLE_ENTITY)
  close(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: CloseBreachDto): Promise<BreachDto> {
    return this.breaches.close(id, user, dto);
  }
}

@Global()
@Module({ controllers: [AdminBreachesController], providers: [BreachesService], exports: [BreachesService] })
export class BreachesModule {}
