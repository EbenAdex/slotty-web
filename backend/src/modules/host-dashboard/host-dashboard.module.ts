import { Body, Controller, Get, HttpStatus, Injectable, Module, Param, Post, Query, StreamableFile } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { ApiOperation, ApiProduces, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsOptional, IsString, Length, MaxLength } from 'class-validator';
import { FilterQuery, Model, Types } from 'mongoose';
import { ApiEnvelope, ApiErrors } from '../../common/decorators/api-envelope.decorator';
import { CurrentUser, Roles } from '../../common/decorators/auth.decorators';
import { ApiResult, PaginationMeta } from '../../common/dto/api-response';
import { buildPaginationMeta, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { EventStatus, NotificationChannel, OrderStatus, Role, TicketStatus } from '../../common/enums';
import { AppException, ErrorCode } from '../../common/exceptions/app.exception';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { CSV_BOM, escapeRegex, toCsv } from '../../common/utils/misc.util';
import { AppConfig } from '../../config/configuration';
import { EventsService } from '../events/events.service';
import { Event } from '../events/schemas/event.schema';
import { HostsService } from '../hosts/hosts.service';
import { NotificationsService } from '../notifications/notifications.service';
import { HostMessage } from '../notifications/schemas/notification.schemas';
import { NotificationTemplate } from '../notifications/templates';
import { Order } from '../orders/schemas/order.schema';
import { TicketTypesService } from '../ticket-types/ticket-types.service';
import { Ticket, TicketDocument } from '../tickets/schemas/ticket.schema';
import { User } from '../users/schemas/user.schema';

export class TicketTypeSalesDto {
  @ApiProperty() ticketTypeId!: string;
  @ApiProperty() name!: string;
  @ApiProperty() priceMinor!: number;
  @ApiProperty() capacity!: number;
  @ApiProperty() sold!: number;
  @ApiProperty() reserved!: number;
  @ApiProperty() remaining!: number;
  @ApiProperty() checkedIn!: number;
  @ApiProperty({ description: 'Ticket revenue (face value) from paid orders' }) grossMinor!: number;
}

export class EventDashboardDto {
  @ApiProperty() eventId!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ enum: EventStatus }) status!: EventStatus;
  @ApiProperty() ticketsSold!: number;
  @ApiProperty() remainingCapacity!: number;
  @ApiProperty() ordersCount!: number;
  @ApiProperty({ description: 'Ticket face value of paid orders' }) grossSalesMinor!: number;
  @ApiProperty({ description: 'Host earnings after Slotty fees and refunds' }) netRevenueMinor!: number;
  @ApiProperty() refundedMinor!: number;
  @ApiProperty() checkedIn!: number;
  @ApiProperty({ type: [TicketTypeSalesDto] }) ticketTypes!: TicketTypeSalesDto[];
}

export class HostOverviewDto {
  @ApiProperty() totalEvents!: number;
  @ApiProperty() upcomingEvents!: number;
  @ApiProperty() ticketsSold!: number;
  @ApiProperty() grossSalesMinor!: number;
  @ApiProperty() netRevenueMinor!: number;
}

export class AttendeeQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Search by name, email, ticket id or order reference' }) @IsOptional() @IsString() @MaxLength(100) q?: string;
}

export class AttendeeDto {
  @ApiProperty() ticketId!: string;
  @ApiProperty() holderName!: string;
  @ApiProperty() email!: string;
  @ApiPropertyOptional({ nullable: true }) phone?: string | null;
  @ApiProperty() ticketTypeName!: string;
  @ApiProperty({ enum: TicketStatus }) status!: TicketStatus;
  @ApiProperty() orderReference!: string;
  @ApiPropertyOptional({ nullable: true }) checkedInAt?: Date | null;
  @ApiProperty({ type: Object, description: 'Answers to custom registration questions' }) answers!: Record<string, string>;
  @ApiProperty() purchasedAt!: Date;
}

export class MessageAttendeesDto {
  @ApiProperty({ example: 'Gates open at 5pm' }) @IsString() @Length(3, 150) subject!: string;
  @ApiProperty() @IsString() @Length(10, 5000) body!: string;
}

export class MessageResultDto {
  @ApiProperty() recipients!: number;
  @ApiProperty({ description: 'Attendees who unsubscribed from this host and were skipped' }) skippedUnsubscribed!: number;
}

@Injectable()
export class HostDashboardService {
  constructor(
    @InjectModel(Order.name) private readonly orderModel: Model<Order>,
    @InjectModel(Ticket.name) private readonly ticketModel: Model<Ticket>,
    @InjectModel(Event.name) private readonly eventModel: Model<Event>,
    @InjectModel(User.name) private readonly userModel: Model<User>,
    @InjectModel(HostMessage.name) private readonly messageModel: Model<HostMessage>,
    private readonly events: EventsService,
    private readonly ticketTypes: TicketTypesService,
    private readonly hosts: HostsService,
    private readonly notifications: NotificationsService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  async eventDashboard(hostId: string, eventId: string): Promise<EventDashboardDto> {
    const event = await this.events.getOwned(hostId, eventId);
    const paidStatuses = [OrderStatus.Paid, OrderStatus.PartiallyRefunded, OrderStatus.Refunded];
    const [types, orderTotals, typeRevenue, checkIns] = await Promise.all([
      this.ticketTypes.listForEvent(event._id),
      this.orderModel
        .aggregate<{ orders: number; gross: number; net: number; refunded: number }>([
          { $match: { eventId: event._id, status: { $in: paidStatuses } } },
          {
            $group: {
              _id: null,
              orders: { $sum: 1 },
              gross: { $sum: '$subtotalMinor' },
              net: { $sum: { $subtract: ['$hostNetMinor', '$hostRefundedMinor'] } },
              refunded: { $sum: '$refundedMinor' },
            },
          },
        ])
        .exec(),
      this.ticketModel
        .aggregate<{ _id: Types.ObjectId; gross: number }>([
          { $match: { eventId: event._id, status: { $in: [TicketStatus.Valid, TicketStatus.Used] } } },
          { $group: { _id: '$ticketTypeId', gross: { $sum: '$unitPriceMinor' } } },
        ])
        .exec(),
      this.ticketModel.aggregate<{ _id: Types.ObjectId; n: number }>([{ $match: { eventId: event._id, status: TicketStatus.Used } }, { $group: { _id: '$ticketTypeId', n: { $sum: 1 } } }]).exec(),
    ]);
    const grossByType = new Map(typeRevenue.map((r) => [String(r._id), r.gross]));
    const checkInByType = new Map(checkIns.map((r) => [String(r._id), r.n]));
    const totals = orderTotals[0] ?? { orders: 0, gross: 0, net: 0, refunded: 0 };
    const rows = types.map((t) => ({
      ticketTypeId: t.id as string,
      name: t.name,
      priceMinor: t.priceMinor,
      capacity: t.capacity,
      sold: t.soldCount,
      reserved: t.reservedCount,
      remaining: Math.max(0, t.capacity - t.soldCount - t.reservedCount),
      checkedIn: checkInByType.get(t.id as string) ?? 0,
      grossMinor: grossByType.get(t.id as string) ?? 0,
    }));
    return {
      eventId: event.id,
      title: event.title,
      status: event.status,
      ticketsSold: rows.reduce((n, r) => n + r.sold, 0),
      remainingCapacity: rows.reduce((n, r) => n + r.remaining, 0),
      ordersCount: totals.orders,
      grossSalesMinor: totals.gross,
      netRevenueMinor: totals.net,
      refundedMinor: totals.refunded,
      checkedIn: rows.reduce((n, r) => n + r.checkedIn, 0),
      ticketTypes: rows,
    };
  }

  async overview(hostId: string): Promise<HostOverviewDto> {
    const hostObjectId = new Types.ObjectId(hostId);
    const [totalEvents, upcomingEvents, sales, tickets] = await Promise.all([
      this.eventModel.countDocuments({ hostId: hostObjectId }),
      this.eventModel.countDocuments({ hostId: hostObjectId, status: { $in: [EventStatus.Published, EventStatus.SoldOut] }, endAt: { $gte: new Date() } }),
      this.orderModel
        .aggregate<{ gross: number; net: number }>([
          { $match: { hostId: hostObjectId, status: { $in: [OrderStatus.Paid, OrderStatus.PartiallyRefunded, OrderStatus.Refunded] } } },
          { $group: { _id: null, gross: { $sum: '$subtotalMinor' }, net: { $sum: { $subtract: ['$hostNetMinor', '$hostRefundedMinor'] } } } },
        ])
        .exec(),
      this.eventModel
        .aggregate<{ n: number }>([
          { $match: { hostId: hostObjectId } },
          { $lookup: { from: 'tickets', localField: '_id', foreignField: 'eventId', as: 't', pipeline: [{ $match: { status: { $in: [TicketStatus.Valid, TicketStatus.Used] } } }, { $project: { _id: 1 } }] } },
          { $group: { _id: null, n: { $sum: { $size: '$t' } } } },
        ])
        .exec(),
    ]);
    return {
      totalEvents,
      upcomingEvents,
      ticketsSold: tickets[0]?.n ?? 0,
      grossSalesMinor: sales[0]?.gross ?? 0,
      netRevenueMinor: sales[0]?.net ?? 0,
    };
  }

  async attendees(hostId: string, eventId: string, query: AttendeeQueryDto): Promise<{ items: AttendeeDto[]; meta: PaginationMeta }> {
    const event = await this.events.getOwned(hostId, eventId);
    const filter = await this.attendeeFilter(event._id, query.q);
    const [tickets, total] = await Promise.all([
      this.ticketModel.find(filter).sort({ createdAt: query.order === 'asc' ? 1 : -1 }).skip(query.skip).limit(query.limit).exec(),
      this.ticketModel.countDocuments(filter),
    ]);
    return { items: await this.presentAttendees(tickets), meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  async attendeesCsv(hostId: string, eventId: string): Promise<{ filename: string; csv: string }> {
    const event = await this.events.getOwned(hostId, eventId);
    const tickets = await this.ticketModel.find({ eventId: event._id }).sort({ createdAt: 1 }).limit(100_000).exec();
    const attendees = await this.presentAttendees(tickets);
    const questionKeys = event.customQuestions.map((q) => q.key);
    const csv = toCsv(
      ['Ticket ID', 'Name', 'Email', 'Phone', 'Ticket type', 'Status', 'Order reference', 'Checked in at', 'Purchased at', ...event.customQuestions.map((q) => q.label)],
      attendees.map((a) => [a.ticketId, a.holderName, a.email, a.phone, a.ticketTypeName, a.status, a.orderReference, a.checkedInAt, a.purchasedAt, ...questionKeys.map((k) => a.answers[k] ?? '')]),
    );
    return { filename: `${event.slug}-attendees.csv`, csv };
  }

  /** Email to every ticket holder who has not unsubscribed from this host (spec 5.3). */
  async message(hostId: string, eventId: string, dto: MessageAttendeesDto): Promise<MessageResultDto> {
    const event = await this.events.getOwned(hostId, eventId);
    if ([EventStatus.Draft, EventStatus.Suspended].includes(event.status)) {
      throw AppException.unprocessable(ErrorCode.EventInvalidTransition, 'Messages can only be sent for published events');
    }
    const recentCount = await this.messageModel.countDocuments({ eventId: event._id, createdAt: { $gte: new Date(Date.now() - 86_400_000) } });
    if (recentCount >= 3) throw new AppException(ErrorCode.RateLimited, 'You can send up to 3 messages per event per day', HttpStatus.TOO_MANY_REQUESTS);

    const owners = await this.ticketModel.distinct('ownerUserId', { eventId: event._id, status: { $in: [TicketStatus.Valid, TicketStatus.Used] } });
    const suppressed = await this.notifications.suppressedUserIds(hostId);
    const recipients = owners.filter((id) => !suppressed.has(String(id)));
    const users = await this.userModel.find({ _id: { $in: recipients }, email: { $type: 'string' } }, { email: 1 }).lean().exec();
    const profile = await this.hosts.getByUserId(hostId);
    const message = await this.messageModel.create({ hostId: new Types.ObjectId(hostId), eventId: event._id, subject: dto.subject, body: dto.body, recipientCount: users.length });
    const apiBase = `${this.config.get('frontendUrl', { infer: true })}`;
    for (const user of users) {
      const token = this.notifications.createUnsubscribeToken(String(user._id), hostId);
      const unsubscribeUrl = `${apiBase}/unsubscribe?token=${encodeURIComponent(token)}`;
      await this.notifications.queue({
        channel: NotificationChannel.Email,
        to: String(user.email),
        userId: String(user._id),
        template: NotificationTemplate.HostMessage,
        variables: { subject: dto.subject, body: dto.body, eventTitle: event.title, hostName: profile.displayName, unsubscribeUrl },
        headers: { 'List-Unsubscribe': `<${unsubscribeUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
        dedupeKey: `host-message:${message.id}:${String(user._id)}`,
      });
    }
    return { recipients: users.length, skippedUnsubscribed: owners.length - recipients.length };
  }

  private async attendeeFilter(eventId: Types.ObjectId, q?: string): Promise<FilterQuery<Ticket>> {
    const filter: FilterQuery<Ticket> = { eventId };
    if (!q?.trim()) return filter;
    const term = q.trim();
    const regex = { $regex: escapeRegex(term), $options: 'i' };
    const orders = await this.orderModel.find({ eventId, $or: [{ 'buyer.email': regex }, { reference: term.toUpperCase() }] }, { _id: 1 }).lean().exec();
    filter.$or = [{ holderName: regex }, { publicId: term.toUpperCase() }, { orderId: { $in: orders.map((o) => o._id) } }];
    return filter;
  }

  private async presentAttendees(tickets: TicketDocument[]): Promise<AttendeeDto[]> {
    const orders = await this.orderModel.find({ _id: { $in: tickets.map((t) => t.orderId) } }, { reference: 1, buyer: 1, answers: 1 }).lean().exec();
    const byId = new Map(orders.map((o) => [String(o._id), o]));
    return tickets.map((t) => {
      const order = byId.get(String(t.orderId));
      return {
        ticketId: t.publicId,
        holderName: t.holderName,
        email: order?.buyer.email ?? '',
        phone: order?.buyer.phone ?? null,
        ticketTypeName: t.ticketTypeName,
        status: t.status,
        orderReference: order?.reference ?? '',
        checkedInAt: t.usedAt ?? null,
        answers: Object.fromEntries((order?.answers ?? []).map((a) => [a.key, a.value])),
        purchasedAt: t.createdAt,
      };
    });
  }
}

@ApiTags('Host - Dashboard')
@Roles(Role.Host)
@Controller('host')
export class HostDashboardController {
  constructor(private readonly dashboard: HostDashboardService) {}

  @Get('dashboard')
  @ApiOperation({ summary: 'Overview across all my events' })
  @ApiEnvelope(HostOverviewDto)
  overview(@CurrentUser() user: AuthUser): Promise<HostOverviewDto> {
    return this.dashboard.overview(user.id);
  }

  @Get('events/:eventId/dashboard')
  @ApiOperation({ summary: 'Live sales, revenue, remaining capacity and check-in progress' })
  @ApiEnvelope(EventDashboardDto)
  @ApiErrors(HttpStatus.NOT_FOUND)
  event(@CurrentUser() user: AuthUser, @Param('eventId', ParseObjectIdPipe) eventId: string): Promise<EventDashboardDto> {
    return this.dashboard.eventDashboard(user.id, eventId);
  }

  @Get('events/:eventId/attendees')
  @ApiOperation({ summary: 'Attendee list with search' })
  @ApiEnvelope(AttendeeDto, { paginated: true })
  async attendees(@CurrentUser() user: AuthUser, @Param('eventId', ParseObjectIdPipe) eventId: string, @Query() query: AttendeeQueryDto): Promise<ApiResult<AttendeeDto[]>> {
    const { items, meta } = await this.dashboard.attendees(user.id, eventId, query);
    return ApiResult.paginated(items, meta);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Get('events/:eventId/attendees.csv')
  @ApiOperation({ summary: 'Export attendees as CSV' })
  @ApiProduces('text/csv')
  async attendeesCsv(@CurrentUser() user: AuthUser, @Param('eventId', ParseObjectIdPipe) eventId: string): Promise<StreamableFile> {
    const { filename, csv } = await this.dashboard.attendeesCsv(user.id, eventId);
    return new StreamableFile(Buffer.from(`${CSV_BOM}${csv}`, 'utf8'), { type: 'text/csv; charset=utf-8', disposition: `attachment; filename="${filename}"` });
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('events/:eventId/messages')
  @ApiOperation({ summary: 'Email all ticket holders', description: 'Includes an unsubscribe link; unsubscribed attendees are skipped. Max 3 per event per day.' })
  @ApiEnvelope(MessageResultDto, { status: HttpStatus.CREATED })
  @ApiErrors(HttpStatus.UNPROCESSABLE_ENTITY, HttpStatus.TOO_MANY_REQUESTS)
  async message(@CurrentUser() user: AuthUser, @Param('eventId', ParseObjectIdPipe) eventId: string, @Body() dto: MessageAttendeesDto): Promise<ApiResult<MessageResultDto>> {
    return new ApiResult(await this.dashboard.message(user.id, eventId, dto), 'Message queued');
  }
}

@Module({ controllers: [HostDashboardController], providers: [HostDashboardService] })
export class HostDashboardModule {}
