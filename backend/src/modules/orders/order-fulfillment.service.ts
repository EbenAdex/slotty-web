import { DirectorsService } from '../directors/directors.service';
import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, Types } from 'mongoose';
import { OrderStatus, PaymentStatus, RefundInitiator, RefundStatus, SELLABLE_EVENT_STATUSES, SettlementMode } from '../../common/enums';
import { estimatePaystackFeeMinor } from '../../common/utils/money.util';
import { TransactionRunner } from '../../database/transaction-runner.service';
import { JobName, JobScheduler, QueueName } from '../../jobs/job-scheduler';
import { AuditAction } from '../audit-logs/audit-actions';
import { AuditLogService } from '../audit-logs/audit-log.service';
import { ActorType } from '../audit-logs/schemas/audit-log.schema';
import { Event } from '../events/schemas/event.schema';
import { PaymentProvider, VerifiedTransaction } from '../payments/provider/payment-provider';
import { Payment, PaymentDocument } from '../payments/schemas/payment.schema';
import { Refund } from '../refunds/schemas/refund.schema';
import { ReservationsService } from '../reservations/reservations.service';
import { InventoryService, InventoryUnavailableError } from '../ticket-types/inventory.service';
import { TicketTypesService } from '../ticket-types/ticket-types.service';
import { TicketsService } from '../tickets/tickets.service';
import { OrderNotificationsService } from './order-notifications.service';
import { Order, OrderDocument } from './schemas/order.schema';

export type ConfirmationSource = 'WEBHOOK' | 'VERIFY' | 'RECONCILIATION';

export type FulfillmentOutcome =
  | 'FULFILLED'
  | 'ALREADY_FULFILLED'
  | 'NOT_PAID'
  | 'AMOUNT_MISMATCH'
  | 'UNFULFILLABLE_REFUNDED'
  | 'UNKNOWN_REFERENCE';

/** Orders a late or duplicate payment may still be fulfilled from. */
const FULFILLABLE_FROM = [OrderStatus.AwaitingPayment, OrderStatus.Expired, OrderStatus.Failed, OrderStatus.Pending];

class EventNotSellableError extends Error {}

/**
 * Turns a confirmed payment into tickets, exactly once.
 *
 * Trust: a payment counts as successful only after the server verifies it
 * with the provider (GET /transaction/verify), whatever triggered the check
 * (webhook, buyer's return to the site, or reconciliation). The buyer's
 * browser redirect alone never fulfils an order.
 *
 * Idempotency: the order moves to PAID with a compare-and-set on its status
 * inside the same transaction that converts inventory and issues tickets.
 * A duplicate webhook finds the order already PAID and does nothing; even
 * if two raced, the unique (orderId, seq) ticket index would abort one.
 */
@Injectable()
export class OrderFulfillmentService {
  private readonly logger = new Logger(OrderFulfillmentService.name);

  constructor(
    @InjectModel(Order.name) private readonly orderModel: Model<Order>,
    @InjectModel(Payment.name) private readonly paymentModel: Model<Payment>,
    @InjectModel(Refund.name) private readonly refundModel: Model<Refund>,
    @InjectModel(Event.name) private readonly eventModel: Model<Event>,
    private readonly provider: PaymentProvider,
    private readonly reservations: ReservationsService,
    private readonly inventory: InventoryService,
    private readonly tickets: TicketsService,
    private readonly ticketTypes: TicketTypesService,
    private readonly audit: AuditLogService,
    private readonly jobs: JobScheduler,
    private readonly notifications: OrderNotificationsService,
    private readonly tx: TransactionRunner,
    private readonly directors: DirectorsService,
  ) {}

  async confirmPayment(reference: string, source: ConfirmationSource): Promise<FulfillmentOutcome> {
    const payment = await this.paymentModel.findOne({ reference }).exec();
    if (!payment) {
      this.logger.warn({ msg: 'Payment confirmation for unknown reference', reference, source });
      return 'UNKNOWN_REFERENCE';
    }
    const order = await this.orderModel.findById(payment.orderId).exec();
    if (!order) return 'UNKNOWN_REFERENCE';
    if (order.status === OrderStatus.Paid || order.status === OrderStatus.PartiallyRefunded || order.status === OrderStatus.Refunded) {
      return 'ALREADY_FULFILLED';
    }
    if (payment.status === PaymentStatus.RequiresRefund || payment.status === PaymentStatus.Refunded) return 'UNFULFILLABLE_REFUNDED';

    const verified = await this.provider.verifyTransaction(reference);
    if (verified.status !== 'success') {
      await this.recordNonSuccess(payment, verified);
      return 'NOT_PAID';
    }
    // Record that the buyer was charged before anything else can fail, so a
    // charged order without tickets always shows up as stuck for admins.
    await this.markProviderPaid(order._id, verified.paidAt ?? new Date());

    // Amount or currency differs from what we asked for: never issue tickets.
    if (verified.amountMinor !== payment.amountMinor || verified.currency !== payment.currency) {
      await this.handleUnfulfillable(order, payment, verified, 'AMOUNT_MISMATCH', source);
      return 'AMOUNT_MISMATCH';
    }

    try {
      const fulfilled = await this.tx.run(async (session) => this.fulfil(order._id, payment, verified, source, session));
      if (!fulfilled) return 'ALREADY_FULFILLED';
    } catch (error) {
      if (error instanceof InventoryUnavailableError || error instanceof EventNotSellableError) {
        await this.handleUnfulfillable(order, payment, verified, error instanceof InventoryUnavailableError ? 'SOLD_OUT_AFTER_PAYMENT' : 'EVENT_NOT_AVAILABLE', source);
        return 'UNFULFILLABLE_REFUNDED';
      }
      throw error;
    }

    const paidOrder = await this.orderModel.findById(order._id).exec();
    const event = await this.eventModel.findById(order.eventId).exec();
    if (paidOrder && event) await this.notifications.orderConfirmed(paidOrder, event);
    await this.ticketTypes.refreshEvent(order.eventId).catch(() => undefined);
    return 'FULFILLED';
  }

  /** Sets providerPaidAt once (first report wins). */
  async markProviderPaid(orderId: Types.ObjectId, at: Date): Promise<void> {
    await this.orderModel.updateOne({ _id: orderId, providerPaidAt: null }, { $set: { providerPaidAt: at } });
  }

  /** A signed charge.success webhook arrived: flag the order even if verification later fails. */
  async markProviderPaidByReference(reference: string): Promise<void> {
    const payment = await this.paymentModel.findOne({ reference }, { orderId: 1 }).lean().exec();
    if (payment) await this.markProviderPaid(payment.orderId, new Date());
  }

  /**
   * Fallback to the webhook for the payment return page: while an order is
   * still unpaid (PENDING / AWAITING_PAYMENT, or EXPIRED after a late
   * payment), ask Paystack directly (GET /transaction/verify/:reference) for
   * its recent payment attempts, so tickets and the QR email never wait on a
   * delayed or lost webhook. Errors are logged, never thrown to the buyer.
   */
  async verifyUnpaidOrder(order: OrderDocument): Promise<FulfillmentOutcome | null> {
    if (![OrderStatus.Pending, OrderStatus.AwaitingPayment, OrderStatus.Expired].includes(order.status)) return null;
    const attempts = await this.paymentModel
      .find({ orderId: order._id, status: { $in: [PaymentStatus.Initialized, PaymentStatus.Failed, PaymentStatus.Abandoned] } }, { reference: 1 })
      .sort({ createdAt: -1 })
      .limit(3)
      .lean()
      .exec();
    let last: FulfillmentOutcome | null = null;
    for (const attempt of attempts) {
      try {
        last = await this.confirmPayment(attempt.reference, 'VERIFY');
      } catch (error) {
        this.logger.warn({ msg: 'Verify fallback failed', order: order.reference, reference: attempt.reference, error: (error as Error).message });
        continue;
      }
      if (last !== 'NOT_PAID' && last !== 'UNKNOWN_REFERENCE') break;
    }
    return last;
  }

  /** Returns false when another process already fulfilled the order. */
  private async fulfil(
    orderId: Types.ObjectId,
    payment: PaymentDocument,
    verified: VerifiedTransaction,
    source: ConfirmationSource,
    session: ClientSession,
  ): Promise<boolean> {
    const now = new Date();
    // Paystack's processing fee comes out of the host's share (the buyer's
    // Slotty fee is Slotty's). Use the fee Paystack actually charged; estimate
    // only if verification did not report it.
    const paystackFeeMinor = verified.feesMinor ?? estimatePaystackFeeMinor(verified.amountMinor);
    if (verified.feesMinor === null) this.logger.warn({ msg: 'Paystack did not report fees; using estimate', reference: payment.reference, paystackFeeMinor });
    // Paystack's verification is the truth on whether the payment was split to the host (instant settlement).
    const instant = !!verified.subaccountCode;
    const hostNet = { $max: [0, { $subtract: [{ $subtract: ['$totalMinor', '$feeMinor'] }, paystackFeeMinor] }] };
    const order = await this.orderModel
      .findOneAndUpdate(
        { _id: orderId, status: { $in: FULFILLABLE_FROM } },
        [
          {
            $set: {
              status: { $literal: OrderStatus.Paid },
              paidAt: verified.paidAt ?? now,
              paymentReference: { $literal: payment.reference },
              failureReason: null,
              paystackFeeMinor,
              // Host allocation = what the buyer paid - Slotty's fee - Paystack's fee.
              // Escrow: held per event. Instant: already settled to the host's bank by Paystack.
              hostNetMinor: hostNet,
              settlementMode: { $literal: instant ? SettlementMode.Instant : SettlementMode.Escrow },
              // Paystack settled to the host: total - Slotty's share (fee + reserve) - Paystack's fee.
              // The reserve part of the allocation stays in escrow.
              directSettledMinor: instant
                ? { $max: [0, { $subtract: [{ $subtract: ['$totalMinor', payment.splitTransactionChargeMinor ?? '$feeMinor'] }, paystackFeeMinor] }] }
                : 0,
            },
          },
        ],
        { new: true, session },
      )
      .exec();
    if (!order) return false;

    const event = await this.eventModel.findById(order.eventId, { status: 1, endAt: 1 }).session(session).exec();
    if (!event || !SELLABLE_EVENT_STATUSES.includes(event.status) || event.endAt <= now) throw new EventNotSellableError();

    // Normal path: the reservation is still active. Late path (reservation
    // already expired): take stock again under the same hard-limit rule.
    const converted = await this.reservations.convert(order._id, session);
    if (!converted) {
      await this.inventory.sellWithoutReservation(order.items.map((i) => ({ ticketTypeId: i.ticketTypeId, quantity: i.quantity })), session, now);
    }
    await this.tickets.issueForOrder(order, session);
    await this.paymentModel.updateOne(
      { _id: payment._id },
      {
        $set: {
          status: PaymentStatus.Succeeded,
          paidAt: verified.paidAt ?? now,
          paidAmountMinor: verified.amountMinor,
          providerFeeMinor: paystackFeeMinor,
          providerTransactionId: verified.providerTransactionId,
          channel: verified.channel,
          gatewayResponse: verified.gatewayResponse,
          confirmedVia: source,
        },
      },
      { session },
    );
    // Director code: the use counts (and is attributed) only now that the order is paid.
    await this.directors.recordPaidCheckout(order, session);
    return true;
  }

  /**
   * Money arrived but tickets cannot be issued (sold out after the
   * reservation expired, event cancelled/suspended, or amount mismatch).
   * Marks the order failed, records a system refund for exactly what was
   * received, and queues it. The status compare-and-set makes this run once.
   */
  private async handleUnfulfillable(
    order: OrderDocument,
    payment: PaymentDocument,
    verified: VerifiedTransaction,
    reason: 'AMOUNT_MISMATCH' | 'SOLD_OUT_AFTER_PAYMENT' | 'EVENT_NOT_AVAILABLE',
    source: ConfirmationSource,
  ): Promise<void> {
    const refundId = await this.tx.run(async (session) => {
      const claimed = await this.paymentModel.findOneAndUpdate(
        { _id: payment._id, status: { $in: [PaymentStatus.Initialized, PaymentStatus.Failed, PaymentStatus.Abandoned] } },
        {
          $set: {
            status: PaymentStatus.RequiresRefund,
            paidAmountMinor: verified.amountMinor,
            providerTransactionId: verified.providerTransactionId,
            paidAt: verified.paidAt,
            confirmedVia: source,
            failureReason: reason,
          },
        },
        { new: true, session },
      );
      if (!claimed) return null;
      // Release any hold still active and close the order.
      await this.reservations.release(order._id, reason, session);
      // A split payment already settled the host's portion to them; the full
      // refund comes from Slotty, so that portion is recovered from the host.
      const directSettledMinor = verified.subaccountCode
        ? Math.max(
            0,
            verified.amountMinor - (payment.splitTransactionChargeMinor ?? order.feeMinor) - (verified.feesMinor ?? estimatePaystackFeeMinor(verified.amountMinor)),
          )
        : 0;
      await this.orderModel.updateOne(
        { _id: order._id, status: { $in: FULFILLABLE_FROM } },
        {
          $set: {
            status: OrderStatus.Failed,
            failedAt: new Date(),
            failureReason: reason,
            ...(verified.subaccountCode ? { settlementMode: SettlementMode.Instant, directSettledMinor } : {}),
          },
        },
        { session },
      );
      if (verified.amountMinor <= 0) return null;
      const [refund] = await this.refundModel.create(
        [
          {
            orderId: order._id,
            eventId: order.eventId,
            buyerUserId: order.userId,
            hostId: order.hostId,
            ticketIds: [],
            amountMinor: verified.amountMinor,
            hostDeductionMinor: 0,
            currency: verified.currency,
            reason: `Automatic refund: ${reason}`,
            status: RefundStatus.Approved,
            initiator: RefundInitiator.System,
          },
        ],
        { session },
      );
      await this.audit.record(
        {
          actorType: ActorType.System,
          action: reason === 'AMOUNT_MISMATCH' ? AuditAction.PaymentAmountMismatch : AuditAction.PaymentUnfulfillable,
          targetType: 'Order',
          targetId: order.id,
          metadata: { reference: payment.reference, expectedMinor: payment.amountMinor, receivedMinor: verified.amountMinor, currency: verified.currency, reason, refundId: refund.id },
        },
        session,
      );
      return refund.id as string;
    });
    if (!refundId) return;
    this.logger.warn({ msg: 'Paid order could not be fulfilled; automatic refund queued', order: order.reference, reason });
    await this.jobs.enqueue(QueueName.Refunds, JobName.ProcessRefund, { refundId }, { jobId: `refund:${refundId}` });
    const event = await this.eventModel.findById(order.eventId, { title: 1 }).lean().exec();
    await this.notifications.paymentUnfulfillable(order, event?.title ?? 'your event', verified.amountMinor);
    await this.ticketTypes.refreshEvent(order.eventId).catch(() => undefined);
  }

  private async recordNonSuccess(payment: PaymentDocument, verified: VerifiedTransaction): Promise<void> {
    // A "failed" attempt is not final on Paystack (the buyer can retry on the
    // same page), so the order stays payable until its reservation expires.
    const status = verified.status === 'failed' ? PaymentStatus.Failed : verified.status === 'abandoned' ? PaymentStatus.Abandoned : null;
    if (!status) return;
    await this.paymentModel.updateOne(
      { _id: payment._id, status: { $in: [PaymentStatus.Initialized, PaymentStatus.Failed, PaymentStatus.Abandoned] } },
      { $set: { status, gatewayResponse: verified.gatewayResponse } },
    );
  }
}

