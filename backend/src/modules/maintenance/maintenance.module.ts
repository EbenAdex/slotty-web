import { Injectable, Logger, Module, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { EventStatus, NotificationChannel, OrderStatus, PaymentStatus, TicketStatus } from '../../common/enums';
import { addDays, addHours, startOfDayInLagos } from '../../common/utils/misc.util';
import { AppConfig } from '../../config/configuration';
import { JobHandler, JobHandlerRegistry, JobName, QueueName } from '../../jobs/job-scheduler';
import { Event, EventDocument } from '../events/schemas/event.schema';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationTemplate } from '../notifications/templates';
import { OrderExpiryService } from '../orders/order-expiry.service';
import { OrderFulfillmentService } from '../orders/order-fulfillment.service';
import { Order } from '../orders/schemas/order.schema';
import { Payment } from '../payments/schemas/payment.schema';
import { Ticket } from '../tickets/schemas/ticket.schema';
import { User } from '../users/schemas/user.schema';

/** Hour (Africa/Lagos) at which "morning of the event" reminders are sent. */
const MORNING_REMINDER_HOUR = 7;

/** Recurring jobs. Each is idempotent and safe to run on several instances at once. */
@Injectable()
export class MaintenanceService implements OnModuleInit, JobHandler {
  private readonly logger = new Logger(MaintenanceService.name);

  constructor(
    @InjectModel(Event.name) private readonly eventModel: Model<Event>,
    @InjectModel(Ticket.name) private readonly ticketModel: Model<Ticket>,
    @InjectModel(User.name) private readonly userModel: Model<User>,
    @InjectModel(Payment.name) private readonly paymentModel: Model<Payment>,
    @InjectModel(Order.name) private readonly orderModel: Model<Order>,
    private readonly expiry: OrderExpiryService,
    private readonly fulfillment: OrderFulfillmentService,
    private readonly notifications: NotificationsService,
    private readonly registry: JobHandlerRegistry,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  onModuleInit(): void {
    this.registry.register(QueueName.Maintenance, this);
  }

  async handle(name: JobName): Promise<void> {
    switch (name) {
      case JobName.SweepExpiredReservations: {
        const n = await this.expiry.sweep();
        if (n > 0) this.logger.log(`Expired ${n} stale reservations`);
        return;
      }
      case JobName.MarkEndedEvents:
        await this.markEndedEvents();
        return;
      case JobName.QueueEventReminders:
        await this.queueReminders();
        return;
      case JobName.ReconcilePayments:
        await this.reconcilePayments();
        return;
      default:
        return;
    }
  }

  async markEndedEvents(now = new Date()): Promise<number> {
    const result = await this.eventModel.updateMany({ status: { $in: [EventStatus.Published, EventStatus.SoldOut] }, endAt: { $lte: now } }, { $set: { status: EventStatus.Ended } });
    return result.modifiedCount;
  }

  /**
   * Reminders the day before and on the morning of the event (spec 4). Each
   * event is claimed with a compare-and-set on its reminder flag and every
   * message carries a dedupe key, so reruns never double-send.
   */
  async queueReminders(now = new Date()): Promise<number> {
    let queued = 0;
    const live = { status: { $in: [EventStatus.Published, EventStatus.SoldOut] } };
    const dayBefore = await this.eventModel.find({ ...live, startAt: { $gt: addHours(now, 20), $lte: addHours(now, 28) }, 'reminders.dayBeforeQueuedAt': null }).exec();
    for (const event of dayBefore) {
      const claimed = await this.eventModel.updateOne({ _id: event._id, 'reminders.dayBeforeQueuedAt': null }, { $set: { 'reminders.dayBeforeQueuedAt': now } });
      if (claimed.modifiedCount === 1) queued += await this.remind(event, 'tomorrow');
    }
    const todayStart = startOfDayInLagos(now);
    const morning = addHours(todayStart, MORNING_REMINDER_HOUR);
    if (now >= morning) {
      const today = await this.eventModel.find({ ...live, startAt: { $gt: now, $lt: addDays(todayStart, 1) }, 'reminders.morningOfQueuedAt': null }).exec();
      for (const event of today) {
        const claimed = await this.eventModel.updateOne({ _id: event._id, 'reminders.morningOfQueuedAt': null }, { $set: { 'reminders.morningOfQueuedAt': now } });
        if (claimed.modifiedCount === 1) queued += await this.remind(event, 'today');
      }
    }
    return queued;
  }

  /** Payments started but never confirmed (lost webhook): ask the provider. */
  async reconcilePayments(now = new Date()): Promise<number> {
    const stale = await this.paymentModel
      .find({ status: { $in: [PaymentStatus.Initialized, PaymentStatus.Failed] }, createdAt: { $lte: new Date(now.getTime() - 15 * 60_000), $gte: addHours(now, -48) } })
      .limit(200)
      .exec();
    let fulfilled = 0;
    for (const payment of stale) {
      const order = await this.orderModel.findById(payment.orderId, { status: 1 }).lean().exec();
      if (!order || order.status === OrderStatus.Paid) continue;
      try {
        const outcome = await this.fulfillment.confirmPayment(payment.reference, 'RECONCILIATION');
        if (outcome === 'FULFILLED') fulfilled++;
        if (outcome === 'NOT_PAID' && payment.createdAt < addHours(now, -24)) {
          await this.paymentModel.updateOne({ _id: payment._id, status: PaymentStatus.Initialized }, { $set: { status: PaymentStatus.Abandoned } });
        }
      } catch (error) {
        this.logger.warn({ msg: 'Reconciliation check failed', reference: payment.reference, error: (error as Error).message });
      }
    }
    return fulfilled;
  }

  private async remind(event: EventDocument, when: 'today' | 'tomorrow'): Promise<number> {
    const owners: Types.ObjectId[] = await this.ticketModel.distinct('ownerUserId', { eventId: event._id, status: TicketStatus.Valid });
    const users = await this.userModel.find({ _id: { $in: owners }, email: { $type: 'string' } }, { email: 1 }).lean().exec();
    const ticketsUrl = `${this.config.get('frontendUrl', { infer: true })}/tickets`;
    const venue = event.isVirtual ? 'Online (join from your ticket page)' : [event.venue.name, event.venue.address, event.venue.city].filter(Boolean).join(', ');
    for (const user of users) {
      await this.notifications.queue({
        channel: NotificationChannel.Email,
        to: String(user.email),
        userId: String(user._id),
        template: NotificationTemplate.EventReminder,
        variables: { eventTitle: event.title, startAt: event.startAt.toISOString(), venue, ticketsUrl, when },
        dedupeKey: `reminder:${when}:${event.id}:${String(user._id)}`,
      });
    }
    return users.length;
  }
}

@Module({ providers: [MaintenanceService], exports: [MaintenanceService] })
export class MaintenanceModule {}
