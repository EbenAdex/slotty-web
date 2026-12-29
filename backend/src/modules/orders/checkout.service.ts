import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, mongo, Types } from 'mongoose';
import { OrderStatus, PaymentStatus } from '../../common/enums';
import { AppException, ErrorCode } from '../../common/exceptions/app.exception';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { randomReadableCode } from '../../common/utils/crypto.util';
import { normalizeEmail, normalizePhone } from '../../common/utils/identity.util';
import { addSeconds } from '../../common/utils/misc.util';
import { calculateOrderFees } from '../../common/utils/money.util';
import { AppConfig } from '../../config/configuration';
import { TransactionRunner } from '../../database/transaction-runner.service';
import { JobName, JobScheduler, QueueName } from '../../jobs/job-scheduler';
import { DirectorsService } from '../directors/directors.service';
import { EventsService } from '../events/events.service';
import { EventDocument, QuestionType } from '../events/schemas/event.schema';
import { HostsService } from '../hosts/hosts.service';
import { PaymentProvider } from '../payments/provider/payment-provider';
import { Payment } from '../payments/schemas/payment.schema';
import { PayoutsService } from '../payouts/payouts.service';
import { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import { ReservationsService } from '../reservations/reservations.service';
import { TicketTypeDocument } from '../ticket-types/schemas/ticket-type.schema';
import { TicketTypesService } from '../ticket-types/ticket-types.service';
import { InventoryService, InventoryUnavailableError } from '../ticket-types/inventory.service';
import { TicketsService } from '../tickets/tickets.service';
import { UsersService } from '../users/users.service';
import { CheckoutDto, CheckoutResponseDto, PaymentInstructionsDto } from './dto/order.dto';
import { OrderNotificationsService } from './order-notifications.service';
import { toOrderResponse } from './order.presenter';
import { Order, OrderDocument } from './schemas/order.schema';

const IDEMPOTENCY_KEY_RE = /^[A-Za-z0-9_-]{8,100}$/;

interface PricedLine {
  ticketType: TicketTypeDocument;
  quantity: number;
}

@Injectable()
export class CheckoutService {
  private readonly logger = new Logger(CheckoutService.name);

  constructor(
    @InjectModel(Order.name) private readonly orderModel: Model<Order>,
    @InjectModel(Payment.name) private readonly paymentModel: Model<Payment>,
    private readonly events: EventsService,
    private readonly ticketTypes: TicketTypesService,
    private readonly inventory: InventoryService,
    private readonly reservations: ReservationsService,
    private readonly tickets: TicketsService,
    private readonly users: UsersService,
    private readonly settings: PlatformSettingsService,
    private readonly payments: PaymentProvider,
    private readonly jobs: JobScheduler,
    private readonly orderNotifications: OrderNotificationsService,
    private readonly tx: TransactionRunner,
    private readonly config: ConfigService<AppConfig, true>,
    private readonly hosts: HostsService,
    private readonly payouts: PayoutsService,
    private readonly directors: DirectorsService,
  ) {}

  /**
   * Checkout flow:
   *  1. Validate the event, ticket types, sale windows, per-order limits and answers.
   *  2. Resolve the buyer (signed-in user, or guest matched/created by email).
   *  3. Price everything from the database (client amounts are never accepted).
   *  4. In ONE transaction: create the order and reserve inventory atomically
   *     (or, for free orders, sell and issue tickets immediately).
   *  5. After commit: schedule reservation expiry and initialise payment.
   */
  async checkout(dto: CheckoutDto, authUser: AuthUser | undefined, idempotencyKey: string | undefined): Promise<CheckoutResponseDto> {
    if (idempotencyKey !== undefined && !IDEMPOTENCY_KEY_RE.test(idempotencyKey)) {
      throw AppException.badRequest(ErrorCode.ValidationFailed, 'Idempotency-Key must be 8-100 characters of letters, digits, - or _');
    }
    const event = await this.events.getById(dto.eventId);
    this.events.assertSellable(event);
    const checkoutRules = await this.settings.get('checkout');
    const lines = await this.priceLines(event, dto, checkoutRules.maxTicketsPerOrder);
    const answers = this.validateAnswers(event, dto.answers ?? []);

    // Buyer identity: a signed-in buyer always owns the order. Guests are
    // matched by email so the same person is never counted twice.
    const email = normalizeEmail(dto.buyer.email);
    const phone = dto.buyer.phone ? normalizePhone(dto.buyer.phone) : null;
    if (dto.buyer.phone && !phone) throw AppException.badRequest(ErrorCode.ValidationFailed, 'Phone number is not valid');
    const buyerUserId = authUser ? authUser.id : (await this.users.resolveForCheckout({ name: dto.buyer.name, email, phone })).user.id;

    if (idempotencyKey) {
      const existing = await this.orderModel.findOne({ userId: new Types.ObjectId(buyerUserId), idempotencyKey }).exec();
      if (existing) return this.replay(existing, dto.eventId);
    }
    await this.assertPendingLimit(buyerUserId, event._id);

    const fees = await this.settings.get('fees');
    const feeLines = lines.map((l) => ({ unitPriceMinor: l.ticketType.priceMinor, quantity: l.quantity }));
    // Director code: re-checked here (never trust the client's preview); the fee is recomputed at its discounted rate.
    const director = dto.directorCode ? await this.directors.requireUsable(dto.directorCode, 'checkout') : null;
    if (director) await this.directors.assertCheckoutCapacity(director);
    const discount = director ? this.directors.discountFees(feeLines, fees, event.feeBearer, director.code) : null;
    const breakdown = discount ? discount.breakdown : calculateOrderFees(feeLines, fees, event.feeBearer);
    const isFree = breakdown.totalMinor === 0;
    // Each order stores its own expiry, so changing the hold time never affects existing checkouts.
    const expiresAt = addSeconds(new Date(), checkoutRules.reservationHoldMinutes * 60);
    const inventoryLines = lines.map((l) => ({ ticketTypeId: l.ticketType._id, quantity: l.quantity }));

    let order: OrderDocument;
    try {
      order = await this.tx.run(async (session) => {
        const [created] = await this.orderModel.create(
          [
            {
              reference: `SLT-${randomReadableCode(10)}`,
              userId: new Types.ObjectId(buyerUserId),
              eventId: event._id,
              hostId: event.hostId,
              items: lines.map((l) => ({
                ticketTypeId: l.ticketType._id,
                name: l.ticketType.name,
                unitPriceMinor: l.ticketType.priceMinor,
                quantity: l.quantity,
              })),
              buyer: { name: dto.buyer.name.trim(), email, phone },
              answers,
              subtotalMinor: breakdown.subtotalMinor,
              feeMinor: breakdown.feeMinor,
              processingFeeMinor: breakdown.processingFeeMinor,
              totalMinor: breakdown.totalMinor,
              hostNetMinor: breakdown.hostNetMinor,
              feeBearer: breakdown.feeBearer,
              currency: event.currency,
              ticketCount: inventoryLines.reduce((n, l) => n + l.quantity, 0),
              status: isFree ? OrderStatus.Paid : OrderStatus.AwaitingPayment,
              idempotencyKey: idempotencyKey ?? null,
              expiresAt: isFree ? null : expiresAt,
              paidAt: isFree ? new Date() : null,
              refundPolicy: event.refundPolicy,
              directorCode: director?.code.code ?? null,
              directorId: director?.director._id ?? null,
              directorCodeId: director?.code._id ?? null,
              standardFeeMinor: discount?.originalFeeMinor ?? null,
            },
          ],
          { session },
        );
        // Free orders are paid now, so the code use counts now; paid orders count when payment is confirmed.
        if (isFree && director) await this.directors.recordPaidCheckout(created, session);
        if (isFree) {
          // Free registration follows the same hard limit, but converts straight to sold.
          await this.inventory.sellWithoutReservation(inventoryLines, session);
          await this.tickets.issueForOrder(created, session);
        } else {
          await this.reservations.create({ orderId: created._id, eventId: event._id, lines: inventoryLines, expiresAt }, session);
        }
        return created;
      });
    } catch (error) {
      if (error instanceof InventoryUnavailableError) {
        throw AppException.conflict(ErrorCode.CapacityExceeded, 'Not enough tickets left', { ticketTypeId: error.ticketTypeId });
      }
      if (error instanceof mongo.MongoServerError && error.code === 11000 && idempotencyKey) {
        const existing = await this.orderModel.findOne({ userId: new Types.ObjectId(buyerUserId), idempotencyKey }).exec();
        if (existing) return this.replay(existing, dto.eventId);
      }
      throw error;
    }

    await this.ticketTypes.refreshEvent(event._id).catch((e: unknown) => this.logger.warn(`Availability refresh failed: ${(e as Error).message}`));

    if (isFree) {
      await this.orderNotifications.orderConfirmed(order, event);
      return { order: toOrderResponse(order, event.title), payment: null };
    }

    await this.jobs.enqueue(
      QueueName.Reservations,
      JobName.ExpireReservation,
      { orderId: order.id },
      { delayMs: Math.max(0, expiresAt.getTime() - Date.now()) + 5_000, jobId: `expire:${order.id}` },
    );
    const payment = await this.initializePayment(order, event);
    return { order: toOrderResponse(order, event.title), payment };
  }

  /** Returns existing payment instructions for an unpaid order (e.g. buyer closed the payment page). */
  async resumePayment(order: OrderDocument): Promise<PaymentInstructionsDto> {
    if (order.status !== OrderStatus.AwaitingPayment || !order.expiresAt || order.expiresAt <= new Date()) {
      throw AppException.unprocessable(ErrorCode.OrderNotPayable, 'This order can no longer be paid. Please start a new checkout.');
    }
    const payment = await this.paymentModel.findOne({ orderId: order._id, status: PaymentStatus.Initialized }).sort({ createdAt: -1 }).exec();
    if (payment?.authorizationUrl && payment.accessCode) {
      return this.instructions(payment.reference, payment.authorizationUrl, payment.accessCode);
    }
    return this.initializePayment(order, await this.events.getById(order.eventId));
  }

  private async initializePayment(order: OrderDocument, event: EventDocument): Promise<PaymentInstructionsDto> {
    // Paystack references must be unique per attempt. The attempt number is
    // allocated atomically on the order, so concurrent attempts (e.g. two
    // requests with the same Idempotency-Key) never share a reference. Orders
    // from before this counter existed start after their existing payments.
    const existing = await this.paymentModel.countDocuments({ orderId: order._id });
    const claimed = await this.orderModel
      .findOneAndUpdate(
        { _id: order._id },
        [{ $set: { paymentAttempts: { $add: [{ $max: [{ $ifNull: ['$paymentAttempts', 0] }, existing] }, 1] } } }],
        { new: true, projection: { paymentAttempts: 1 } },
      )
      .lean()
      .exec();
    const attemptNumber = claimed?.paymentAttempts ?? existing + 1;
    const reference = attemptNumber === 1 ? order.reference : `${order.reference}-${attemptNumber}`;
    try {
      const split = await this.splitFor(order);
      // Escrow (no split): the whole payment settles to Slotty; the host's share is held per event and paid out after it ends.
      // Instant (split): Slotty's fee settles to Slotty, the host's share straight to the host's bank.
      const init = await this.payments.initializeTransaction({
        ...(split ? { split } : {}),
        reference,
        amountMinor: order.totalMinor,
        currency: order.currency,
        email: order.buyer.email,
        callbackUrl: `${this.config.get('frontendUrl', { infer: true })}/checkout/complete?reference=${encodeURIComponent(order.reference)}`,
        metadata: { orderReference: order.reference, eventId: String(order.eventId), eventTitle: event.title.slice(0, 100), ticketCount: order.ticketCount },
      });
      await this.paymentModel.create({
        orderId: order._id,
        provider: this.payments.name,
        reference,
        amountMinor: order.totalMinor,
        currency: order.currency,
        authorizationUrl: init.authorizationUrl,
        accessCode: init.accessCode,
        splitSubaccountCode: split?.subaccountCode ?? null,
        splitTransactionChargeMinor: split?.transactionChargeMinor ?? null,
        // First reconciliation re-check (lost webhook / buyer never returned).
        nextCheckAt: new Date(Date.now() + 15 * 60_000),
      });
      await this.orderModel.updateOne({ _id: order._id }, { $set: { paymentReference: reference } });
      return this.instructions(reference, init.authorizationUrl, init.accessCode);
    } catch (error) {
      // The first attempt could not start: give the tickets back now instead of holding them.
      // Later attempts (resumes, concurrent replays) never cancel the order.
      if (attemptNumber === 1) {
        await this.tx
          .run(async (session) => {
            const released = await this.reservations.release(order._id, 'PAYMENT_INIT_FAILED', session);
            if (released) {
              await this.orderModel.updateOne(
                { _id: order._id, status: OrderStatus.AwaitingPayment },
                { $set: { status: OrderStatus.Failed, failedAt: new Date(), failureReason: 'PAYMENT_INIT_FAILED' } },
                { session },
              );
            }
          })
          .catch((e: unknown) => this.logger.error({ msg: 'Failed to release after payment init error', order: order.reference, error: (e as Error).message }));
        await this.ticketTypes.refreshEvent(order.eventId).catch(() => undefined);
      }
      throw error;
    }
  }

  /**
   * Instant settlement split for this payment attempt, or null for escrow.
   * Escrow is the fallback whenever anything is off: the platform switch, the
   * host's opt-in/verification/subaccount, or an unpaid debt from refunds on
   * earlier instant sales (escrowed sales then repay it).
   */
  private async splitFor(order: OrderDocument): Promise<{ subaccountCode: string; transactionChargeMinor: number } | null> {
    const payoutSettings = await this.settings.get('payouts');
    if (!payoutSettings.instantSettlementEnabled) return null;
    // Slotty's share must be positive and leave something for the host.
    if (order.feeMinor <= 0 || order.totalMinor - order.feeMinor - (order.processingFeeMinor ?? 0) <= 0) return null;
    try {
      const subaccountCode = await this.hosts.instantSettlementSubaccountFor(order.hostId);
      if (!subaccountCode) return null;
      const { owedMinor } = await this.payouts.balance(String(order.hostId));
      if (owedMinor > 0) return null;
      // Slotty's share of the split = its fee + the reserve it keeps in escrow until after the event.
      const reserveMinor = Math.round((Math.max(0, order.hostNetMinor) * payoutSettings.instantReservePercent) / 100);
      return { subaccountCode, transactionChargeMinor: order.feeMinor + reserveMinor };
    } catch (error) {
      this.logger.warn({ msg: 'Instant settlement check failed; using escrow', order: order.reference, error: (error as Error).message });
      return null;
    }
  }

  private instructions(reference: string, authorizationUrl: string, accessCode: string): PaymentInstructionsDto {
    return { provider: this.payments.name, authorizationUrl, accessCode, reference, publicKey: this.config.get('paystack', { infer: true }).publicKey };
  }

  /** Idempotent replay: same key returns the original order (and payment link if still payable). */
  private async replay(order: OrderDocument, eventId: string): Promise<CheckoutResponseDto> {
    if (String(order.eventId) !== eventId) {
      throw AppException.conflict(ErrorCode.Conflict, 'This Idempotency-Key was already used for a different checkout');
    }
    const event = await this.events.getById(order.eventId);
    let payment: PaymentInstructionsDto | null = null;
    if (order.status === OrderStatus.AwaitingPayment && order.expiresAt && order.expiresAt > new Date()) {
      payment = await this.resumePayment(order);
    }
    return { order: toOrderResponse(order, event.title), payment };
  }

  private async priceLines(event: EventDocument, dto: CheckoutDto, maxTicketsPerOrder: number): Promise<PricedLine[]> {
    const merged = new Map<string, number>();
    for (const item of dto.items) merged.set(item.ticketTypeId, (merged.get(item.ticketTypeId) ?? 0) + item.quantity);
    const total = [...merged.values()].reduce((a, b) => a + b, 0);
    if (total > maxTicketsPerOrder) {
      throw AppException.badRequest(ErrorCode.OrderQuantityInvalid, `At most ${maxTicketsPerOrder} tickets per order`);
    }
    const types = await this.ticketTypes.listForEvent(event._id);
    const byId = new Map(types.map((t) => [t.id as string, t]));
    const now = new Date();
    const lines: PricedLine[] = [];
    for (const [ticketTypeId, quantity] of merged) {
      const tt = byId.get(ticketTypeId);
      if (!tt) throw AppException.badRequest(ErrorCode.ValidationFailed, 'A selected ticket type does not belong to this event');
      if (!tt.isActive) throw AppException.unprocessable(ErrorCode.TicketTypeNotOnSale, `${tt.name} is not on sale`);
      if (tt.salesStartAt && tt.salesStartAt > now) throw AppException.unprocessable(ErrorCode.TicketTypeNotOnSale, `${tt.name} sales have not started`);
      if ((tt.salesEndAt ?? event.startAt) <= now) throw AppException.unprocessable(ErrorCode.TicketTypeNotOnSale, `${tt.name} sales have ended`);
      if (quantity < tt.minPerOrder || quantity > tt.maxPerOrder) {
        throw AppException.badRequest(
          ErrorCode.OrderQuantityInvalid,
          `${tt.name}: choose between ${tt.minPerOrder} and ${tt.maxPerOrder} tickets`,
        );
      }
      lines.push({ ticketType: tt, quantity });
    }
    return lines;
  }

  private validateAnswers(event: EventDocument, answers: { key: string; value: string }[]): { key: string; value: string }[] {
    const byKey = new Map(answers.map((a) => [a.key, a.value.trim()]));
    const result: { key: string; value: string }[] = [];
    for (const q of event.customQuestions) {
      const value = byKey.get(q.key);
      if (!value) {
        if (q.required) throw AppException.badRequest(ErrorCode.ValidationFailed, `Please answer: ${q.label}`, { question: q.key });
        continue;
      }
      if (q.type === QuestionType.Select && !q.options.includes(value)) {
        throw AppException.badRequest(ErrorCode.ValidationFailed, `Invalid answer for: ${q.label}`, { question: q.key });
      }
      if (q.type === QuestionType.Number && !/^-?\d+(\.\d+)?$/.test(value)) {
        throw AppException.badRequest(ErrorCode.ValidationFailed, `${q.label} must be a number`, { question: q.key });
      }
      result.push({ key: q.key, value });
    }
    // Answers to unknown questions are dropped, never stored.
    return result;
  }

  /** Anti-hoarding: limits how many unpaid checkouts one buyer can hold for one event. */
  private async assertPendingLimit(userId: string, eventId: Types.ObjectId): Promise<void> {
    const { maxPendingOrdersPerBuyerPerEvent } = await this.settings.get('checkout');
    const pending = await this.orderModel.countDocuments({
      userId: new Types.ObjectId(userId),
      eventId,
      status: OrderStatus.AwaitingPayment,
      expiresAt: { $gt: new Date() },
    });
    if (pending >= maxPendingOrdersPerBuyerPerEvent) {
      throw new AppException(
        ErrorCode.TooManyPendingOrders,
        'You already have unpaid checkouts for this event. Complete or cancel them first.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }
}
