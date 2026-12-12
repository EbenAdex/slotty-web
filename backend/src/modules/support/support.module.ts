import { Body, Controller, Get, Global, HttpCode, HttpStatus, Injectable, Logger, Module, Param, Post, Query } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsEmail, IsIn, IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';
import { ClientSession, FilterQuery, Model, mongo, Types } from 'mongoose';
import { Permission } from '../../common/constants/permissions';
import { ApiEnvelope, ApiErrors } from '../../common/decorators/api-envelope.decorator';
import { AdminPermissions, CurrentUser, MaybeCurrentUser, OptionalAuth } from '../../common/decorators/auth.decorators';
import { AdminNoteDto } from '../../common/dto/admin-note.dto';
import { ApiResult } from '../../common/dto/api-response';
import { buildPaginationMeta, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { NotificationChannel } from '../../common/enums';
import { AppException, ErrorCode } from '../../common/exceptions/app.exception';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { randomReadableCode } from '../../common/utils/crypto.util';
import { normalizeEmail } from '../../common/utils/identity.util';
import { AuditAction } from '../audit-logs/audit-actions';
import { AuditLogService } from '../audit-logs/audit-log.service';
import { ActorType } from '../audit-logs/schemas/audit-log.schema';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationTemplate } from '../notifications/templates';

import { MAX_MESSAGES_PER_EMAIL_PER_DAY, SUPPORT_CATEGORIES, SUPPORT_STATUSES, SUPPORT_TYPES, SupportStatus, SupportTicket, SupportTicketDocument, SupportType } from './support-ticket.schema';

// ---- DTOs -------------------------------------------------------------------------

export class CreateSupportMessageDto {
  @ApiProperty({ enum: SUPPORT_TYPES, description: 'COMPLAINT for a problem with an order, event or host; CONTACT for anything else' })
  @IsIn(SUPPORT_TYPES)
  type!: SupportType;
  @ApiProperty({ enum: SUPPORT_CATEGORIES }) @IsIn(SUPPORT_CATEGORIES) category!: string;
  @ApiProperty({ example: 'Charged twice for one ticket' }) @IsString() @Length(3, 150) subject!: string;
  @ApiProperty() @IsString() @Length(10, 5000) details!: string;
  @ApiProperty({ example: 'Ada Obi' }) @IsString() @Length(2, 120) name!: string;
  @ApiProperty({ example: 'ada@example.com' }) @IsEmail() @MaxLength(254) email!: string;
  @ApiPropertyOptional({ example: 'SLT-7K3M9QX2AB' }) @IsOptional() @Matches(/^SLT-[2-9A-HJ-NP-Z]{10}$/i) orderReference?: string;
  @ApiPropertyOptional({ description: 'Leave empty. Hidden form field used to filter out bots.' }) @IsOptional() @IsString() @MaxLength(200) website?: string;
}

export class SupportReceiptDto {
  @ApiProperty({ example: 'SUP-7K3M9QX2' }) reference!: string;
}

export class SupportQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: SUPPORT_STATUSES }) @IsOptional() @IsIn(SUPPORT_STATUSES) status?: SupportStatus;
  @ApiPropertyOptional({ description: 'Exact reference (SUP-...), order reference or reporter email' }) @IsOptional() @IsString() @MaxLength(254) search?: string;
}

export class SupportRespondDto {
  @ApiProperty({ description: 'Sent to the reporter by email and kept on the ticket' }) @IsString() @Length(2, 5000) message!: string;
}

export class SupportAcknowledgeDto {
  @ApiPropertyOptional({ description: 'Optional first reply; if given it is emailed to the reporter' }) @IsOptional() @IsString() @Length(2, 5000) message?: string;
}

export class SupportResponseDto {
  @ApiProperty() message!: string;
  @ApiProperty() by!: string;
  @ApiProperty() at!: Date;
}

export class SupportTicketDto {
  @ApiProperty() id!: string;
  @ApiProperty() reference!: string;
  @ApiProperty({ enum: SUPPORT_TYPES }) type!: string;
  @ApiProperty({ enum: SUPPORT_CATEGORIES }) category!: string;
  @ApiProperty() subject!: string;
  @ApiProperty() details!: string;
  @ApiProperty() reporterName!: string;
  @ApiProperty() reporterEmail!: string;
  @ApiPropertyOptional({ type: String, nullable: true }) orderReference!: string | null;
  @ApiProperty({ enum: SUPPORT_STATUSES }) status!: string;
  @ApiPropertyOptional({ type: Date, nullable: true }) acknowledgedAt!: Date | null;
  @ApiPropertyOptional({ type: Date, nullable: true }) resolvedAt!: Date | null;
  @ApiPropertyOptional({ type: String, nullable: true }) resolutionNote!: string | null;
  @ApiProperty({ type: [SupportResponseDto] }) responses!: SupportResponseDto[];
  @ApiProperty() createdAt!: Date;
}

const toDto = (t: SupportTicketDocument): SupportTicketDto => ({
  id: t.id,
  reference: t.reference,
  type: t.type,
  category: t.category,
  subject: t.subject,
  details: t.details,
  reporterName: t.reporterName,
  reporterEmail: t.reporterEmail,
  orderReference: t.orderReference ?? null,
  status: t.status,
  acknowledgedAt: t.acknowledgedAt ?? null,
  resolvedAt: t.resolvedAt ?? null,
  resolutionNote: t.resolutionNote ?? null,
  responses: t.responses.map((r) => ({ message: r.message, by: String(r.by), at: r.at })),
  createdAt: t.createdAt,
});

// ---- Service ----------------------------------------------------------------------

@Injectable()
export class SupportService {
  private readonly logger = new Logger(SupportService.name);

  constructor(
    @InjectModel(SupportTicket.name) private readonly ticketModel: Model<SupportTicket>,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditLogService,
  ) {}

  async create(dto: CreateSupportMessageDto, user: AuthUser | undefined): Promise<SupportReceiptDto> {
    // Bots fill hidden fields: answer like a success, store nothing.
    if (dto.website) return { reference: `SUP-${randomReadableCode(8)}` };
    const email = normalizeEmail(dto.email);
    const recent = await this.ticketModel.countDocuments({ reporterEmail: email, createdAt: { $gte: new Date(Date.now() - 86_400_000) } });
    if (recent >= MAX_MESSAGES_PER_EMAIL_PER_DAY) {
      throw new AppException(ErrorCode.RateLimited, 'You have sent several messages today. We will reply to those first.', HttpStatus.TOO_MANY_REQUESTS);
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const ticket = await this.ticketModel.create({
          reference: `SUP-${randomReadableCode(8)}`,
          type: dto.type,
          category: dto.category,
          subject: dto.subject.trim(),
          details: dto.details.trim(),
          reporterName: dto.name.trim(),
          reporterEmail: email,
          reporterUserId: user ? new Types.ObjectId(user.id) : null,
          orderReference: dto.orderReference?.toUpperCase() ?? null,
        });
        await this.notifications.queue({
          channel: NotificationChannel.Email,
          to: email,
          userId: user?.id,
          template: NotificationTemplate.SupportReceived,
          variables: { name: ticket.reporterName, reference: ticket.reference, subject: ticket.subject },
          dedupeKey: `support:${ticket.id}:received`,
        });
        return { reference: ticket.reference };
      } catch (error) {
        if (!(error instanceof mongo.MongoServerError && error.code === 11000)) throw error;
      }
    }
    throw new AppException(ErrorCode.InternalError, 'Could not save your message. Please try again.', HttpStatus.SERVICE_UNAVAILABLE);
  }

  async list(type: SupportType, query: SupportQueryDto): Promise<ApiResult<SupportTicketDto[]>> {
    const filter: FilterQuery<SupportTicket> = { type, ...(query.status ? { status: query.status } : {}) };
    if (query.search) {
      const term = query.search.trim();
      if (/^SUP-/i.test(term)) filter.reference = term.toUpperCase();
      else if (/^SLT-/i.test(term)) filter.orderReference = term.toUpperCase();
      else filter.reporterEmail = normalizeEmail(term);
    }
    // Unhandled first, oldest first within NEW, so nothing waits forever.
    const sort: Record<string, 1 | -1> = query.status === 'NEW' ? { createdAt: 1 } : { createdAt: query.order === 'asc' ? 1 : -1 };
    const [items, total] = await Promise.all([
      this.ticketModel.find(filter).sort(sort).skip(query.skip).limit(query.limit).exec(),
      this.ticketModel.countDocuments(filter),
    ]);
    return ApiResult.paginated(items.map(toDto), buildPaginationMeta(query.page, query.limit, total));
  }

  async acknowledge(type: SupportType, id: string, admin: AuthUser, message?: string): Promise<SupportTicketDto> {
    const ticket = await this.ticketModel
      .findOneAndUpdate(
        { _id: id, type, status: 'NEW' },
        {
          $set: { status: 'ACKNOWLEDGED', acknowledgedAt: new Date(), acknowledgedBy: new Types.ObjectId(admin.id) },
          ...(message ? { $push: { responses: { message, by: new Types.ObjectId(admin.id), at: new Date() } } } : {}),
        },
        { new: true },
      )
      .exec();
    if (!ticket) throw await this.missing(type, id, 'Only new messages can be acknowledged');
    if (message) await this.emailReply(ticket, message);
    await this.record(admin, AuditAction.SupportAcknowledged, ticket, { replied: !!message });
    return toDto(ticket);
  }

  async respond(type: SupportType, id: string, admin: AuthUser, message: string): Promise<SupportTicketDto> {
    const now = new Date();
    const ticket = await this.ticketModel
      .findOneAndUpdate(
        { _id: id, type, status: { $ne: 'RESOLVED' } },
        [
          {
            $set: {
              responses: { $concatArrays: ['$responses', [{ message, by: new Types.ObjectId(admin.id), at: now }]] },
              // A reply also acknowledges a new message.
              status: { $cond: [{ $eq: ['$status', 'NEW'] }, 'ACKNOWLEDGED', '$status'] },
              acknowledgedAt: { $ifNull: ['$acknowledgedAt', now] },
              acknowledgedBy: { $ifNull: ['$acknowledgedBy', new Types.ObjectId(admin.id)] },
            },
          },
        ],
        { new: true },
      )
      .exec();
    if (!ticket) throw await this.missing(type, id, 'This message is resolved; it can no longer be answered here');
    await this.emailReply(ticket, message);
    await this.record(admin, AuditAction.SupportResponded, ticket, {});
    return toDto(ticket);
  }

  async resolve(type: SupportType, id: string, admin: AuthUser, note: string): Promise<SupportTicketDto> {
    const ticket = await this.ticketModel
      .findOneAndUpdate(
        { _id: id, type, status: { $ne: 'RESOLVED' } },
        { $set: { status: 'RESOLVED', resolvedAt: new Date(), resolvedBy: new Types.ObjectId(admin.id), resolutionNote: note } },
        { new: true },
      )
      .exec();
    if (!ticket) throw await this.missing(type, id, 'This message is already resolved');
    await this.notifications.queue({
      channel: NotificationChannel.Email,
      to: ticket.reporterEmail,
      userId: ticket.reporterUserId ?? undefined,
      template: NotificationTemplate.SupportResolved,
      variables: { reference: ticket.reference, subject: ticket.subject, note },
      dedupeKey: `support:${ticket.id}:resolved`,
    });
    await this.record(admin, AuditAction.SupportResolved, ticket, { note });
    return toDto(ticket);
  }

  /** New, unanswered messages per type (dashboard). */
  async countNew(): Promise<{ complaints: number; contactMessages: number }> {
    const [complaints, contactMessages] = await Promise.all([
      this.ticketModel.countDocuments({ type: 'COMPLAINT', status: 'NEW' }),
      this.ticketModel.countDocuments({ type: 'CONTACT', status: 'NEW' }),
    ]);
    return { complaints, contactMessages };
  }

  /** Right of access: messages a person sent. */
  forExport(userId: Types.ObjectId, email: string | null | undefined) {
    return this.ticketModel.find({ $or: [{ reporterUserId: userId }, ...(email ? [{ reporterEmail: normalizeEmail(email) }] : [])] }).lean().exec();
  }

  /** Right to erasure: keeps the case record (status, dates), removes who and what. */
  async eraseFor(userId: Types.ObjectId, email: string | null | undefined, session?: ClientSession): Promise<void> {
    await this.ticketModel.updateMany(
      { $or: [{ reporterUserId: userId }, ...(email ? [{ reporterEmail: normalizeEmail(email) }] : [])] },
      { $set: { reporterName: 'Deleted user', reporterEmail: 'erased@deleted.invalid', reporterUserId: null, subject: '[erased]', details: '[erased]', responses: [] } },
      { session },
    );
  }

  private async emailReply(ticket: SupportTicketDocument, message: string): Promise<void> {
    await this.notifications.queue({
      channel: NotificationChannel.Email,
      to: ticket.reporterEmail,
      userId: ticket.reporterUserId ?? undefined,
      template: NotificationTemplate.SupportReply,
      variables: { reference: ticket.reference, subject: ticket.subject, message },
    });
  }

  private async record(admin: AuthUser, action: string, ticket: SupportTicketDocument, metadata: Record<string, unknown>): Promise<void> {
    await this.audit.record({ actorId: admin.id, actorType: ActorType.Admin, action, targetType: 'SupportTicket', targetId: ticket.id, metadata: { reference: ticket.reference, ...metadata } });
  }

  private async missing(type: SupportType, id: string, conflictMessage: string): Promise<AppException> {
    return (await this.ticketModel.exists({ _id: id, type })) ? AppException.conflict(ErrorCode.Conflict, conflictMessage) : AppException.notFound(type === 'COMPLAINT' ? 'Complaint' : 'Message');
  }
}

// ---- Controllers ------------------------------------------------------------------

@ApiTags('Support')
@Controller('support/messages')
export class SupportController {
  constructor(private readonly support: SupportService) {}

  @OptionalAuth()
  @Throttle({ default: { limit: 5, ttl: 600_000 } })
  @Post()
  @ApiOperation({
    summary: 'Send a complaint or contact message (guests welcome)',
    description: 'Emails the sender a reference. Rate-limited per IP and per email address.',
  })
  @ApiEnvelope(SupportReceiptDto, { status: HttpStatus.CREATED })
  @ApiErrors(HttpStatus.BAD_REQUEST, HttpStatus.TOO_MANY_REQUESTS)
  async create(@Body() dto: CreateSupportMessageDto, @MaybeCurrentUser() user: AuthUser | undefined): Promise<ApiResult<SupportReceiptDto>> {
    return new ApiResult(await this.support.create(dto, user), 'Message received. We have emailed you a reference.');
  }
}

@ApiTags('Admin - Support')
@Controller('admin/complaints')
export class AdminComplaintsController {
  constructor(private readonly support: SupportService) {}

  @AdminPermissions(Permission.SupportManage)
  @Get()
  @ApiOperation({ summary: 'Complaints (filter status=NEW for the oldest unhandled first)' })
  @ApiEnvelope(SupportTicketDto, { paginated: true })
  list(@Query() query: SupportQueryDto): Promise<ApiResult<SupportTicketDto[]>> {
    return this.support.list('COMPLAINT', query);
  }

  @AdminPermissions(Permission.SupportManage)
  @Post(':id/acknowledge')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Acknowledge a complaint (optionally with a first reply)' })
  @ApiEnvelope(SupportTicketDto)
  @ApiErrors(HttpStatus.CONFLICT, HttpStatus.NOT_FOUND)
  acknowledge(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: SupportAcknowledgeDto): Promise<SupportTicketDto> {
    return this.support.acknowledge('COMPLAINT', id, user, dto.message);
  }

  @AdminPermissions(Permission.SupportManage)
  @Post(':id/respond')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reply to the reporter by email' })
  @ApiEnvelope(SupportTicketDto)
  @ApiErrors(HttpStatus.CONFLICT, HttpStatus.NOT_FOUND)
  respond(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: SupportRespondDto): Promise<SupportTicketDto> {
    return this.support.respond('COMPLAINT', id, user, dto.message);
  }

  @AdminPermissions(Permission.SupportManage)
  @Post(':id/resolve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resolve a complaint (the note is emailed to the reporter)' })
  @ApiEnvelope(SupportTicketDto)
  @ApiErrors(HttpStatus.CONFLICT, HttpStatus.NOT_FOUND)
  resolve(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: AdminNoteDto): Promise<SupportTicketDto> {
    return this.support.resolve('COMPLAINT', id, user, dto.note);
  }
}

@ApiTags('Admin - Support')
@Controller('admin/contact-messages')
export class AdminContactMessagesController {
  constructor(private readonly support: SupportService) {}

  @AdminPermissions(Permission.SupportManage)
  @Get()
  @ApiOperation({ summary: 'Contact messages' })
  @ApiEnvelope(SupportTicketDto, { paginated: true })
  list(@Query() query: SupportQueryDto): Promise<ApiResult<SupportTicketDto[]>> {
    return this.support.list('CONTACT', query);
  }

  @AdminPermissions(Permission.SupportManage)
  @Post(':id/respond')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reply to the sender by email' })
  @ApiEnvelope(SupportTicketDto)
  @ApiErrors(HttpStatus.CONFLICT, HttpStatus.NOT_FOUND)
  respond(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: SupportRespondDto): Promise<SupportTicketDto> {
    return this.support.respond('CONTACT', id, user, dto.message);
  }

  @AdminPermissions(Permission.SupportManage)
  @Post(':id/resolve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Close a contact message' })
  @ApiEnvelope(SupportTicketDto)
  @ApiErrors(HttpStatus.CONFLICT, HttpStatus.NOT_FOUND)
  resolve(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: AdminNoteDto): Promise<SupportTicketDto> {
    return this.support.resolve('CONTACT', id, user, dto.note);
  }
}

@Global()
@Module({
  controllers: [SupportController, AdminComplaintsController, AdminContactMessagesController],
  providers: [SupportService],
  exports: [SupportService],
})
export class SupportModule {}
