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
  /** Earnings Paystack already settled straight to the host's bank (split payments); not withdrawable here. */
  directSettledMinor: number;
  holdHoursAfterEventEnd: number;
}

const EARNING_ORDER_STATUSES = [OrderStatus.Paid, OrderStatus.PartiallyRefunded, OrderStatus.Refunded];
const IN_FLIGHT = [PayoutStatus.Requested, PayoutStatus.Approved, PayoutStatus.Processing];
const OPEN_REFUNDS = [RefundStatus.Requested, RefundStatus.AwaitingSecondApproval, RefundStatus.Approved];

/**
 * Host payouts. The balance is DERIVED from orders, refunds and payouts on
 * every read; there is no stored balance a host (or a bug) could inflate.
 * Payout schedule and early payout rules come from platform settings (open
 * decision 2).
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

    // Split-settled orders were already paid to the host's bank by Paystack:
    // they never enter the withdrawal pool, only the informational total.
    const [split] = await this.orderModel
      .aggregate<{ net: number }>([
        { $match: { hostId: hostObjectId, status: { $in: EARNING_ORDER_STATUSES }, settlementMode: SettlementMode.DirectSplitSettled } },
        { $group: { _id: null, net: { $sum: { $subtract: ['$hostNetMinor', '$hostRefundedMinor'] } } } },
      ])
      .session(session ?? null)
      .exec();
    const perEvent = await this.orderModel
      .aggregate<{ _id: Types.ObjectId; net: number }>([
        { $match: { hostId: hostObjectId, status: { $in: EARNING_ORDER_STATUSES }, settlementMode: { $ne: SettlementMode.DirectSplitSettled } } },
        { $group: { _id: '$eventId', net: { $sum: { $subtract: ['$hostNetMinor', '$hostRefundedMinor'] } } } },
      ])
      .session(session ?? null)
      .exec();
    const events = await this.eventModel
      .find({ _id: { $in: perEvent.map((e) => e._id) } }, { endAt: 1, status: 1 })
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
    for (const row of perEvent) {
      const event = eventById.get(String(row._id));
      const held = heldByEvent.get(String(row._id)) ?? 0;
      const net = row.net - held;
      total += row.net;
      pendingRefunds += held;
      // Suspended events are frozen pending investigation (spec 7).
      if (!event || event.status === EventStatus.Suspended) {
        pending += Math.max(0, net);
        continue;
      }
      const releaseAt = addHours(event.endAt, payoutSettings.holdHoursAfterEventEnd);
      if (event.status === EventStatus.Cancelled || releaseAt <= now) released += net;
      else pending += Math.max(0, net);
    }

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
    // Early payouts: a verified host with the feature enabled may draw part of
    // unreleased earnings. Payouts beyond released earnings count against it.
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
      directSettledMinor: split?.net ?? 0,
      holdHoursAfterEventEnd: payoutSettings.holdHoursAfterEventEnd,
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
      if (!profile.bankDetails) throw AppException.unprocessable(ErrorCode.PayoutNotAllowed, 'Add an approved payout bank account first');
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
