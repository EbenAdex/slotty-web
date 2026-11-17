import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { OrderStatus, PaymentStatus } from '../../common/enums';
import { AppException, ErrorCode } from '../../common/exceptions/app.exception';
import { TransactionRunner } from '../../database/transaction-runner.service';
import { JobHandler, JobHandlerRegistry, JobName, QueueName } from '../../jobs/job-scheduler';
import { Payment } from '../payments/schemas/payment.schema';
import { ReservationsService } from '../reservations/reservations.service';
import { TicketTypesService } from '../ticket-types/ticket-types.service';
import { OrderFulfillmentService } from './order-fulfillment.service';
import { Order } from './schemas/order.schema';

/**
 * Releases inventory held by unpaid orders.
 * Triggered by a delayed job per order, with a periodic sweep as safety net
 * (a lost job can never strand inventory for long).
 */
@Injectable()
export class OrderExpiryService implements OnModuleInit, JobHandler {
  private readonly logger = new Logger(OrderExpiryService.name);

  constructor(
    @InjectModel(Order.name) private readonly orderModel: Model<Order>,
    @InjectModel(Payment.name) private readonly paymentModel: Model<Payment>,
    private readonly reservations: ReservationsService,
    private readonly fulfillment: OrderFulfillmentService,
    private readonly ticketTypes: TicketTypesService,
    private readonly registry: JobHandlerRegistry,
    private readonly tx: TransactionRunner,
  ) {}

  onModuleInit(): void {
    this.registry.register(QueueName.Reservations, this);
  }

  async handle(name: JobName, data: unknown): Promise<void> {
    if (name === JobName.ExpireReservation) await this.expireOrder((data as { orderId: string }).orderId);
  }

  /**
   * Expires one order if its reservation lapsed. Before releasing, asks the
   * payment provider whether the buyer actually paid (webhooks can be late),
   * so a paying customer is not refunded unnecessarily.
   */
  async expireOrder(orderId: string, now = new Date()): Promise<'EXPIRED' | 'FULFILLED' | 'SKIPPED'> {
    const order = await this.orderModel.findById(orderId).exec();
    if (!order || order.status !== OrderStatus.AwaitingPayment) return 'SKIPPED';
    if (order.expiresAt && order.expiresAt > now) return 'SKIPPED';

    const payments = await this.paymentModel.find({ orderId: order._id, status: { $in: [PaymentStatus.Initialized, PaymentStatus.Failed] } }).exec();
    for (const payment of payments) {
      try {
        const outcome = await this.fulfillment.confirmPayment(payment.reference, 'RECONCILIATION');
        if (outcome === 'FULFILLED' || outcome === 'ALREADY_FULFILLED') return 'FULFILLED';
      } catch (error) {
        // Provider unreachable: expire anyway. If the payment did succeed, the
        // late-payment path (webhook/reconciliation) fulfils or refunds it.
        this.logger.warn({ msg: 'Could not verify payment before expiry', order: order.reference, error: (error as Error).message });
      }
    }
    return (await this.release(order._id, OrderStatus.Expired, 'EXPIRED')) ? 'EXPIRED' : 'SKIPPED';
  }

  /** Buyer abandons checkout: frees the tickets immediately. */
  async cancelByBuyer(orderId: Types.ObjectId): Promise<void> {
    const released = await this.release(orderId, OrderStatus.Cancelled, 'CANCELLED_BY_BUYER');
    if (!released) throw AppException.unprocessable(ErrorCode.OrderNotPayable, 'This order can no longer be cancelled');
  }

  /** Safety-net sweep for reservations whose expiry job never ran. */
  async sweep(limit = 200): Promise<number> {
    const stale = await this.reservations.findExpiredActive(new Date(Date.now() - 30_000), limit);
    let expired = 0;
    for (const reservation of stale) {
      try {
        if ((await this.expireOrder(String(reservation.orderId))) === 'EXPIRED') expired++;
      } catch (error) {
        this.logger.error({ msg: 'Sweep failed for order', orderId: String(reservation.orderId), error: (error as Error).message });
      }
    }
    return expired;
  }

  private async release(orderId: Types.ObjectId, status: OrderStatus.Expired | OrderStatus.Cancelled, reason: string): Promise<boolean> {
    const result = await this.tx.run(async (session) => {
      const order = await this.orderModel
        .findOneAndUpdate(
          { _id: orderId, status: OrderStatus.AwaitingPayment },
          { $set: { status, failureReason: reason, failedAt: new Date() } },
          { new: true, session },
        )
        .exec();
      if (!order) return null;
      await this.reservations.release(order._id, reason, session);
      return order.eventId;
    });
    if (result) await this.ticketTypes.refreshEvent(result).catch(() => undefined);
    return !!result;
  }
}
