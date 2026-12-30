import { Body, Controller, Get, Global, HttpCode, HttpStatus, Injectable, Logger, Module, Param, Post, Query } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsEmail, IsIn, IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';
import { ClientSession, FilterQuery, Model, mongo, Types } from 'mongoose';
import { Permission } from '../../common/constants/permissions';
import { ApiEnvelope, ApiErrors } from '../../common/decorators/api-envelope.decorator';
import { AdminPermissions, Authenticated, CurrentUser, MaybeCurrentUser, OptionalAuth } from '../../common/decorators/auth.decorators';
import { AdminNoteDto } from '../../common/dto/admin-note.dto';
import { ApiResult } from '../../common/dto/api-response';
import { buildPaginationMeta, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { AppException, ErrorCode } from '../../common/exceptions/app.exception';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { randomReadableCode } from '../../common/utils/crypto.util';
import { normalizeEmail } from '../../common/utils/identity.util';
import { AuditAction } from '../audit-logs/audit-actions';
import { AuditLogService } from '../audit-logs/audit-log.service';
import { ActorType } from '../audit-logs/schemas/audit-log.schema';

import {
  MAX_MESSAGES_PER_EMAIL_PER_DAY,
  SUPPORT_CATEGORIES,
  SUPPORT_SENDER_ROLES,
  SUPPORT_STATUSES,
  SUPPORT_TYPES,
  SupportMessage,
  SupportSenderRole,
  SupportStatus,
  SupportTicket,
  SupportTicketDocument,
  SupportType,
} from './support-ticket.schema';

/** Name shown to users for every admin reply. */
const SUPPORT_DISPLAY_NAME = 'Slotty Support';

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
  @ApiProperty({ description: 'Shown to the reporter in their in-app support chat' }) @IsString() @Length(2, 5000) message!: string;
}

export class SupportAcknowledgeDto {
  @ApiPropertyOptional({ description: 'Optional first reply, shown in the in-app chat' }) @IsOptional() @IsString() @Length(2, 5000) message?: string;
}

export class SupportUserReplyDto {
  @ApiProperty({ description: 'Your follow-up message' }) @IsString() @Length(2, 5000) message!: string;
}

export class SupportResponseDto {
  @ApiProperty() message!: string;
  @ApiProperty() by!: string;
  @ApiProperty() at!: Date;
}

export class SupportMessageDto {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: SUPPORT_SENDER_ROLES }) senderRole!: SupportSenderRole;
  @ApiPropertyOptional({ type: String, nullable: true, description: 'Admin view only' }) senderId!: string | null;
  @ApiProperty() senderName!: string;
  @ApiProperty() body!: string;
  @ApiProperty() createdAt!: Date;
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
  @ApiProperty({ enum: SUPPORT_STATUSES, description: 'NEW also means the user sent a follow-up that support has not answered yet' }) status!: string;
  @ApiPropertyOptional({ type: Date, nullable: true }) acknowledgedAt!: Date | null;
  @ApiPropertyOptional({ type: Date, nullable: true }) resolvedAt!: Date | null;
  @ApiPropertyOptional({ type: String, nullable: true }) resolutionNote!: string | null;
  @ApiProperty({ type: [SupportResponseDto], description: 'Admin replies only (older clients). Use messages.' }) responses!: SupportResponseDto[];
  @ApiProperty({ type: [SupportMessageDto], description: 'The full conversation, oldest first' }) messages!: SupportMessageDto[];
  @ApiPropertyOptional({ enum: SUPPORT_SENDER_ROLES, nullable: true, description: 'USER: waiting for support' }) lastMessageRole!: SupportSenderRole | null;
  @ApiProperty() lastMessageAt!: Date;
  @ApiProperty() createdAt!: Date;
  @ApiProperty() updatedAt!: Date;
}

/**
 * The conversation, oldest first. Tickets from before chat existed only have
 * details + responses: they are presented (and, on the next message, stored)
 * as a conversation, so every client sees the same thread.
 */
function conversationOf(t: SupportTicketDocument): SupportMessage[] {
  if (t.messages?.length) return t.messages;
  const legacy: SupportMessage[] = [
    { _id: new Types.ObjectId(), senderRole: 'USER', senderId: t.reporterUserId ?? null, senderName: t.reporterName, body: t.details, createdAt: t.createdAt },
    ...(t.responses ?? []).map((r) => ({ _id: new Types.ObjectId(), senderRole: 'ADMIN' as const, senderId: r.by, senderName: SUPPORT_DISPLAY_NAME, body: r.message, createdAt: r.at })),
  ];
  return legacy.sort((x, y) => x.createdAt.getTime() - y.createdAt.getTime());
}

/** `view: 'user'` hides admin identities. */
const toDto = (t: SupportTicketDocument, view: 'admin' | 'user' = 'admin'): SupportTicketDto => {
  const messages = conversationOf(t);
  const last = messages[messages.length - 1];
  return {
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
    responses: t.responses.map((r) => ({ message: r.message, by: view === 'admin' ? String(r.by) : SUPPORT_DISPLAY_NAME, at: r.at })),
    messages: messages.map((m) => ({
      // Presented legacy turns get a stable id from their position.
      id: t.messages?.length ? String(m._id) : `${t.id}-${messages.indexOf(m)}`,
      senderRole: m.senderRole,
      senderId: view === 'admin' && m.senderId ? String(m.senderId) : null,
      senderName: m.senderRole === 'ADMIN' && view === 'user' ? SUPPORT_DISPLAY_NAME : m.senderName,
      body: m.body,
      createdAt: m.createdAt,
    })),
    lastMessageRole: t.lastMessageRole ?? last?.senderRole ?? null,
    lastMessageAt: t.lastMessageAt ?? last?.createdAt ?? t.createdAt,
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
  };
};

// ---- Service ----------------------------------------------------------------------

/**
 * Support inbox as an in-app chat between the reporter and Slotty support.
 * Nothing is emailed: replies appear in the user's chat (GET /support/messages/me).
 * Messages are appended with optimistic concurrency (updatedAt), so two
 * people writing at once never overwrite each other.
 */
@Injectable()
export class SupportService {
  private readonly logger = new Logger(SupportService.name);

  constructor(
    @InjectModel(SupportTicket.name) private readonly ticketModel: Model<SupportTicket>,
    private readonly audit: AuditLogService,
  ) {}

  async create(dto: CreateSupportMessageDto, user: AuthUser | undefined): Promise<SupportReceiptDto> {
    // Bots fill hidden fields: answer like a success, store nothing.
    if (dto.website) return { reference: `SUP-${randomReadableCode(8)}` };
    const email = normalizeEmail(dto.email);
    // Limits NEW conversations only; follow-up replies have their own chat throttle.
    const recent = await this.ticketModel.countDocuments({ reporterEmail: email, createdAt: { $gte: new Date(Date.now() - 86_400_000) } });
    if (recent >= MAX_MESSAGES_PER_EMAIL_PER_DAY) {
      throw new AppException(ErrorCode.RateLimited, 'You have sent several messages today. We will reply to those first.', HttpStatus.TOO_MANY_REQUESTS);
    }
    const now = new Date();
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
          messages: [{ senderRole: 'USER', senderId: user ? new Types.ObjectId(user.id) : null, senderName: dto.name.trim(), body: dto.details.trim(), createdAt: now }],
          lastMessageRole: 'USER',
          lastMessageAt: now,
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
    // Latest activity first: a user's follow-up moves the chat to the top.
    const sort: Record<string, 1 | -1> = { updatedAt: query.order === 'asc' ? 1 : -1, _id: -1 };
    const [items, total] = await Promise.all([
      this.ticketModel.find(filter).sort(sort).skip(query.skip).limit(query.limit).exec(),
      this.ticketModel.countDocuments(filter),
    ]);
    return ApiResult.paginated(items.map((t) => toDto(t)), buildPaginationMeta(query.page, query.limit, total));
  }

  // ---- User side ---------------------------------------------------------------------

  async listMine(userId: string): Promise<SupportTicketDto[]> {
    const items = await this.ticketModel.find({ reporterUserId: new Types.ObjectId(userId) }).sort({ updatedAt: -1, _id: -1 }).limit(200).exec();
    return items.map((t) => toDto(t, 'user'));
  }

  async getMine(userId: string, id: string): Promise<SupportTicketDto> {
    return toDto(await this.ownedOrThrow(userId, id), 'user');
  }

  /** A user's follow-up: back to NEW so support sees it at the top of the queue. */
  async reply(user: AuthUser, id: string, body: string): Promise<SupportTicketDto> {
    const ticket = await this.append(
      () => this.ownedOrThrow(user.id, id),
      (t) => {
        if (t.status === 'RESOLVED') throw AppException.conflict(ErrorCode.Conflict, 'This conversation is resolved. Start a new message if you still need help.');
        return {
          message: { senderRole: 'USER', senderId: new Types.ObjectId(user.id), senderName: t.reporterName, body: body.trim() },
          set: { status: 'NEW' },
        };
      },
    );
    return toDto(ticket, 'user');
  }

  // ---- Admin side --------------------------------------------------------------------

  async acknowledge(type: SupportType, id: string, admin: AuthUser, message?: string): Promise<SupportTicketDto> {
    const ticket = await this.append(
      () => this.adminTicketOrThrow(type, id),
      (t) => {
        if (t.status !== 'NEW') throw AppException.conflict(ErrorCode.Conflict, 'Only new messages can be acknowledged');
        return {
          message: message ? this.adminMessage(admin, message) : null,
          set: { status: 'ACKNOWLEDGED', acknowledgedAt: t.acknowledgedAt ?? new Date(), acknowledgedBy: t.acknowledgedBy ?? new Types.ObjectId(admin.id) },
          response: message ? { message, by: new Types.ObjectId(admin.id) } : null,
        };
      },
    );
    await this.record(admin, AuditAction.SupportAcknowledged, ticket, { replied: !!message });
    return toDto(ticket);
  }

  async respond(type: SupportType, id: string, admin: AuthUser, message: string): Promise<SupportTicketDto> {
    const ticket = await this.append(
      () => this.adminTicketOrThrow(type, id),
      (t) => {
        if (t.status === 'RESOLVED') throw AppException.conflict(ErrorCode.Conflict, 'This message is resolved; it can no longer be answered here');
        return {
          message: this.adminMessage(admin, message),
          // A reply also acknowledges a new message (or a user's follow-up).
          set: { status: 'ACKNOWLEDGED', acknowledgedAt: t.acknowledgedAt ?? new Date(), acknowledgedBy: t.acknowledgedBy ?? new Types.ObjectId(admin.id) },
          response: { message, by: new Types.ObjectId(admin.id) },
        };
      },
    );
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
      { $set: { reporterName: 'Deleted user', reporterEmail: 'erased@deleted.invalid', reporterUserId: null, subject: '[erased]', details: '[erased]', responses: [], messages: [] } },
      { session },
    );
  }

  private adminMessage(admin: AuthUser, body: string) {
    return { senderRole: 'ADMIN' as const, senderId: new Types.ObjectId(admin.id), senderName: admin.fullName || SUPPORT_DISPLAY_NAME, body: body.trim() };
  }

  /**
   * Appends a chat turn. Legacy tickets (no messages yet) get their history
   * stored as a conversation first. Retries if someone else wrote meanwhile.
   */
  private async append(
    load: () => Promise<SupportTicketDocument>,
    decide: (t: SupportTicketDocument) => {
      message: Omit<SupportMessage, '_id' | 'createdAt'> | null;
      set: Record<string, unknown>;
      response?: { message: string; by: Types.ObjectId } | null;
    },
  ): Promise<SupportTicketDocument> {
    for (let attempt = 0; attempt < 5; attempt++) {
      const t = await load();
      const { message, set, response } = decide(t);
      const now = new Date();
      const messages = [...conversationOf(t)];
      const update: Record<string, unknown> = { ...set };
      if (message) {
        messages.push({ _id: new Types.ObjectId(), ...message, createdAt: now });
        Object.assign(update, { messages, lastMessageRole: message.senderRole, lastMessageAt: now });
      } else if (!t.messages?.length) {
        update.messages = messages;
      }
      const ops: Record<string, unknown> = { $set: update };
      if (response) ops.$push = { responses: { ...response, at: now } };
      const updated = await this.ticketModel.findOneAndUpdate({ _id: t._id, updatedAt: t.updatedAt }, ops, { new: true }).exec();
      if (updated) return updated;
    }
    throw AppException.conflict(ErrorCode.Conflict, 'This conversation is busy. Please try again.');
  }

  private async ownedOrThrow(userId: string, id: string): Promise<SupportTicketDocument> {
    const ticket = Types.ObjectId.isValid(id) ? await this.ticketModel.findOne({ _id: id, reporterUserId: new Types.ObjectId(userId) }).exec() : null;
    if (!ticket) throw AppException.notFound('Conversation');
    return ticket;
  }

  private async adminTicketOrThrow(type: SupportType, id: string): Promise<SupportTicketDocument> {
    const ticket = await this.ticketModel.findOne({ _id: id, type }).exec();
    if (!ticket) throw AppException.notFound(type === 'COMPLAINT' ? 'Complaint' : 'Message');
    return ticket;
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
    description: 'Starts a support conversation (no email is sent; signed-in users follow it under /support/messages/me). Rate-limited per IP and per email address.',
  })
  @ApiEnvelope(SupportReceiptDto, { status: HttpStatus.CREATED })
  @ApiErrors(HttpStatus.BAD_REQUEST, HttpStatus.TOO_MANY_REQUESTS)
  async create(@Body() dto: CreateSupportMessageDto, @MaybeCurrentUser() user: AuthUser | undefined): Promise<ApiResult<SupportReceiptDto>> {
    return new ApiResult(await this.support.create(dto, user), 'Message received. Follow the conversation in Support.');
  }

  // 'me' routes are declared before ':id' routes.
  @Authenticated()
  @Get('me')
  @ApiOperation({ summary: 'My support conversations (latest activity first)' })
  @ApiEnvelope(SupportTicketDto, { isArray: true })
  listMine(@CurrentUser() user: AuthUser): Promise<SupportTicketDto[]> {
    return this.support.listMine(user.id);
  }

  @Authenticated()
  @Get('me/:id')
  @ApiOperation({ summary: 'One of my support conversations' })
  @ApiEnvelope(SupportTicketDto)
  @ApiErrors(HttpStatus.NOT_FOUND)
  getMine(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string): Promise<SupportTicketDto> {
    return this.support.getMine(user.id, id);
  }

  @Authenticated()
  @Throttle({ default: { limit: 30, ttl: 600_000 } })
  @Post(':id/replies')
  @ApiOperation({ summary: 'Reply in my support conversation', description: 'Moves the conversation back to NEW so support sees it first. 409 if resolved.' })
  @ApiEnvelope(SupportTicketDto, { status: HttpStatus.CREATED })
  @ApiErrors(HttpStatus.CONFLICT, HttpStatus.NOT_FOUND)
  reply(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: SupportUserReplyDto): Promise<SupportTicketDto> {
    return this.support.reply(user, id, dto.message);
  }
}

@ApiTags('Admin - Support')
@Controller('admin/complaints')
export class AdminComplaintsController {
  constructor(private readonly support: SupportService) {}

  @AdminPermissions(Permission.SupportManage)
  @Get()
  @ApiOperation({ summary: 'Complaints, latest activity first (status=NEW: unanswered, including user follow-ups)' })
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
  @ApiOperation({ summary: 'Reply in the in-app chat' })
  @ApiEnvelope(SupportTicketDto)
  @ApiErrors(HttpStatus.CONFLICT, HttpStatus.NOT_FOUND)
  respond(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: SupportRespondDto): Promise<SupportTicketDto> {
    return this.support.respond('COMPLAINT', id, user, dto.message);
  }

  @AdminPermissions(Permission.SupportManage)
  @Post(':id/resolve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resolve a complaint (the note is shown in the chat)' })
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
  @Post(':id/acknowledge')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Acknowledge a contact message (optionally with a first reply)' })
  @ApiEnvelope(SupportTicketDto)
  @ApiErrors(HttpStatus.CONFLICT, HttpStatus.NOT_FOUND)
  acknowledge(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: SupportAcknowledgeDto): Promise<SupportTicketDto> {
    return this.support.acknowledge('CONTACT', id, user, dto.message);
  }

  @AdminPermissions(Permission.SupportManage)
  @Post(':id/respond')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reply in the in-app chat' })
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
