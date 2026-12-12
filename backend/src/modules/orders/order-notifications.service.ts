import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NotificationChannel } from '../../common/enums';
import { AppConfig } from '../../config/configuration';
import { EventDocument } from '../events/schemas/event.schema';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationTemplate } from '../notifications/templates';
import { OrderDocument } from './schemas/order.schema';

/** Buyer-facing messages about orders. All queued (never blocks checkout or webhooks). */
@Injectable()
export class OrderNotificationsService {
  constructor(
    private readonly notifications: NotificationsService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  async orderConfirmed(order: OrderDocument, event: EventDocument): Promise<void> {
    const ticketsUrl = `${this.config.get('frontendUrl', { infer: true })}/tickets`;
    const variables = {
      buyerName: order.buyer.name,
      orderReference: order.reference,
      eventTitle: event.title,
      startAt: event.startAt.toISOString(),
      endAt: event.endAt.toISOString(),
      ticketCount: order.ticketCount,
      totalMinor: order.totalMinor,
      ticketsUrl,
    };
    await this.notifications.queue({
      channel: NotificationChannel.Email,
      to: order.buyer.email,
      userId: order.userId,
      template: NotificationTemplate.OrderConfirmed,
      variables,
      dedupeKey: `order-confirmed:${order.id}`,
      // A ticket email after the event is over is just noise.
      expiresAt: event.endAt,
    });
    // Optional ticket link by SMS (spec 4). WhatsApp is an open decision and disabled by default.
    if (order.buyer.phone && this.notifications.smsEnabled) {
      await this.notifications.queue({
        channel: NotificationChannel.Sms,
        to: order.buyer.phone,
        userId: order.userId,
        template: NotificationTemplate.TicketLink,
        variables: { eventTitle: event.title, ticketsUrl },
        dedupeKey: `order-sms:${order.id}`,
        expiresAt: event.endAt,
      });
    }
    if (order.buyer.phone && this.notifications.whatsappEnabled) {
      await this.notifications.queue({
        channel: NotificationChannel.WhatsApp,
        to: order.buyer.phone,
        userId: order.userId,
        template: NotificationTemplate.TicketLink,
        variables: { eventTitle: event.title, ticketsUrl },
        dedupeKey: `order-whatsapp:${order.id}`,
        expiresAt: event.endAt,
      });
    }
  }

  async paymentUnfulfillable(order: OrderDocument, eventTitle: string, amountMinor: number): Promise<void> {
    await this.notifications.queue({
      channel: NotificationChannel.Email,
      to: order.buyer.email,
      userId: order.userId,
      template: NotificationTemplate.PaymentUnfulfillable,
      variables: { buyerName: order.buyer.name, orderReference: order.reference, eventTitle, amountMinor },
      dedupeKey: `order-unfulfillable:${order.id}`,
    });
  }
}
