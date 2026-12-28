import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, FilterQuery, Model, Types } from 'mongoose';
import { EventStatus, NotificationChannel, OrderStatus, PayoutStatus, RefundStatus, SettlementMode } from '../../common/enums';
import { buildPaginationMeta } from '../../common/dto/pagination.dto';
import { PaginationMeta } from '../../common/dto/api-response';
import { AppException, ErrorCode } from '../../common/exceptions/app.exception';
import { randomToken } from '../../common/utils/crypto.util';
import { addHours } from '../../common/utils/misc.util';
import { formatNaira } from '../../common/utils/money.util';
import { TransactionRunner } from '../../database/transaction-runner.service';
import { JobHandler, JobHandlerRegistry, JobName, JobScheduler, QueueName } from '../../jobs/job-scheduler';
import { AuditAction } from '../audit-logs/audit-actions';
import { AuditLogService } from '../audit-logs/audit-log.service';
import { ActorType } from '../audit-logs/schemas/audit-log.schema';
import { Event } from '../events/schemas/event.schema';
import { HostsService } from '../hosts/hosts.service';
import { HostProfile } from '../hosts/schemas/host-profile.schema';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationTemplate } from '../notifications/templates';
import { Order } from '../orders/schemas/order.schema';
import { PaymentProvider } from '../payments/provider/payment-provider';
import { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import { Refund } from '../refunds/schemas/refund.schema';
import { User } from '../users/schemas/user.schema';
import { Payout, PayoutDocument } from './schemas/payout.schema';

/** One event's escrow: host allocations from paid orders, after refunds. */
export interface EventEscrow {
  eventId: string;
  title: string;
  endAt: Date;
  eventStatus: EventStatus;
  /** Held for this event now (host allocations - refunds - open refund holds). */
  escrowBalanceMinor: number;
  /** Host share of refunds approved or in progress for this event. */
  pendingRefundsMinor: number;
  /** Instant settlement: host share Paystack settled straight to the host for this event (never in escrow). */
  directSettledMinor: number;
  /** Instant settlement: refunds/disputes on those sales that the host must repay (netted from escrow). */
  directDebtMinor: number;
  /** When this event's escrow becomes payable (event end + holding period). Null while frozen. */
  releasesAt: Date | null;
  /** HELD until releasesAt; RELEASED once payable; FROZEN while the event is suspended. */
  state: 'HELD' | 'RELEASED' | 'FROZEN';
}

export interface HostBalance {
  currency: string;
  /** Net host earnings from paid orders, after refunds. */
  totalEarnedMinor: number;
  /** Earnings from events past their release time (event end + holding period). */
  releasedMinor: number;
  /** Earnings still in the holding period. */
  pendingReleaseMinor: number;
  /** Host share of refunds approved or in progress (held back). */
  pendingRefundsMinor: number;
  /** Payouts already paid. */
  paidOutMinor: number;
  /** Payouts requested, approved or processing. */
  inFlightPayoutsMinor: number;
  /** Can be requested now. */
  availableMinor: number;
  /** Additional amount a verified host may request early from unreleased earnings. */
  earlyAvailableMinor: number;
  /** Instant settlement: total paid straight to the host's bank at checkout (not part of escrow). */
  directSettledMinor: number;
  /** Instant settlement: refunds/lost disputes on instantly-settled sales, recovered from escrow first. */
  directDebtMinor: number;
  /** What the host owes Slotty beyond all their escrow. While > 0, new sales go to escrow (instant settlement paused). */
  owedMinor: number;
  holdHoursAfterEventEnd: number;
  /** Escrow per event, soonest release first. */
  events: EventEscrow[];
}

const EARNING_ORDER_STATUSES = [OrderStatus.Paid, OrderStatus.PartiallyRefunded, OrderStatus.Refunded];
const IN_FLIGHT = [PayoutStatus.Requested, PayoutStatus.Approved, PayoutStatus.Processing];
const OPEN_REFUNDS = [RefundStatus.Requested, RefundStatus.AwaitingSecondApproval, RefundStatus.Approved];

/**
 * Escrow and host payouts. (Instant-settlement sales are the exception: they
 * are split at checkout and never enter escrow; see HostProfile.instantSettlement.)
 * Every other paid ticket settles to Slotty; each host's
 * allocation (ticket price - Paystack's fee) is held per event and becomes
 * payable only after the event ends (plus the holding period). Payouts go by
 * Paystack Transfer to the host's single transfer recipient after an admin
 * approves them.
 *
 * The balance is DERIVED from orders, refunds and payouts on every read;
 * there is no stored balance a host (or a bug) could inflate. A refund or
 * charge-back after a payout simply lowers the balance, which nets against
 * the host's other events.
 */
@Injectable()
export class PayoutsService implements OnModuleInit, JobHandler {
  private readonly logger = new Logger(PayoutsService.name);

  constructor(
    @InjectModel(Payout.name) private readonly payoutModel: Model<Payout>,
    @InjectModel(Order.name) private readonly orderModel: Model<Order>,
    @InjectModel(Refund.name) private readonly refundModel: Model<Refund>,
    @InjectModel(Event.name) private readonly eventModel: Model<Event>,
    @InjectModel(HostProfile.name) private readonly profileModel: Model<HostProfile>,
    @InjectModel(User.name) private readonly userModel: Model<User>,
    private readonly hosts: HostsService,
    private readonly provider: PaymentProvider,
    private readonly settings: PlatformSettingsService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditLogService,
    private readonly jobs: JobScheduler,
    private readonly registry: JobHandlerRegistry,
    private readonly tx: TransactionRunner,
  ) {}

  onModuleInit(): void {
    this.registry.register(QueueName.Payouts, this);
  }

  async handle(name: JobName, data: unknown): Promise<void> {
    if (name === JobName.ExecutePayoutTransfer) await this.executeTransfer((data as { payoutId: string }).payoutId);
  }

  async balance(hostId: string, session?: ClientSession, now = new Date()): Promise<HostBalance> {
    const hostObjectId = new Types.ObjectId(hostId);
    const payoutSettings = await this.settings.get('payouts');
    const profile = await this.profileModel.findOne({ userId: hostObjectId }).session(session ?? null).exec();

    // Per event: escrow = host allocations kept (after refunds) - what Paystack
    // already settled straight to the host (instant settlement). For an
    // instant order that leaves the reserve; a refund beyond the reserve (or an
    // order that could not be fulfilled) makes it negative: a debt.
    const isInstant = { $eq: ['$settlementMode', SettlementMode.Instant] };
    const isEarning = { $in: ['$status', EARNING_ORDER_STATUSES] };
    const kept = { $subtract: ['$hostNetMinor', { $ifNull: ['$hostRefundedMinor', 0] }] };
    const directPart = { $cond: [isInstant, { $ifNull: ['$directSettledMinor', 0] }, 0] };
    const perEvent = await this.orderModel
      .aggregate<{ _id: Types.ObjectId; earned: number; direct: number; debt: number }>([
        { $match: { hostId: hostObjectId, $or: [{ status: { $in: EARNING_ORDER_STATUSES } }, { settlementMode: SettlementMode.Instant }] } },
        {
          $group: {
            _id: '$eventId',
            earned: { $sum: { $cond: [isEarning, kept, 0] } },
            direct: { $sum: directPart },
            debt: {
              $sum: { $cond: [isInstant, { $max: [0, { $subtract: [{ $ifNull: ['$directSettledMinor', 0] }, { $cond: [isEarning, kept, 0] }] }] }, 0] },
            },
          },
        },
      ])
      .session(session ?? null)
      .exec();
    const events = await this.eventModel
      .find({ _id: { $in: perEvent.map((e) => e._id) } }, { endAt: 1, status: 1, title: 1 })
      .session(session ?? null)
      .lean()
      .exec();
    const eventById = new Map(events.map((e) => [String(e._id), e]));

    const openRefunds = await this.refundModel
      .aggregate<{ _id: Types.ObjectId; held: number }>([
        { $match: { hostId: hostObjectId, status: { $in: OPEN_REFUNDS } } },
        { $group: { _id: '$eventId', held: { $sum: '$hostDeductionMinor' } } },
      ])
      .session(session ?? null)
      .exec();
    const heldByEvent = new Map(openRefunds.map((r) => [String(r._id), r.held]));

    let released = 0;
    let pending = 0;
    let total = 0;
    let pendingRefunds = 0;
    let directSettled = 0;
    let directDebt = 0;
    // All escrow, signed: an event whose open refunds exceed its escrow counts negative.
    let escrowSigned = 0;
    const escrows: EventEscrow[] = [];
    for (const row of perEvent) {
      const event = eventById.get(String(row._id));
      const held = heldByEvent.get(String(row._id)) ?? 0;
      const net = row.earned - row.direct - held;
      total += row.earned;
      pendingRefunds += held;
      directSettled += row.direct;
      directDebt += row.debt;
      escrowSigned += net;
      const direct = { directSettledMinor: row.direct, directDebtMinor: row.debt };
      // Suspended events are frozen pending investigation (spec 7).
      // A negative escrow (refunds beyond what Slotty holds for the event) is due now, whatever the event's timing.
      if (net < 0) released += net;
      if (!event || event.status === EventStatus.Suspended) {
        pending += Math.max(0, net);
        if (event) escrows.push({ eventId: String(event._id), title: event.title, endAt: event.endAt, eventStatus: event.status, escrowBalanceMinor: net, pendingRefundsMinor: held, ...direct, releasesAt: null, state: 'FROZEN' });
        continue;
      }
      // Payable only after the event has ended (+ holding period). Cancelled events settle at once (their buyers are refunded).
      const releaseAt = event.status === EventStatus.Cancelled ? now : addHours(event.endAt, payoutSettings.holdHoursAfterEventEnd);
      const isReleased = releaseAt <= now;
      if (isReleased) released += Math.max(0, net);
      else pending += Math.max(0, net);
      escrows.push({
        eventId: String(event._id),
        title: event.title,
        endAt: event.endAt,
        eventStatus: event.status,
        escrowBalanceMinor: net,
        pendingRefundsMinor: held,
        ...direct,
        releasesAt: releaseAt,
        state: isReleased ? 'RELEASED' : 'HELD',
      });
    }
    escrows.sort((x, y) => (x.releasesAt?.getTime() ?? Infinity) - (y.releasesAt?.getTime() ?? Infinity));

    const payouts = await this.payoutModel
      .aggregate<{ _id: PayoutStatus; amount: number }>([
        { $match: { hostId: hostObjectId, status: { $in: [...IN_FLIGHT, PayoutStatus.Paid] } } },
        { $group: { _id: '$status', amount: { $sum: '$amountMinor' } } },
      ])
      .session(session ?? null)
      .exec();
    const paidOut = payouts.find((p) => p._id === PayoutStatus.Paid)?.amount ?? 0;
    const inFlight = payouts.filter((p) => IN_FLIGHT.includes(p._id)).reduce((n, p) => n + p.amount, 0);

    const available = Math.max(0, released - paidOut - inFlight);
    // Owed beyond ALL escrow (released or not): new sales then go to escrow until it is repaid.
    const owed = Math.max(0, paidOut + inFlight - escrowSigned);
    // Early payouts: a verified host with the feature enabled may draw part of
    // unreleased earnings. Payouts (and debts) beyond released earnings count against it.
    const earlyAllowed = !!profile && this.hosts.isVerified(profile) && payoutSettings.earlyPayoutsEnabled && profile.earlyPayoutEnabled;
    const overdrawn = Math.max(0, paidOut + inFlight - released);
    const earlyAvailable = earlyAllowed ? Math.max(0, Math.floor((pending * payoutSettings.earlyPayoutMaxPercent) / 100) - overdrawn) : 0;

    return {
      currency: 'NGN',
      totalEarnedMinor: total,
      releasedMinor: released,
      pendingReleaseMinor: pending,
      pendingRefundsMinor: pendingRefunds,
      paidOutMinor: paidOut,
      inFlightPayoutsMinor: inFlight,
      availableMinor: available,
      earlyAvailableMinor: earlyAvailable,
      directSettledMinor: directSettled,
      directDebtMinor: directDebt,
      owedMinor: owed,
      holdHoursAfterEventEnd: payoutSettings.holdHoursAfterEventEnd,
      events: escrows,
    };
  }

  /**
   * Payout request. The host profile's payoutSequence is incremented inside
   * the transaction, so two simultaneous requests write-conflict: one retries
   * and recomputes the balance including the other's payout. A host can
   * therefore never withdraw the same money twice.
   */
  async request(hostId: string, amountMinor: number): Promise<PayoutDocument> {
    const { minimumPayoutMinor } = await this.settings.get('payouts');
    if (!Number.isInteger(amountMinor) || amountMinor < minimumPayoutMinor) {
      throw AppException.unprocessable(ErrorCode.PayoutNotAllowed, `Minimum payout is ${formatNaira(minimumPayoutMinor)}`);
    }
    const payout = await this.tx.run(async (session) => {
      const profile = await this.profileModel
        .findOneAndUpdate({ userId: new Types.ObjectId(hostId) }, { $inc: { payoutSequence: 1 } }, { new: true, session })
        .exec();
      if (!profile) throw AppException.notFound('Host profile');
      if (profile.suspendedAt) throw AppException.forbidden('Payouts are paused for this account');
      if (!profile.bankDetails) throw AppException.unprocessable(ErrorCode.PayoutAccountRequired, 'Add an approved payout bank account first');
      this.hosts.assertBankNotUnderReview(profile);
      const balance = await this.balance(hostId, session);
      const isEarly = amountMinor > balance.availableMinor;
      if (amountMinor > balance.availableMinor + balance.earlyAvailableMinor) {
        throw AppException.unprocessable(ErrorCode.InsufficientBalance, `You can request up to ${formatNaira(balance.availableMinor + balance.earlyAvailableMinor)}`, {
          availableMinor: balance.availableMinor,
          earlyAvailableMinor: balance.earlyAvailableMinor,
        });
      }
      const [created] = await this.payoutModel.create(
        [
          {
            hostId: new Types.ObjectId(hostId),
            // Paystack transfer references: lowercase alphanumerics, dashes, underscores.
            reference: `po_${randomToken(12).toLowerCase().replace(/[^a-z0-9]/g, '')}${Date.now().toString(36)}`,
            amountMinor,
            isEarly,
            requestedAt: new Date(),
            bank: {
              bankName: profile.bankDetails.bankName,
              accountNumberLast4: profile.bankDetails.accountNumberLast4,
              accountName: profile.bankDetails.accountName,
            },
          },
        ],
        { session },
      );
      await this.audit.record(
        { actorId: hostId, actorType: ActorType.User, action: AuditAction.PayoutRequested, targetType: 'Payout', targetId: created.id, after: { amountMinor, isEarly } },
        session,
      );
      return created;
    });
    return payout;
  }

  async decide(payoutId: string, adminId: string, approve: boolean, note?: string): Promise<PayoutDocument> {
    if (approve) {
      // Refunds or charge-backs since the request may have reduced the escrow: never pay out money that is no longer there.
      const pending = await this.payoutModel.findById(payoutId, { hostId: 1, isEarly: 1, status: 1 }).lean().exec();
      // Never pay into an account that is held for review (e.g. linked to another host since the request).
      const hostProfile = pending ? await this.profileModel.findOne({ userId: pending.hostId }, { bankReview: 1 }).lean().exec() : null;
      if (hostProfile?.bankReview?.status === 'FLAGGED') {
        throw AppException.conflict(ErrorCode.BankAccountUnderReview, "This host's payout account is flagged as shared with another host. Review it under Admin → Hosts before approving payouts.");
      }
      if (pending && pending.status === PayoutStatus.Requested && !pending.isEarly) {
        const balance = await this.balance(String(pending.hostId));
        // This payout is already counted in inFlightPayoutsMinor.
        if (balance.releasedMinor - balance.paidOutMinor - balance.inFlightPayoutsMinor < 0) {
          throw AppException.conflict(ErrorCode.InsufficientBalance, 'The host\'s released escrow no longer covers this payout (refunds since the request). Reject it and ask the host to request again.');
        }
      }
    }
    const payout = await this.payoutModel
      .findOneAndUpdate(
        { _id: payoutId, status: PayoutStatus.Requested },
        {
          $set: approve
            ? { status: PayoutStatus.Approved, approvedBy: new Types.ObjectId(adminId), approvedAt: new Date(), decisionNote: note ?? null }
            : { status: PayoutStatus.Rejected, rejectedBy: new Types.ObjectId(adminId), decisionNote: note ?? null },
        },
        { new: true },
      )
      .exec();
    if (!payout) throw AppException.conflict(ErrorCode.Conflict, 'Only requested payouts can be decided');
    await this.audit.record({
      actorId: adminId,
      actorType: ActorType.Admin,
      action: approve ? AuditAction.PayoutApproved : AuditAction.PayoutRejected,
      targetType: 'Payout',
      targetId: payout.id,
      after: { status: payout.status, amountMinor: payout.amountMinor, note },
    });
    if (approve) {
      await this.jobs.enqueue(QueueName.Payouts, JobName.ExecutePayoutTransfer, { payoutId: payout.id }, { jobId: `payout:${payout.id}` });
    } else {
      await this.notifyHost(payout, note);
    }
    return payout;
  }

  /** Safety net: approved payouts whose transfer job was never queued. Same job id; the payout reference keeps Paystack idempotent. */
  async requeueApproved(now = new Date(), batchSize = 100): Promise<number> {
    const stuck = await this.payoutModel
      .find({ status: PayoutStatus.Approved, providerTransferCode: null, approvedAt: { $lte: new Date(now.getTime() - 10 * 60_000) } }, { _id: 1 })
      .sort({ approvedAt: 1 })
      .limit(batchSize)
      .lean()
      .exec();
    for (const p of stuck) {
      await this.jobs.enqueue(QueueName.Payouts, JobName.ExecutePayoutTransfer, { payoutId: String(p._id) }, { jobId: `payout:${String(p._id)}` });
    }
    return stuck.length;
  }

  /** Initiates the bank transfer. The payout reference makes the provider call idempotent. */
  async executeTransfer(payoutId: string): Promise<void> {
    const payout = await this.payoutModel
      .findOneAndUpdate({ _id: payoutId, status: { $in: [PayoutStatus.Approved, PayoutStatus.Processing] }, providerTransferCode: null }, { $set: { status: PayoutStatus.Processing } }, { new: true })
      .exec();
    if (!payout) return;
    const profile = await this.hosts.getByUserId(payout.hostId);
    const recipientCode = await this.hosts.ensureTransferRecipient(profile._id);
    const result = await this.provider.initiateTransfer({
      amountMinor: payout.amountMinor,
      recipientCode,
      reference: payout.reference,
      reason: `Slotty payout ${payout.reference}`,
    });
    await this.payoutModel.updateOne({ _id: payout._id }, { $set: { providerTransferCode: result.transferCode } });
    if (result.status === 'success') await this.markPaid(payout.reference);
    if (result.status === 'failed') await this.markFailed(payout.reference, 'Transfer failed at provider');
    if (result.status === 'otp') {
      // Transfers require OTP finalisation on the Paystack account; this must be disabled for automated payouts.
      this.logger.error({ msg: 'Paystack transfer requires OTP; disable transfer OTP for automated payouts', payout: payout.reference });
    }
  }

  async handleTransferUpdate(reference: string, status: 'success' | 'failed' | 'reversed', reason?: string): Promise<void> {
    if (status === 'success') await this.markPaid(reference);
    else await this.markFailed(reference, reason ?? `Transfer ${status}`);
  }

  async list(filter: FilterQuery<Payout>, page: number, limit: number): Promise<{ items: PayoutDocument[]; meta: PaginationMeta }> {
    const [items, total] = await Promise.all([
      this.payoutModel.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).exec(),
      this.payoutModel.countDocuments(filter),
    ]);
    return { items, meta: buildPaginationMeta(page, limit, total) };
  }

  private async markPaid(reference: string): Promise<void> {
    const payout = await this.payoutModel
      .findOneAndUpdate({ reference, status: { $in: [PayoutStatus.Processing, PayoutStatus.Approved] } }, { $set: { status: PayoutStatus.Paid, paidAt: new Date() } }, { new: true })
      .exec();
    if (!payout) return;
    await this.audit.recordSafely({ actorType: ActorType.System, action: AuditAction.PayoutPaid, targetType: 'Payout', targetId: payout.id, metadata: { amountMinor: payout.amountMinor } });
    await this.notifyHost(payout);
  }

  /** A failed or reversed transfer returns the amount to the available balance automatically. */
  private async markFailed(reference: string, reason: string): Promise<void> {
    const payout = await this.payoutModel
      .findOneAndUpdate(
        { reference, status: { $in: [PayoutStatus.Processing, PayoutStatus.Approved, PayoutStatus.Paid] } },
        { $set: { status: PayoutStatus.Failed, failureReason: reason.slice(0, 500) } },
        { new: true },
      )
      .exec();
    if (!payout) return;
    await this.audit.recordSafely({ actorType: ActorType.System, action: AuditAction.PayoutFailed, targetType: 'Payout', targetId: payout.id, metadata: { reason } });
    await this.notifyHost(payout, reason);
  }

  private async notifyHost(payout: PayoutDocument, note?: string): Promise<void> {
    const user = await this.userModel.findById(payout.hostId, { email: 1 }).lean().exec();
    if (!user?.email) return;
    await this.notifications.queue({
      channel: NotificationChannel.Email,
      to: user.email,
      userId: payout.hostId,
      template: NotificationTemplate.PayoutUpdate,
      variables: { reference: payout.reference, amountMinor: payout.amountMinor, status: payout.status, note },
      dedupeKey: `payout:${payout.id}:${payout.status}`,
    });
  }
}
