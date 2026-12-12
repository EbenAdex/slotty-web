import { HttpStatus, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, FilterQuery, Model, Types } from 'mongoose';
import {
  ApprovalType,
  EventStatus,
  FeeBearer,
  NotificationChannel,
  OrderStatus,
  PaymentStatus,
  RefundInitiator,
  RefundPolicyType,
  RefundStatus,
  TicketStatus,
} from '../../common/enums';
import { buildPaginationMeta } from '../../common/dto/pagination.dto';
import { PaginationMeta } from '../../common/dto/api-response';
import { AppException, ErrorCode } from '../../common/exceptions/app.exception';
import { TransactionRunner } from '../../database/transaction-runner.service';
import { JobHandler, JobHandlerRegistry, JobName, JobScheduler, QueueName } from '../../jobs/job-scheduler';
import { ApprovalDecisionContext, ApprovalHandler, ApprovalsService } from '../approvals/approvals.service';
import { AuditAction } from '../audit-logs/audit-actions';
import { AuditLogService } from '../audit-logs/audit-log.service';
import { ActorType } from '../audit-logs/schemas/audit-log.schema';
import { Event } from '../events/schemas/event.schema';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationTemplate } from '../notifications/templates';
import { Order, OrderDocument } from '../orders/schemas/order.schema';
import { PaymentProvider } from '../payments/provider/payment-provider';
import { PayoutsService } from '../payouts/payouts.service';
import { Payment } from '../payments/schemas/payment.schema';
import { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import { InventoryService } from '../ticket-types/inventory.service';
import { TicketTypesService } from '../ticket-types/ticket-types.service';
import { Ticket } from '../tickets/schemas/ticket.schema';
import { RefundResponseDto } from './dto/refund.dto';
import { formatNaira } from '../../common/utils/money.util';
import { refundsCloseAt } from '../events/refund-policy.util';
import { Refund, RefundDocument } from './schemas/refund.schema';

const OPEN_STATUSES = [RefundStatus.Requested, RefundStatus.AwaitingSecondApproval, RefundStatus.Approved, RefundStatus.Processing];
const REFUNDABLE_ORDER_STATUSES = [OrderStatus.Paid, OrderStatus.PartiallyRefunded];
const MAX_PROVIDER_ATTEMPTS = 5;

@Injectable()
export class RefundsService implements OnModuleInit, JobHandler, ApprovalHandler {
  private readonly logger = new Logger(RefundsService.name);

  constructor(
    @InjectModel(Refund.name) private readonly refundModel: Model<Refund>,
    @InjectModel(Order.name) private readonly orderModel: Model<Order>,
    @InjectModel(Ticket.name) private readonly ticketModel: Model<Ticket>,
    @InjectModel(Event.name) private readonly eventModel: Model<Event>,
    @InjectModel(Payment.name) private readonly paymentModel: Model<Payment>,
    private readonly provider: PaymentProvider,
    private readonly inventory: InventoryService,
    private readonly ticketTypes: TicketTypesService,
    private readonly approvals: ApprovalsService,
    private readonly settings: PlatformSettingsService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditLogService,
    private readonly jobs: JobScheduler,
    private readonly registry: JobHandlerRegistry,
    private readonly tx: TransactionRunner,
    private readonly payouts: PayoutsService,
  ) {}

  onModuleInit(): void {
    this.registry.register(QueueName.Refunds, this);
    this.approvals.registerHandler(ApprovalType.LargeRefund, this);
  }

  async handle(name: JobName, data: unknown): Promise<void> {
    if (name === JobName.ProcessRefund) await this.process((data as { refundId: string }).refundId);
  }

  // ---- Attendee request ----------------------------------------------------------

  /**
   * Refund request under the order's snapshotted refund policy (spec 4 and 13).
   * Amounts are always computed here; the client only chooses tickets.
   */
  async requestByAttendee(userId: string, orderReference: string, ticketPublicIds: string[] | undefined, reason: string): Promise<RefundDocument> {
    const order = await this.orderModel.findOne({ reference: orderReference, userId: new Types.ObjectId(userId) }).exec();
    if (!order) throw AppException.notFound('Order');
    if (!REFUNDABLE_ORDER_STATUSES.includes(order.status)) throw this.notAllowed('This order cannot be refunded');
    if (order.totalMinor === 0) throw this.notAllowed('Free registrations have nothing to refund');
    const event = await this.eventModel.findById(order.eventId).exec();
    if (!event) throw AppException.notFound('Event');
    this.assertPolicyAllows(order, event.startAt);

    const refund = await this.tx.run(async (session) => {
      // Write to the order so concurrent requests for it conflict and serialise.
      await this.orderModel.updateOne({ _id: order._id }, { $inc: { refundSeq: 1 } }, { session });
      const tickets = await this.selectTickets(order, ticketPublicIds, session);
      const amounts = await this.computeAmounts(order, tickets.map((t) => t.unitPriceMinor), session);
      if (amounts.amountMinor <= 0) throw this.notAllowed('Nothing is refundable on these tickets after non-refundable fees');
      const [created] = await this.refundModel.create(
        [
          {
            orderId: order._id,
            eventId: order.eventId,
            buyerUserId: order.userId,
            hostId: order.hostId,
            ticketIds: tickets.map((t) => t._id),
            amountMinor: amounts.amountMinor,
            hostDeductionMinor: amounts.hostDeductionMinor,
            currency: order.currency,
            reason,
            initiator: RefundInitiator.Attendee,
            requestedBy: new Types.ObjectId(userId),
          },
        ],
        { session },
      );
      await this.audit.record(
        { actorId: userId, actorType: ActorType.User, action: AuditAction.RefundRequested, targetType: 'Refund', targetId: created.id, after: { amountMinor: created.amountMinor, tickets: tickets.length } },
        session,
      );
      return created;
    });
    return refund;
  }

  // ---- Admin decisions -----------------------------------------------------------

  /**
   * First approval. Refunds at or above the configured threshold need a
   * second admin (four-eyes) before money moves.
   */
  async decide(refundId: string, adminId: string, approve: boolean, note?: string, host: { verified?: boolean; note?: string; coverShortfall?: boolean } = {}): Promise<RefundDocument> {
    const { largeRefundThresholdMinor } = await this.settings.get('refunds');
    const shortfallMinor = approve ? await this.hostShortfall(refundId) : 0;
    if (shortfallMinor > 0 && !host.coverShortfall) {
      throw AppException.conflict(
        ErrorCode.HostFundsRequired,
        `The host's escrow does not cover this refund (short by ${formatNaira(shortfallMinor)}). Ask the host to fund it, or approve with coverShortfall to pay it now as a host debt.`,
        { shortfallMinor },
      );
    }
    const result = await this.tx.run(async (session) => {
      const refund = await this.refundModel.findById(refundId).session(session).exec();
      if (!refund) throw AppException.notFound('Refund');
      if (refund.status !== RefundStatus.Requested) throw AppException.conflict(ErrorCode.Conflict, `Refund is already ${refund.status}`);
      // Buyer-requested refunds are confirmed with the host before money moves.
      if (approve && refund.initiator === RefundInitiator.Attendee && host.verified !== true && !refund.hostVerified) {
        throw AppException.unprocessable(ErrorCode.ValidationFailed, 'Confirm the refund with the host first (hostVerified: true, with a hostVerificationNote)');
      }
      const needsSecond = approve && refund.amountMinor >= largeRefundThresholdMinor;
      const next = !approve ? RefundStatus.Rejected : needsSecond ? RefundStatus.AwaitingSecondApproval : RefundStatus.Approved;
      const updated = await this.refundModel
        .findOneAndUpdate(
          { _id: refund._id, status: RefundStatus.Requested },
          {
            $set: {
              status: next,
              decisionNote: note ?? null,
              ...(approve && host.verified === true ? { hostVerified: true, hostVerificationNote: host.note ?? null } : {}),
              ...(approve ? { approvedBy: new Types.ObjectId(adminId) } : { rejectedBy: new Types.ObjectId(adminId) }),
            },
          },
          { new: true, session },
        )
        .exec();
      if (!updated) throw AppException.conflict(ErrorCode.Conflict, 'Refund changed, reload and try again');
      if (needsSecond) {
        await this.approvals.create(
          {
            type: ApprovalType.LargeRefund,
            targetType: 'Refund',
            targetId: refund._id,
            requestedBy: adminId,
            summary: { amountMinor: refund.amountMinor, currency: refund.currency, orderId: String(refund.orderId), reason: refund.reason },
          },
          session,
        );
      }
      await this.audit.record(
        {
          actorId: adminId,
          actorType: ActorType.Admin,
          action: approve ? AuditAction.RefundApproved : AuditAction.RefundRejected,
          targetType: 'Refund',
          targetId: refund.id,
          before: { status: refund.status },
          after: { status: next, note },
          metadata: { amountMinor: refund.amountMinor, secondApprovalRequired: needsSecond, hostVerified: host.verified === true, hostVerificationNote: host.note ?? null, shortfallCoveredMinor: shortfallMinor },
        },
        session,
      );
      return updated;
    });
    if (result.status === RefundStatus.Approved) await this.enqueue(result.id);
    if (result.status === RefundStatus.Rejected) await this.notifyBuyer(result, 'REJECTED', note);
    return result;
  }

  /**
   * Refunds are paid by the host, never by Slotty. For a buyer-requested
   * refund this is how much the host's escrow fails to cover it (0 = fully
   * covered). The pending refund is already held in the balance, so anything
   * owed beyond all escrow is the shortfall: typical after instant settlement
   * or a payout. Cancellation and system refunds are never blocked (buyers
   * must be refunded); any shortfall stays on the host's balance as a debt.
   */
  private async hostShortfall(refundId: string): Promise<number> {
    const refund = await this.refundModel.findById(refundId, { initiator: 1, hostId: 1, hostDeductionMinor: 1 }).lean().exec();
    if (!refund || refund.initiator !== RefundInitiator.Attendee || !refund.hostDeductionMinor) return 0;
    const { owedMinor } = await this.payouts.balance(String(refund.hostId));
    return Math.min(owedMinor, refund.hostDeductionMinor);
  }

  // ---- Host side ---------------------------------------------------------------------

  /**
   * The host confirms a buyer's refund request in the app (instead of an
   * admin phoning them). If the host's escrow covers it and it is below the
   * large-refund threshold, it is approved at once (setting
   * autoApproveHostConfirmed); otherwise it waits for an admin, already
   * marked as host-verified.
   */
  async confirmByHost(refundId: string, hostUserId: string, note?: string): Promise<RefundDocument> {
    const text = `Confirmed by the host in the app${note ? `: ${note.trim()}` : ''}`.slice(0, 1000);
    const confirmed = await this.refundModel
      .findOneAndUpdate(
        { _id: refundId, hostId: new Types.ObjectId(hostUserId), status: RefundStatus.Requested, initiator: RefundInitiator.Attendee },
        { $set: { hostVerified: true, hostVerificationNote: text } },
        { new: true },
      )
      .exec();
    if (!confirmed) throw AppException.notFound('Refund request');
    await this.audit.record({
      actorId: hostUserId,
      actorType: ActorType.User,
      action: AuditAction.RefundHostConfirmed,
      targetType: 'Refund',
      targetId: confirmed.id,
      metadata: { amountMinor: confirmed.amountMinor, hostDeductionMinor: confirmed.hostDeductionMinor, note: note ?? null },
    });

    const { autoApproveHostConfirmed, largeRefundThresholdMinor } = await this.settings.get('refunds');
    if (!autoApproveHostConfirmed || confirmed.amountMinor >= largeRefundThresholdMinor) return confirmed;
    if ((await this.hostShortfall(confirmed.id)) > 0) return confirmed; // Slotty never funds it automatically.
    const approved = await this.refundModel
      .findOneAndUpdate({ _id: confirmed._id, status: RefundStatus.Requested }, { $set: { status: RefundStatus.Approved, decisionNote: 'Auto-approved: host confirmed and escrow covers it' } }, { new: true })
      .exec();
    if (!approved) return confirmed;
    await this.audit.record({
      actorType: ActorType.System,
      action: AuditAction.RefundApproved,
      targetType: 'Refund',
      targetId: approved.id,
      before: { status: RefundStatus.Requested },
      after: { status: RefundStatus.Approved },
      metadata: { amountMinor: approved.amountMinor, autoApproved: true, hostVerified: true },
    });
    await this.enqueue(approved.id);
    return approved;
  }

  // ApprovalHandler: second approval for large refunds.
  async onApproved({ approval, approverId }: ApprovalDecisionContext, session: ClientSession): Promise<void> {
    const updated = await this.refundModel.updateOne(
      { _id: approval.targetId, status: RefundStatus.AwaitingSecondApproval, approvedBy: { $ne: new Types.ObjectId(approverId) } },
      { $set: { status: RefundStatus.Approved, secondApprovedBy: new Types.ObjectId(approverId) } },
      { session },
    );
    if (updated.modifiedCount === 0) {
      throw new AppException(ErrorCode.SelfApprovalNotAllowed, 'The second approval must come from a different admin', HttpStatus.FORBIDDEN);
    }
    await this.audit.record(
      { actorId: approverId, actorType: ActorType.Admin, action: AuditAction.RefundSecondApproved, targetType: 'Refund', targetId: String(approval.targetId) },
      session,
    );
  }

  async onRejected({ approval, approverId, note }: ApprovalDecisionContext, session: ClientSession): Promise<void> {
    await this.refundModel.updateOne(
      { _id: approval.targetId, status: RefundStatus.AwaitingSecondApproval },
      { $set: { status: RefundStatus.Rejected, rejectedBy: new Types.ObjectId(approverId), decisionNote: note ?? null } },
      { session },
    );
    await this.audit.record(
      { actorId: approverId, actorType: ActorType.Admin, action: AuditAction.RefundRejected, targetType: 'Refund', targetId: String(approval.targetId), metadata: { stage: 'second_approval', note } },
      session,
    );
  }

  async afterDecision({ approval }: ApprovalDecisionContext, approved: boolean): Promise<void> {
    const refund = await this.refundModel.findById(approval.targetId).exec();
    if (!refund) return;
    if (approved) await this.enqueue(refund.id);
    else await this.notifyBuyer(refund, 'REJECTED', approval.note ?? undefined);
  }

  // ---- Event-wide refunds (cancellation / suspension) ---------------------------

  /**
   * Refunds every paid order of an event. Rule-based (the event will not
   * happen), so refunds are created already approved and the full remaining
   * amount is returned regardless of the event's refund policy.
   * Valid tickets are cancelled; unpaid checkouts must be released by the caller.
   */
  async refundAllForEvent(eventId: Types.ObjectId, actorId: string | null, reason: string): Promise<number> {
    const orders = await this.orderModel.find({ eventId, status: { $in: REFUNDABLE_ORDER_STATUSES } }).exec();
    const { refundFeesOnCancellation } = await this.settings.get('refunds');
    let created = 0;
    for (const order of orders) {
      const refundId = await this.tx.run(async (session) => {
        await this.orderModel.updateOne({ _id: order._id }, { $inc: { refundSeq: 1 } }, { session });
        const fresh = await this.orderModel.findById(order._id).session(session).exec();
        if (!fresh || !REFUNDABLE_ORDER_STATUSES.includes(fresh.status)) return null;
        const open = await this.refundModel.find({ orderId: order._id, status: { $in: OPEN_STATUSES } }).session(session).exec();
        const openAmount = open.reduce((n, r) => n + r.amountMinor, 0);
        const tickets = await this.ticketModel
          .find({ orderId: order._id, status: { $in: [TicketStatus.Valid, TicketStatus.Used] }, _id: { $nin: open.flatMap((r) => r.ticketIds) } })
          .session(session)
          .exec();
        const paidRemaining = Math.max(0, fresh.totalMinor - fresh.refundedMinor - openAmount);
        // The host pays the face value of every remaining ticket. Fees are kept,
        // unless the setting says Slotty returns them too (Slotty absorbs that part).
        const faceValue = Math.min(tickets.reduce((n, t) => n + t.unitPriceMinor, 0), paidRemaining);
        const hostDeductionMinor = await this.hostShareOf(fresh, faceValue);
        const amountMinor = refundFeesOnCancellation ? paidRemaining : faceValue;
        if (fresh.totalMinor === 0 || amountMinor <= 0) {
          // Free registration: just cancel the tickets.
          await this.ticketModel.updateMany({ orderId: order._id, status: TicketStatus.Valid }, { $set: { status: TicketStatus.Cancelled, cancelledAt: new Date() } }, { session });
          return null;
        }
        const [refund] = await this.refundModel.create(
          [
            {
              orderId: order._id,
              eventId,
              buyerUserId: fresh.userId,
              hostId: fresh.hostId,
              ticketIds: tickets.map((t) => t._id),
              amountMinor,
              hostDeductionMinor,
              currency: fresh.currency,
              reason,
              status: RefundStatus.Approved,
              initiator: actorId ? RefundInitiator.Admin : RefundInitiator.System,
              requestedBy: actorId ? new Types.ObjectId(actorId) : null,
              approvedBy: actorId ? new Types.ObjectId(actorId) : null,
            },
          ],
          { session },
        );
        return refund.id as string;
      });
      if (refundId) {
        created++;
        await this.enqueue(refundId);
      }
    }
    return created;
  }

  // ---- Processing ------------------------------------------------------------------

  /**
   * Executes an approved refund:
   *  1. (transaction) APPROVED -> PROCESSING, void the tickets FIRST so they
   *     cannot be used after money is returned, return them to inventory,
   *     and update the order's refunded totals.
   *  2. Call the provider. If it fails the job retries; tickets stay void.
   *  3. Provider webhook (or immediate response) marks PROCESSED.
   */
  async process(refundId: string): Promise<void> {
    let refund = await this.refundModel.findById(refundId).exec();
    if (!refund) return;
    if (refund.status === RefundStatus.Approved) {
      const ok = await this.applyLedger(refund);
      if (!ok) return;
      refund = await this.refundModel.findById(refundId).exec();
      if (!refund) return;
    }
    if (refund.status !== RefundStatus.Processing || refund.providerRefundId) return;

    const payment = await this.paymentModel
      .findOne({ orderId: refund.orderId, status: { $in: [PaymentStatus.Succeeded, PaymentStatus.RequiresRefund, PaymentStatus.Refunded] } })
      .sort({ createdAt: -1 })
      .exec();
    if (!payment) {
      await this.markFailed(refund, 'No captured payment found for this order');
      return;
    }
    try {
      const result = await this.provider.refund({ transactionReference: payment.reference, amountMinor: refund.amountMinor, note: `Slotty refund ${refund.id}` });
      await this.refundModel.updateOne(
        { _id: refund._id, status: RefundStatus.Processing },
        {
          $set: {
            providerRefundId: result.providerRefundId,
            ...(result.status === 'processed' ? { status: RefundStatus.Processed, processedAt: new Date() } : {}),
            failureReason: null,
          },
          $inc: { attempts: 1 },
        },
      );
      if (result.status === 'processed') await this.onProcessed(refund.id);
    } catch (error) {
      const attempts = refund.attempts + 1;
      await this.refundModel.updateOne({ _id: refund._id }, { $inc: { attempts: 1 }, $set: { failureReason: (error as Error).message.slice(0, 500) } });
      if (attempts >= MAX_PROVIDER_ATTEMPTS) {
        await this.markFailed(refund, (error as Error).message);
        return;
      }
      throw error;
    }
  }

  /** Provider callback for refund status. */
  async handleProviderUpdate(providerRefundId: string, transactionReference: string, status: 'processed' | 'failed' | 'pending'): Promise<void> {
    let refund = providerRefundId ? await this.refundModel.findOne({ providerRefundId }).exec() : null;
    if (!refund && transactionReference) {
      const payment = await this.paymentModel.findOne({ reference: transactionReference }).exec();
      if (payment) refund = await this.refundModel.findOne({ orderId: payment.orderId, status: RefundStatus.Processing }).sort({ createdAt: 1 }).exec();
    }
    if (!refund) {
      this.logger.warn({ msg: 'Refund webhook for unknown refund', providerRefundId, transactionReference });
      return;
    }
    if (status === 'processed') {
      const updated = await this.refundModel.updateOne(
        { _id: refund._id, status: RefundStatus.Processing },
        { $set: { status: RefundStatus.Processed, processedAt: new Date(), providerRefundId: providerRefundId || refund.providerRefundId } },
      );
      if (updated.modifiedCount === 1) await this.onProcessed(refund.id);
    } else if (status === 'failed') {
      await this.markFailed(refund, 'Payment provider reported the refund failed');
    }
  }

  /** Admin retry of a failed refund: back to PROCESSING without re-applying the ledger. */
  async retry(refundId: string, adminId: string): Promise<void> {
    const updated = await this.refundModel.updateOne(
      { _id: refundId, status: RefundStatus.Failed, ledgerApplied: true },
      { $set: { status: RefundStatus.Processing, providerRefundId: null, failureReason: null, attempts: 0 } },
    );
    if (updated.modifiedCount === 0) throw AppException.conflict(ErrorCode.Conflict, 'Only failed refunds can be retried');
    await this.audit.record({ actorId: adminId, actorType: ActorType.Admin, action: AuditAction.RefundApproved, targetType: 'Refund', targetId: refundId, metadata: { retry: true } });
    await this.jobs.enqueue(QueueName.Refunds, JobName.ProcessRefund, { refundId }, { jobId: `refund:${refundId}:retry:${Date.now()}` });
  }

  // ---- Queries -----------------------------------------------------------------------

  async list(filter: FilterQuery<Refund>, page: number, limit: number): Promise<{ items: RefundResponseDto[]; meta: PaginationMeta }> {
    const [items, total] = await Promise.all([
      this.refundModel.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).exec(),
      this.refundModel.countDocuments(filter),
    ]);
    return { items: await this.present(items), meta: buildPaginationMeta(page, limit, total) };
  }

  async present(refunds: RefundDocument[]): Promise<RefundResponseDto[]> {
    const [orders, events, tickets] = await Promise.all([
      this.orderModel.find({ _id: { $in: refunds.map((r) => r.orderId) } }, { reference: 1 }).lean().exec(),
      this.eventModel.find({ _id: { $in: refunds.map((r) => r.eventId) } }, { title: 1 }).lean().exec(),
      this.ticketModel.find({ _id: { $in: refunds.flatMap((r) => r.ticketIds) } }, { publicId: 1 }).lean().exec(),
    ]);
    const refs = new Map(orders.map((o) => [String(o._id), o.reference]));
    const titles = new Map(events.map((e) => [String(e._id), e.title]));
    const publicIds = new Map(tickets.map((t) => [String(t._id), t.publicId]));
    const { largeRefundThresholdMinor } = await this.settings.get('refunds');
    return refunds.map((r) => ({
      id: r.id,
      orderReference: refs.get(String(r.orderId)) ?? '',
      eventId: String(r.eventId),
      eventTitle: titles.get(String(r.eventId)),
      ticketIds: r.ticketIds.map((id) => publicIds.get(String(id)) ?? ''),
      amountMinor: r.amountMinor,
      hostDeductionMinor: r.hostDeductionMinor,
      hostVerified: r.hostVerified ?? false,
      hostVerificationNote: r.hostVerificationNote ?? null,
      currency: r.currency,
      reason: r.reason,
      status: r.status,
      initiator: r.initiator,
      decisionNote: r.decisionNote,
      failureReason: r.failureReason,
      processedAt: r.processedAt,
      requiresSecondApproval: r.initiator === RefundInitiator.Attendee && r.amountMinor >= largeRefundThresholdMinor,
      createdAt: r.createdAt,
    }));
  }

  // ---- Internals ---------------------------------------------------------------------

  private assertPolicyAllows(order: OrderDocument, eventStartAt: Date, now = new Date()): void {
    const policy = order.refundPolicy;
    if (!policy || policy.type === RefundPolicyType.NoRefunds) throw this.notAllowed('This event is non-refundable');
    const closesAt = refundsCloseAt(policy, eventStartAt);
    if (!closesAt || now >= closesAt) {
      throw this.notAllowed(now >= eventStartAt ? 'Refunds close when the event starts' : 'The refund window for this event has closed');
    }
  }

  private async selectTickets(order: OrderDocument, publicIds: string[] | undefined, session: ClientSession) {
    const openRefunds = await this.refundModel.find({ orderId: order._id, status: { $in: OPEN_STATUSES } }, { ticketIds: 1 }).session(session).exec();
    const blocked = new Set(openRefunds.flatMap((r) => r.ticketIds.map(String)));
    const filter: FilterQuery<Ticket> = { orderId: order._id, status: TicketStatus.Valid };
    if (publicIds?.length) filter.publicId = { $in: publicIds };
    const tickets = (await this.ticketModel.find(filter).session(session).exec()).filter((t) => !blocked.has(t.id as string));
    if (tickets.length === 0) throw this.notAllowed('No unused tickets available to refund in this order');
    if (publicIds?.length && tickets.length !== new Set(publicIds).size) {
      throw this.notAllowed('Some selected tickets are used, already refunded or have a refund in progress');
    }
    return tickets;
  }

  /**
   * Refunds are paid by the host. The buyer gets the face value of the
   * selected tickets back; Paystack's processing fee is non-refundable. Never
   * more than the buyer actually paid and has not had back.
   */
  private async computeAmounts(order: OrderDocument, unitPrices: number[], session: ClientSession): Promise<{ amountMinor: number; hostDeductionMinor: number }> {
    const open = await this.refundModel.find({ orderId: order._id, status: { $in: OPEN_STATUSES } }).session(session).exec();
    const openAmount = open.reduce((n, r) => n + r.amountMinor, 0);
    const faceValue = unitPrices.reduce((a, b) => a + b, 0);
    const amount = Math.max(0, Math.min(faceValue, order.totalMinor - order.refundedMinor - openAmount));
    return { amountMinor: amount, hostDeductionMinor: await this.hostShareOf(order, amount) };
  }

  /**
   * What the host repays for a refund of `faceValue`. With the commission
   * waiver (default), Slotty gives up its commission on those tickets, so the
   * host repays exactly what they were allocated for them and a full refund
   * never leaves the host short. Otherwise the host repays the face value.
   */
  private async hostShareOf(order: Pick<Order, 'feeMinor' | 'subtotalMinor' | 'feeBearer'>, faceValue: number): Promise<number> {
    const { waiveCommissionOnRefund } = await this.settings.get('refunds');
    if (!waiveCommissionOnRefund || order.feeBearer !== FeeBearer.Host || order.subtotalMinor <= 0) return faceValue;
    const commission = Math.round((order.feeMinor * faceValue) / order.subtotalMinor);
    return Math.max(0, faceValue - commission);
  }

  /** Step 1 of processing. Returns false if another worker already did it or tickets were used meanwhile. */
  private async applyLedger(refund: RefundDocument): Promise<boolean> {
    const outcome = await this.tx.run(async (session) => {
      const claimed = await this.refundModel
        .findOneAndUpdate({ _id: refund._id, status: RefundStatus.Approved }, { $set: { status: RefundStatus.Processing, ledgerApplied: true } }, { new: true, session })
        .exec();
      if (!claimed) return 'SKIP' as const;
      if (claimed.ticketIds.length > 0) {
        const voided = await this.ticketModel.updateMany(
          { _id: { $in: claimed.ticketIds }, status: { $in: [TicketStatus.Valid, TicketStatus.Used] } },
          { $set: { status: TicketStatus.Refunded, refundedAt: new Date() } },
          { session },
        );
        const event = await this.eventModel.findById(claimed.eventId, { status: 1, endAt: 1 }).session(session).exec();
        // Return unused tickets to sale only while the event can still sell.
        if (event && [EventStatus.Published, EventStatus.SoldOut].includes(event.status) && event.endAt > new Date()) {
          const tickets = await this.ticketModel.find({ _id: { $in: claimed.ticketIds } }, { ticketTypeId: 1 }).session(session).exec();
          const byType = new Map<string, number>();
          tickets.forEach((t) => byType.set(String(t.ticketTypeId), (byType.get(String(t.ticketTypeId)) ?? 0) + 1));
          await this.inventory.returnSold([...byType].map(([id, quantity]) => ({ ticketTypeId: new Types.ObjectId(id), quantity })), session);
        }
        if (voided.matchedCount !== claimed.ticketIds.length) {
          this.logger.warn({ msg: 'Some refund tickets were not voidable', refundId: claimed.id, expected: claimed.ticketIds.length, voided: voided.matchedCount });
        }
      }
      const order = await this.orderModel.findById(claimed.orderId).session(session).exec();
      if (!order) throw new Error(`Order ${String(claimed.orderId)} missing for refund ${claimed.id}`);
      const refundedMinor = order.refundedMinor + claimed.amountMinor;
      const isPaidOrder = REFUNDABLE_ORDER_STATUSES.includes(order.status);
      // Fully refunded once no ticket of the order is left (fees are kept, so refundedMinor stays below totalMinor).
      const ticketsLeft = await this.ticketModel.countDocuments({ orderId: order._id, status: { $in: [TicketStatus.Valid, TicketStatus.Used] } }).session(session);
      const fully = refundedMinor >= order.totalMinor || ticketsLeft === 0;
      const status = !isPaidOrder ? order.status : fully ? OrderStatus.Refunded : OrderStatus.PartiallyRefunded;
      await this.orderModel.updateOne(
        { _id: order._id },
        { $set: { status }, $inc: { refundedMinor: claimed.amountMinor, hostRefundedMinor: claimed.hostDeductionMinor } },
        { session },
      );
      return 'OK' as const;
    });
    if (outcome === 'OK') await this.ticketTypes.refreshEvent(refund.eventId).catch(() => undefined);
    return outcome === 'OK';
  }

  private async onProcessed(refundId: string): Promise<void> {
    const refund = await this.refundModel.findById(refundId).exec();
    if (!refund) return;
    // Mark the payment fully refunded for unfulfilled orders.
    await this.paymentModel.updateOne({ orderId: refund.orderId, status: PaymentStatus.RequiresRefund }, { $set: { status: PaymentStatus.Refunded } });
    await this.audit.recordSafely({ actorType: ActorType.System, action: AuditAction.RefundProcessed, targetType: 'Refund', targetId: refund.id, metadata: { amountMinor: refund.amountMinor } });
    await this.notifyBuyer(refund, 'PROCESSED');
  }

  /** Safety net: approved refunds whose processing job was never queued. Same job id, so never processed twice. */
  async requeueApproved(now = new Date(), batchSize = 200): Promise<number> {
    const stuck = await this.refundModel
      .find({ status: RefundStatus.Approved, updatedAt: { $lte: new Date(now.getTime() - 10 * 60_000) } }, { _id: 1 })
      .sort({ updatedAt: 1 })
      .limit(batchSize)
      .lean()
      .exec();
    for (const r of stuck) await this.enqueue(String(r._id));
    return stuck.length;
  }

  private async markFailed(refund: RefundDocument, reason: string): Promise<void> {
    await this.refundModel.updateOne({ _id: refund._id, status: RefundStatus.Processing }, { $set: { status: RefundStatus.Failed, failureReason: reason.slice(0, 500) } });
    await this.audit.recordSafely({ actorType: ActorType.System, action: AuditAction.RefundFailed, targetType: 'Refund', targetId: refund.id, metadata: { reason } });
    this.logger.error({ msg: 'Refund failed and needs attention', refundId: refund.id, reason });
  }

  private async enqueue(refundId: string): Promise<void> {
    await this.jobs.enqueue(QueueName.Refunds, JobName.ProcessRefund, { refundId }, { jobId: `refund:${refundId}` });
  }

  private async notifyBuyer(refund: RefundDocument, status: string, note?: string): Promise<void> {
    const order = await this.orderModel.findById(refund.orderId, { buyer: 1, userId: 1 }).lean().exec();
    const event = await this.eventModel.findById(refund.eventId, { title: 1 }).lean().exec();
    if (!order) return;
    await this.notifications.queue({
      channel: NotificationChannel.Email,
      to: order.buyer.email,
      userId: order.userId,
      template: NotificationTemplate.RefundUpdate,
      variables: { amountMinor: refund.amountMinor, eventTitle: event?.title ?? '', status, note },
      dedupeKey: `refund:${refund.id}:${status}`,
    });
  }

  private notAllowed(message: string): AppException {
    return AppException.unprocessable(ErrorCode.RefundNotAllowed, message);
  }
}
