import { Body, Controller, Get, HttpCode, HttpStatus, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '../../common/constants/permissions';
import { ApiEnvelope, ApiErrors } from '../../common/decorators/api-envelope.decorator';
import { AdminPermissions, Authenticated, CurrentUser, Public, Roles } from '../../common/decorators/auth.decorators';
import { ApiResult } from '../../common/dto/api-response';
import { Role } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { TransactionRunner } from '../../database/transaction-runner.service';
import { CreateTicketTypeDto, HostTicketTypeDto, toHostTicketType, UpdateTicketTypeDto } from '../ticket-types/dto/ticket-type.dto';
import { TicketTypesService } from '../ticket-types/ticket-types.service';
import {
  AdminEventQueryDto,
  CreateEventDto,
  EventDetailDto,
  EventSummaryDto,
  FeatureEventDto,
  HostEventDto,
  HostEventQueryDto,
  OnlineAccessDto,
  PublicEventQueryDto,
  ReviewEventDto,
  UpdateEventDto,
} from './dto/event.dto';
import { EventsService } from './events.service';

@ApiTags('Events (public)')
@Controller('events')
export class PublicEventsController {
  constructor(private readonly events: EventsService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Browse and search upcoming events', description: 'Filter by city, category, date range and free/paid.' })
  @ApiEnvelope(EventSummaryDto, { paginated: true })
  async list(@Query() query: PublicEventQueryDto): Promise<ApiResult<EventSummaryDto[]>> {
    const { items, meta } = await this.events.listPublic(query);
    return ApiResult.paginated(items, meta);
  }

  @Public()
  @Get(':slug')
  @ApiOperation({ summary: 'Event page by slug (or id)', description: 'Includes ticket types with remaining counts, host profile, refund policy and social preview data.' })
  @ApiEnvelope(EventDetailDto)
  @ApiErrors(HttpStatus.NOT_FOUND)
  get(@Param('slug') slug: string): Promise<EventDetailDto> {
    return this.events.getPublicBySlug(slug);
  }

  @Authenticated()
  @Get(':eventId/online-access')
  @ApiOperation({ summary: 'Joining link for a virtual event (ticket holders only)' })
  @ApiEnvelope(OnlineAccessDto)
  @ApiErrors(HttpStatus.FORBIDDEN, HttpStatus.NOT_FOUND)
  async onlineAccess(@CurrentUser() user: AuthUser, @Param('eventId', ParseObjectIdPipe) eventId: string): Promise<OnlineAccessDto> {
    return { onlineUrl: await this.events.getOnlineAccess(user.id, eventId) };
  }
}

@ApiTags('Host - Events')
@Roles(Role.Host)
@Controller('host/events')
export class HostEventsController {
  constructor(
    private readonly events: EventsService,
    private readonly ticketTypes: TicketTypesService,
    private readonly tx: TransactionRunner,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Create an event (saved as draft) with its ticket types' })
  @ApiEnvelope(HostEventDto, { status: HttpStatus.CREATED })
  @ApiErrors(HttpStatus.BAD_REQUEST, HttpStatus.UNPROCESSABLE_ENTITY)
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateEventDto): Promise<ApiResult<HostEventDto>> {
    const event = await this.events.create(user.id, dto);
    return new ApiResult(await this.events.toHostView(event), 'Event saved as draft');
  }

  @Get()
  @ApiOperation({ summary: 'List my events' })
  @ApiEnvelope(EventSummaryDto, { paginated: true })
  async list(@CurrentUser() user: AuthUser, @Query() query: HostEventQueryDto): Promise<ApiResult<EventSummaryDto[]>> {
    const { items, meta } = await this.events.listForHost(user.id, query);
    return ApiResult.paginated(await this.events.toSummaries(items), meta);
  }

  @Get(':eventId')
  @ApiOperation({ summary: 'Get one of my events (with inventory)' })
  @ApiEnvelope(HostEventDto)
  @ApiErrors(HttpStatus.NOT_FOUND)
  async get(@CurrentUser() user: AuthUser, @Param('eventId', ParseObjectIdPipe) eventId: string): Promise<HostEventDto> {
    return this.events.toHostView(await this.events.getOwned(user.id, eventId));
  }

  @Patch(':eventId')
  @ApiOperation({ summary: 'Edit event details', description: 'Date or venue changes on events with sold tickets notify ticket holders automatically.' })
  @ApiEnvelope(HostEventDto)
  @ApiErrors(HttpStatus.BAD_REQUEST, HttpStatus.NOT_FOUND, HttpStatus.UNPROCESSABLE_ENTITY)
  async update(@CurrentUser() user: AuthUser, @Param('eventId', ParseObjectIdPipe) eventId: string, @Body() dto: UpdateEventDto): Promise<HostEventDto> {
    return this.events.toHostView(await this.events.update(user.id, eventId, dto));
  }

  @Post(':eventId/publish')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Publish (or submit for review if moderation is required)',
    description:
      'Events with any paid ticket type (priceMinor > 0) require a linked settlement bank account (Paystack subaccount, ' +
      'see POST /hosts/me/bank-account); otherwise 422 PAYOUT_ACCOUNT_REQUIRED. Free events publish without one.',
  })
  @ApiEnvelope(HostEventDto)
  @ApiErrors(HttpStatus.UNPROCESSABLE_ENTITY, HttpStatus.CONFLICT)
  async publish(@CurrentUser() user: AuthUser, @Param('eventId', ParseObjectIdPipe) eventId: string): Promise<HostEventDto> {
    return this.events.toHostView(await this.events.publish(user.id, eventId));
  }

  @Post(':eventId/unpublish')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Return to draft (only before any ticket is sold)' })
  @ApiEnvelope(HostEventDto)
  @ApiErrors(HttpStatus.UNPROCESSABLE_ENTITY)
  async unpublish(@CurrentUser() user: AuthUser, @Param('eventId', ParseObjectIdPipe) eventId: string): Promise<HostEventDto> {
    return this.events.toHostView(await this.events.unpublish(user.id, eventId));
  }

  @Post(':eventId/ticket-types')
  @ApiOperation({ summary: 'Add a ticket type' })
  @ApiEnvelope(HostTicketTypeDto, { status: HttpStatus.CREATED })
  @ApiErrors(HttpStatus.CONFLICT, HttpStatus.UNPROCESSABLE_ENTITY)
  async addTicketType(
    @CurrentUser() user: AuthUser,
    @Param('eventId', ParseObjectIdPipe) eventId: string,
    @Body() dto: CreateTicketTypeDto,
  ): Promise<HostTicketTypeDto> {
    const event = await this.events.getOwned(user.id, eventId);
    if (dto.priceMinor > 0) await this.events.assertPaidSalesAllowed(event);
    const created = await this.tx.run((session) => this.ticketTypes.create(event, dto, session));
    await this.ticketTypes.refreshEvent(event._id);
    return toHostTicketType(created, event.startAt);
  }

  @Patch(':eventId/ticket-types/:ticketTypeId')
  @ApiOperation({
    summary: 'Edit a ticket type',
    description: 'Capacity can be changed freely only before the first sale. Afterwards use a capacity request; decreases are never allowed.',
  })
  @ApiEnvelope(HostTicketTypeDto)
  @ApiErrors(HttpStatus.CONFLICT, HttpStatus.NOT_FOUND, HttpStatus.UNPROCESSABLE_ENTITY)
  async updateTicketType(
    @CurrentUser() user: AuthUser,
    @Param('eventId', ParseObjectIdPipe) eventId: string,
    @Param('ticketTypeId', ParseObjectIdPipe) ticketTypeId: string,
    @Body() dto: UpdateTicketTypeDto,
  ): Promise<HostTicketTypeDto> {
    const event = await this.events.getOwned(user.id, eventId);
    if (dto.priceMinor !== undefined && dto.priceMinor > 0) await this.events.assertPaidSalesAllowed(event);
    const updated = await this.tx.run((session) => this.ticketTypes.update(event, ticketTypeId, dto, user.id, session));
    await this.ticketTypes.refreshEvent(event._id);
    return toHostTicketType(updated, event.startAt);
  }
}

@ApiTags('Admin - Events')
@Controller('admin/events')
export class AdminEventsController {
  constructor(private readonly events: EventsService) {}

  @AdminPermissions(Permission.EventsRead)
  @Get()
  @ApiOperation({ summary: 'All events with status filter and search' })
  @ApiEnvelope(EventSummaryDto, { paginated: true })
  async list(@Query() query: AdminEventQueryDto): Promise<ApiResult<EventSummaryDto[]>> {
    const { items, meta } = await this.events.listForAdmin(query);
    return ApiResult.paginated(await this.events.toSummaries(items), meta);
  }

  @AdminPermissions(Permission.EventsRead)
  @Get(':eventId')
  @ApiOperation({ summary: 'Event detail with inventory' })
  @ApiEnvelope(HostEventDto)
  async get(@Param('eventId', ParseObjectIdPipe) eventId: string): Promise<HostEventDto> {
    return this.events.toHostView(await this.events.getById(eventId));
  }

  @AdminPermissions(Permission.EventsModerate)
  @Post(':eventId/review')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve or reject an event pending review' })
  @ApiEnvelope(HostEventDto)
  @ApiErrors(HttpStatus.UNPROCESSABLE_ENTITY)
  async review(@CurrentUser() user: AuthUser, @Param('eventId', ParseObjectIdPipe) eventId: string, @Body() dto: ReviewEventDto): Promise<HostEventDto> {
    return this.events.toHostView(await this.events.review(eventId, user.id, dto.decision === 'APPROVE', dto.note));
  }

  @AdminPermissions(Permission.ContentManage)
  @Post(':eventId/feature')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Feature or unfeature an event on the homepage' })
  @ApiEnvelope(EventSummaryDto)
  async feature(@CurrentUser() user: AuthUser, @Param('eventId', ParseObjectIdPipe) eventId: string, @Body() dto: FeatureEventDto): Promise<EventSummaryDto> {
    const [summary] = await this.events.toSummaries([await this.events.setFeatured(eventId, user.id, dto.isFeatured, dto.featuredRank)]);
    return summary;
  }
}
