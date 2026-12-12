import { Body, Controller, Global, HttpCode, HttpStatus, Injectable, Logger, Module, Param, Post } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, Length } from 'class-validator';
import { Model, Types } from 'mongoose';
import { Permission } from '../../common/constants/permissions';
import { ApiEnvelope, ApiErrors } from '../../common/decorators/api-envelope.decorator';
import { AdminPermissions, CurrentUser, Roles } from '../../common/decorators/auth.decorators';
import { AdminNoteDto } from '../../common/dto/admin-note.dto';
import { ApiResult } from '../../common/dto/api-response';
import { EventStatus, NotificationChannel, OrderStatus, Role, TicketStatus, UserStatus } from '../../common/enums';
import { AppException, ErrorCode } from '../../common/exceptions/app.exception';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { AuditAction } from '../audit-logs/audit-actions';
import { AuditLogService } from '../audit-logs/audit-log.service';
import { ActorType } from '../audit-logs/schemas/audit-log.schema';
import { TokenService } from '../auth/token.service';
import { CancelEventDto } from '../events/dto/event.dto';
import { EventsService } from '../events/events.service';
import { Event, EventDocument } from '../events/schemas/event.schema';
import { HostProfile } from '../hosts/schemas/host-profile.schema';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationTemplate } from '../notifications/templates';
import { OrderExpiryService } from '../orders/order-expiry.service';
import { Order } from '../orders/schemas/order.schema';
import { RefundsService } from '../refunds/refunds.service';
import { Ticket } from '../tickets/schemas/ticket.schema';
import { User } from '../users/schemas/user.schema';

export class SuspendDto {
  @ApiProperty({ example: 'Reported as fraudulent; under investigation' }) @IsString() @Length(5, 1000) reason!: string;
  @ApiPropertyOptional({ default: true, description: 'Refund all buyers now' }) @IsOptional() @IsBoolean() refundBuyers?: boolean;
}

export class LifecycleResultDto {
  @ApiProperty({ enum: EventStatus }) status!: EventStatus;
  @ApiProperty() refundsCreated!: number;
  @ApiProperty() unpaidOrdersReleased!: number;
}

export class HostSuspensionResultDto {
  @ApiProperty() eventsSuspended!: number;
  @ApiProperty() refundsCreated!: number;
}

/**
 * Cancellation and suspension (spec 5.2 and 7). Ends sales, releases unpaid
 * holds, refunds paid buyers (rule-based, not subject to the refund policy)
 * and notifies ticket holders.
 */
@Injectable()
export class EventLifecycleService {
  private readonly logger = new Logger(EventLifecycleService.name);

  constructor(
    @InjectModel(Event.name) private readonly eventModel: Model<Event>,
    @InjectModel(Order.name) private readonly orderModel: Model<Order>,
    @InjectModel(Ticket.name) private readonly ticketModel: Model<Ticket>,
    @InjectModel(User.name) private readonly userModel: Model<User>,
    @InjectModel(HostProfile.name) private readonly profileModel: Model<HostProfile>,
    private readonly events: EventsService,
    private readonly refunds: RefundsService,
    private readonly expiry: OrderExpiryService,
    private readonly notifications: NotificationsService,
    private readonly tokens: TokenService,
    private readonly audit: AuditLogService,
  ) {}

  async cancelByHost(hostId: string, eventId: string, reason: string): Promise<LifecycleResultDto> {
    const event = await this.events.getOwned(hostId, eventId);
    return this.cancel(event, reason, { actorId: hostId, actorType: ActorType.User });
  }

  async cancelByAdmin(adminId: string, eventId: string, reason: string): Promise<LifecycleResultDto> {
    return this.cancel(await this.events.getById(eventId), reason, { actorId: adminId, actorType: ActorType.Admin });
  }

  async suspend(adminId: string, eventId: string, reason: string, refundBuyers: boolean): Promise<LifecycleResultDto> {
    const event = await this.events.getById(eventId);
    const before = event.status;
    await this.events.transition(event, EventStatus.Suspended, { suspendedAt: new Date(), suspensionReason: reason });
    const released = await this.releaseUnpaid(event._id);
    const refundsCreated = refundBuyers ? await this.refunds.refundAllForEvent(event._id, adminId, `Event suspended: ${reason}`) : 0;
    await this.audit.record({
      actorId: adminId,
      actorType: ActorType.Admin,
      action: AuditAction.EventSuspended,
      targetType: 'Event',
      targetId: event.id,
      before: { status: before },
      after: { status: EventStatus.Suspended, reason, refundBuyers, refundsCreated },
    });
    if (refundBuyers) await this.notifyHolders(event, reason, true);
    return { status: EventStatus.Suspended, refundsCreated, unpaidOrdersReleased: released };
  }

  async unsuspend(adminId: string, eventId: string): Promise<LifecycleResultDto> {
    const event = await this.events.getById(eventId);
    await this.events.transition(event, EventStatus.Published, { suspendedAt: null, suspensionReason: null });
    await this.audit.record({ actorId: adminId, actorType: ActorType.Admin, action: AuditAction.EventUnsuspended, targetType: 'Event', targetId: event.id, after: { status: EventStatus.Published } });
    return { status: EventStatus.Published, refundsCreated: 0, unpaidOrdersReleased: 0 };
  }

  /** Suspends a host account: blocks sign-in, freezes payouts and suspends their live events with refunds. */
  async suspendHost(adminId: string, hostId: string, reason: string): Promise<HostSuspensionResultDto> {
    const user = await this.userModel.findOneAndUpdate(
      { _id: hostId, status: UserStatus.Active },
      { $set: { status: UserStatus.Suspended, suspendedAt: new Date(), suspensionReason: reason } },
      { new: true },
    );
    if (!user) throw AppException.conflict(ErrorCode.Conflict, 'User is not active');
    await this.profileModel.updateOne({ userId: user._id }, { $set: { suspendedAt: new Date() } });
    await this.tokens.revokeAllForUser(user._id, 'suspended');
    await this.audit.record({ actorId: adminId, actorType: ActorType.Admin, action: AuditAction.UserSuspended, targetType: 'User', targetId: hostId, after: { reason, asHost: true } });
    const live = await this.eventModel.find({ hostId: user._id, status: { $in: [EventStatus.Published, EventStatus.SoldOut, EventStatus.PendingReview] }, endAt: { $gte: new Date() } }).exec();
    let refundsCreated = 0;
    for (const event of live) {
      try {
        refundsCreated += (await this.suspend(adminId, event.id, `Host suspended: ${reason}`, true)).refundsCreated;
      } catch (error) {
        this.logger.error({ msg: 'Failed to suspend event during host suspension', eventId: event.id, error: (error as Error).message });
      }
    }
    return { eventsSuspended: live.length, refundsCreated };
  }

  /**
   * Lifts a host suspension: sign-in and payouts work again. Events that were
   * suspended with the host stay suspended (their buyers were refunded);
   * an admin lifts each one separately if appropriate.
   */
  async unsuspendHost(adminId: string, hostId: string, note: string): Promise<void> {
    const user = await this.userModel.findOneAndUpdate(
      { _id: hostId, status: UserStatus.Suspended },
      { $set: { status: UserStatus.Active, suspendedAt: null, suspensionReason: null } },
      { new: true },
    );
    if (!user) throw AppException.conflict(ErrorCode.Conflict, 'User is not suspended');
    await this.profileModel.updateOne({ userId: user._id }, { $set: { suspendedAt: null } });
    await this.audit.record({
      actorId: adminId,
      actorType: ActorType.Admin,
      action: AuditAction.UserReactivated,
      targetType: 'User',
      targetId: hostId,
      before: { status: UserStatus.Suspended },
      after: { status: UserStatus.Active, asHost: true, note },
    });
  }

  private async cancel(event: EventDocument, reason: string, actor: { actorId: string; actorType: ActorType }): Promise<LifecycleResultDto> {
    const before = event.status;
    await this.events.transition(event, EventStatus.Cancelled, { cancelledAt: new Date(), cancellationReason: reason });
    const released = await this.releaseUnpaid(event._id);
    const refundsCreated = await this.refunds.refundAllForEvent(event._id, actor.actorType === ActorType.Admin ? actor.actorId : null, `Event cancelled: ${reason}`);
    await this.audit.record({
      ...actor,
      action: AuditAction.EventCancelled,
      targetType: 'Event',
      targetId: event.id,
      before: { status: before },
      after: { status: EventStatus.Cancelled, reason, refundsCreated },
    });
    await this.notifyHolders(event, reason, refundsCreated > 0);
    return { status: EventStatus.Cancelled, refundsCreated, unpaidOrdersReleased: released };
  }

  private async releaseUnpaid(eventId: Types.ObjectId): Promise<number> {
    const unpaid = await this.orderModel.find({ eventId, status: OrderStatus.AwaitingPayment }, { _id: 1 }).lean().exec();
    let released = 0;
    for (const order of unpaid) {
      try {
        await this.expiry.cancelByBuyer(order._id);
        released++;
      } catch {
        // Already paid or expired in the meantime: the fulfilment path refunds late payments for unsellable events.
      }
    }
    return released;
  }

  private async notifyHolders(event: EventDocument, reason: string, refundStarted: boolean): Promise<void> {
    const owners = await this.ticketModel.distinct('ownerUserId', { eventId: event._id, status: { $in: [TicketStatus.Valid, TicketStatus.Used, TicketStatus.Refunded, TicketStatus.Cancelled] } });
    const users = await this.userModel.find({ _id: { $in: owners }, email: { $type: 'string' } }, { email: 1 }).lean().exec();
    for (const user of users) {
      await this.notifications.queue({
        channel: NotificationChannel.Email,
        to: String(user.email),
        userId: String(user._id),
        template: NotificationTemplate.EventCancelled,
        variables: { eventTitle: event.title, reason, refundStarted },
        dedupeKey: `event-ended-early:${event.id}:${String(user._id)}`,
      });
    }
  }
}

@ApiTags('Host - Events')
@Roles(Role.Host)
@Controller('host/events')
export class HostEventLifecycleController {
  constructor(private readonly lifecycle: EventLifecycleService) {}

  @Post(':eventId/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel my event', description: 'Stops sales, refunds every paid order from the event escrow and notifies ticket holders.' })
  @ApiEnvelope(LifecycleResultDto)
  @ApiErrors(HttpStatus.UNPROCESSABLE_ENTITY, HttpStatus.NOT_FOUND)
  async cancel(@CurrentUser() user: AuthUser, @Param('eventId', ParseObjectIdPipe) eventId: string, @Body() dto: CancelEventDto): Promise<ApiResult<LifecycleResultDto>> {
    return new ApiResult(await this.lifecycle.cancelByHost(user.id, eventId, dto.reason), 'Event cancelled');
  }
}

@ApiTags('Admin - Events')
@Controller('admin')
export class AdminEventLifecycleController {
  constructor(private readonly lifecycle: EventLifecycleService) {}

  @AdminPermissions(Permission.EventsModerate)
  @Post('events/:eventId/suspend')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Suspend an event (reason recorded; optionally refund buyers)' })
  @ApiEnvelope(LifecycleResultDto)
  suspend(@CurrentUser() user: AuthUser, @Param('eventId', ParseObjectIdPipe) eventId: string, @Body() dto: SuspendDto): Promise<LifecycleResultDto> {
    return this.lifecycle.suspend(user.id, eventId, dto.reason, dto.refundBuyers ?? true);
  }

  @AdminPermissions(Permission.EventsModerate)
  @Post('events/:eventId/unsuspend')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Lift an event suspension' })
  @ApiEnvelope(LifecycleResultDto)
  unsuspend(@CurrentUser() user: AuthUser, @Param('eventId', ParseObjectIdPipe) eventId: string): Promise<LifecycleResultDto> {
    return this.lifecycle.unsuspend(user.id, eventId);
  }

  @AdminPermissions(Permission.EventsModerate)
  @Post('events/:eventId/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel an event and refund all buyers' })
  @ApiEnvelope(LifecycleResultDto)
  cancel(@CurrentUser() user: AuthUser, @Param('eventId', ParseObjectIdPipe) eventId: string, @Body() dto: CancelEventDto): Promise<LifecycleResultDto> {
    return this.lifecycle.cancelByAdmin(user.id, eventId, dto.reason);
  }

  @AdminPermissions(Permission.EventsModerate, Permission.UsersSuspend)
  @Post('hosts/:hostId/suspend')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Suspend a host: account, payouts and live events (with refunds)' })
  @ApiEnvelope(HostSuspensionResultDto)
  suspendHost(@CurrentUser() user: AuthUser, @Param('hostId', ParseObjectIdPipe) hostId: string, @Body() dto: SuspendDto): Promise<HostSuspensionResultDto> {
    return this.lifecycle.suspendHost(user.id, hostId, dto.reason);
  }

  @AdminPermissions(Permission.EventsModerate, Permission.UsersSuspend)
  @Post('hosts/:hostId/unsuspend')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Lift a host suspension',
    description: 'Restores sign-in and payouts. Events suspended with the host stay suspended; lift them one by one with /admin/events/{eventId}/unsuspend.',
  })
  @ApiEnvelope(null)
  @ApiErrors(HttpStatus.CONFLICT)
  async unsuspendHost(@CurrentUser() user: AuthUser, @Param('hostId', ParseObjectIdPipe) hostId: string, @Body() dto: AdminNoteDto): Promise<ApiResult<null>> {
    await this.lifecycle.unsuspendHost(user.id, hostId, dto.note);
    return new ApiResult(null, 'Host suspension lifted');
  }
}

@Global()
@Module({
  controllers: [HostEventLifecycleController, AdminEventLifecycleController],
  providers: [EventLifecycleService],
  exports: [EventLifecycleService],
})
export class EventLifecycleModule {}
