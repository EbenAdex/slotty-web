import { HttpStatus, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, FilterQuery, Model, Types } from 'mongoose';
import {
  ApprovalType,
  EventStatus,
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
import { Payment } from '../payments/schemas/payment.schema';
import { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import { InventoryService } from '../ticket-types/inventory.service';
import { TicketTypesService } from '../ticket-types/ticket-types.service';
import { Ticket } from '../tickets/schemas/ticket.schema';
import { RefundResponseDto } from './dto/refund.dto';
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
  async decide(refundId: string, adminId: string, approve: boolean, note?: string): Promise<RefundDocument> {
    const { largeRefundThresholdMinor } = await this.settings.get('refunds');
    const result = await this.tx.run(async (session) => {
      const refund = await this.refundModel.findById(refundId).session(session).exec();
      if (!refund) throw AppException.notFound('Refund');
      if (refund.status !== RefundStatus.Requested) throw AppException.conflict(ErrorCode.Conflict, `Refund is already ${refund.status}`);
      const needsSecond = approve && refund.amountMinor >= largeRefundThresholdMinor;
      const next = !approve ? RefundStatus.Rejected : needsSecond ? RefundStatus.AwaitingSecondApproval : RefundStatus.Approved;
      const updated = await this.refundModel
        .findOneAndUpdate(
          { _id: refund._id, status: RefundStatus.Requested },
          {
            $set: {
              status: next,
              decisionNote: note ?? null,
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
          metadata: { amountMinor: refund.amountMinor, secondApprovalRequired: needsSecond },
        },
        session,
      );
      return updated;
    });
    if (result.status === RefundStatus.Approved) await this.enqueue(result.id);
    if (result.status === RefundStatus.Rejected) await this.notifyBuyer(result, 'REJECTED', note);
    return result;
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
    let created = 0;
    for (const order of orders) {
      const refundId = await this.tx.run(async (session) => {
        await this.orderModel.updateOne({ _id: order._id }, { $inc: { refundSeq: 1 } }, { session });
        const fresh = await this.orderModel.findById(order._id).session(session).exec();
        if (!fresh || !REFUNDABLE_ORDER_STATUSES.includes(fresh.status)) return null;
        const open = await this.refundModel.find({ orderId: order._id, status: { $in: OPEN_STATUSES } }).session(session).exec();
        const openAmount = open.reduce((n, r) => n + r.amountMinor, 0);
        const openHost = open.reduce((n, r) => n + r.hostDeductionMinor, 0);
        const amountMinor = fresh.totalMinor - fresh.refundedMinor - openAmount;
        const tickets = await this.ticketModel
          .find({ orderId: order._id, status: { $in: [TicketStatus.Valid, TicketStatus.Used] }, _id: { $nin: open.flatMap((r) => r.ticketIds) } })
          .session(session)
          .exec();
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
              hostDeductionMinor: Math.max(0, fresh.hostNetMinor - fresh.hostRefundedMinor - openHost),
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
    if (!policy || policy.type === RefundPolicyType.NoRefunds) throw this.notAllowed('This event does not offer refunds');
    if (policy.type === RefundPolicyType.UntilDate && (!policy.refundDeadline || now > policy.refundDeadline)) {
      throw this.notAllowed('The refund deadline for this event has passed');
    }
    if (now >= eventStartAt) throw this.notAllowed('Refunds close when the event starts');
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
   * Pro-rata share of what the buyer paid (incl. any buyer-paid fee) and of
   * the host's net. When the selection covers everything still refundable,
   * the exact remainders are used so rounding never leaves a kobo behind.
   */
  private async computeAmounts(order: OrderDocument, unitPrices: number[], session: ClientSession): Promise<{ amountMinor: number; hostDeductionMinor: number }> {
    const remainingValid = await this.ticketModel.countDocuments({ orderId: order._id, status: TicketStatus.Valid }).session(session);
    const open = await this.refundModel.find({ orderId: order._id, status: { $in: OPEN_STATUSES } }).session(session).exec();
    const openAmount = open.reduce((n, r) => n + r.amountMinor, 0);
    const openHost = open.reduce((n, r) => n + r.hostDeductionMinor, 0);
    const openTickets = open.reduce((n, r) => n + r.ticketIds.length, 0);
    const selectedSubtotal = unitPrices.reduce((a, b) => a + b, 0);
    const coversAll = unitPrices.length === remainingValid - openTickets;
    const used = await this.ticketModel.countDocuments({ orderId: order._id, status: TicketStatus.Used }).session(session);
    if (coversAll && used === 0) {
      return {
        amountMinor: order.totalMinor - order.refundedMinor - openAmount,
        hostDeductionMinor: Math.max(0, order.hostNetMinor - order.hostRefundedMinor - openHost),
      };
    }
    const share = order.subtotalMinor > 0 ? selectedSubtotal / order.subtotalMinor : 0;
    return {
      amountMinor: Math.min(Math.round(order.totalMinor * share), order.totalMinor - order.refundedMinor - openAmount),
      hostDeductionMinor: Math.max(0, Math.min(Math.round(order.hostNetMinor * share), order.hostNetMinor - order.hostRefundedMinor - openHost)),
    };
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
      const status = !isPaidOrder ? order.status : refundedMinor >= order.totalMinor ? OrderStatus.Refunded : OrderStatus.PartiallyRefunded;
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
