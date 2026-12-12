import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { FeeBearer } from '../../common/enums';
import { FeeRule } from '../../common/utils/money.util';
import { AppConfig } from '../../config/configuration';
import { AuditAction } from '../audit-logs/audit-actions';
import { AuditLogService } from '../audit-logs/audit-log.service';
import { ActorType } from '../audit-logs/schemas/audit-log.schema';
import { PlatformSetting } from './schemas/platform-setting.schema';

/**
 * Settings that encode OPEN business decisions from the product spec
 * (section 17). Defaults come from the environment; super admins can change
 * them at runtime and every change is audit-logged.
 */
export interface FeeSettings extends FeeRule {
  defaultFeeBearer: FeeBearer;
}

export interface PayoutSettings {
  /**
   * Master switch for instant settlement: hosts an admin has opted in are
   * paid by Paystack split at checkout (their share settles straight to their
   * bank on Paystack's schedule, Slotty's fee to Slotty) instead of escrow.
   * Off = every new payment goes to escrow, whatever the host's setting.
   */
  instantSettlementEnabled: boolean;
  /**
   * Share (percent) of an instant-settlement host's allocation that Slotty
   * still holds in escrow until after the event, to cover refunds and
   * charge-backs. The rest settles straight to the host.
   */
  instantReservePercent: number;
  /** Eligibility: ended events a host needs before instant settlement can be turned on. */
  instantMinEndedEvents: number;
  /** Eligibility: max share (percent) of the host's paid orders that were refunded. */
  instantMaxRefundRatePercent: number;
  /** Hours after an event ends before its earnings become available. */
  holdHoursAfterEventEnd: number;
  earlyPayoutsEnabled: boolean;
  /** Max share (percent) of not-yet-released earnings a verified host can withdraw early. */
  earlyPayoutMaxPercent: number;
  minimumPayoutMinor: number;
}

export interface HostLimitSettings {
  /** Max capacity per ticket type for unverified hosts. */
  unverifiedMaxCapacityPerTicketType: number;
  /** Max capacity per ticket type for verified hosts; null means no platform cap. */
  verifiedMaxCapacityPerTicketType: number | null;
}

export interface ModerationSettings {
  /** If true, every publish goes to PENDING_REVIEW. */
  requireApprovalBeforePublish: boolean;
  /** If true, unverified hosts' events go to PENDING_REVIEW even when the global flag is off. */
  requireApprovalForUnverifiedHosts: boolean;
}

export interface RefundSettings {
  /** Refunds at or above this amount require a second admin approval. */
  largeRefundThresholdMinor: number;
  /**
   * Fees (Slotty's commission + Paystack's fee) are never refunded on buyer requests.
   * If true, buyers of a CANCELLED or SUSPENDED event get everything back and
   * Slotty absorbs the fees; if false (default) they get the host allocation.
   */
  refundFeesOnCancellation: boolean;
  /**
   * Refunds are paid by the host. If true (default), Slotty gives up its
   * commission on refunded tickets, so the host repays exactly what they were
   * allocated for them. If false, the host repays the full ticket price.
   */
  waiveCommissionOnRefund: boolean;
  /** Buyer-requested refunds the host confirms in-app are approved automatically when the host's escrow covers them (below the large-refund threshold). */
  autoApproveHostConfirmed: boolean;
}

export interface CheckoutSettings {
  maxPendingOrdersPerBuyerPerEvent: number;
  /** Platform cap on tickets in one order (each ticket type's own maxPerOrder still applies). */
  maxTicketsPerOrder: number;
  /** How long a checkout holds tickets while the buyer pays. Applies to new checkouts only. */
  reservationHoldMinutes: number;
}

/** Safe bounds: under 5 minutes bank-transfer/USSD payers time out; over 20 enables hoarding. */
export const RESERVATION_HOLD_MINUTES_RANGE = { min: 5, max: 20 } as const;
export const MAX_TICKETS_PER_ORDER_RANGE = { min: 1, max: 100 } as const;

export interface SettingsMap {
  fees: FeeSettings;
  payouts: PayoutSettings;
  hostLimits: HostLimitSettings;
  moderation: ModerationSettings;
  refunds: RefundSettings;
  checkout: CheckoutSettings;
}

export type SettingsKey = keyof SettingsMap;

const CACHE_TTL_MS = 30_000;

@Injectable()
export class PlatformSettingsService {
  private readonly defaults: SettingsMap;
  private cache = new Map<SettingsKey, { value: unknown; expiresAt: number }>();

  constructor(
    @InjectModel(PlatformSetting.name) private readonly settingModel: Model<PlatformSetting>,
    private readonly audit: AuditLogService,
    config: ConfigService<AppConfig, true>,
  ) {
    const d = config.get('platformDefaults', { infer: true });
    this.defaults = {
      fees: {
        percentBps: d.feePercentBps,
        flatMinorPerPaidTicket: d.feeFlatMinor,
        flatMinorPerFreeTicket: 0,
        // Slotty's commission comes out of the host's sales; the buyer pays Paystack's fee.
        defaultFeeBearer: FeeBearer.Host,
        buyerPaysProcessingFee: true,
      },
      payouts: {
        // Off until Paystack confirms the payout setup; Mode 1 (escrow) for everyone.
        instantSettlementEnabled: false,
        instantReservePercent: 20,
        instantMinEndedEvents: 1,
        instantMaxRefundRatePercent: 10,
        holdHoursAfterEventEnd: d.payoutHoldHours,
        // Escrow: host money is payable only after the event ends. Admins can opt verified hosts in.
        earlyPayoutsEnabled: false,
        earlyPayoutMaxPercent: 50,
        minimumPayoutMinor: 1_000_00,
      },
      hostLimits: {
        unverifiedMaxCapacityPerTicketType: d.unverifiedHostMaxCapacity,
        verifiedMaxCapacityPerTicketType: null,
      },
      moderation: {
        requireApprovalBeforePublish: d.requireEventApproval,
        requireApprovalForUnverifiedHosts: false,
      },
      refunds: { largeRefundThresholdMinor: d.largeRefundThresholdMinor, refundFeesOnCancellation: false, waiveCommissionOnRefund: true, autoApproveHostConfirmed: true },
      checkout: {
        maxPendingOrdersPerBuyerPerEvent: 2,
        maxTicketsPerOrder: 50,
        reservationHoldMinutes: Math.min(
          RESERVATION_HOLD_MINUTES_RANGE.max,
          Math.max(RESERVATION_HOLD_MINUTES_RANGE.min, Math.round(config.get('reservations', { infer: true }).ttlSeconds / 60)),
        ),
      },
    };
  }

  async get<K extends SettingsKey>(key: K): Promise<SettingsMap[K]> {
    const cached = this.cache.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.value as SettingsMap[K];
    const doc = await this.settingModel.findOne({ key }).lean().exec();
    const value = this.merge(key, this.defaults[key], (doc?.value as Partial<SettingsMap[K]>) ?? {});
    this.cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
    return value;
  }

  /**
   * Overlays `patch` on `base`, field by field:
   *  - undefined is ignored (validated DTO instances carry undefined for every
   *    field the client did not send; spreading them would erase settings);
   *  - null is only accepted for fields whose default is null (nullable
   *    settings such as "no cap"); for any other field it is ignored. This
   *    also repairs documents where a partial update once stored nulls.
   */
  private merge<K extends SettingsKey>(key: K, base: SettingsMap[K], patch: Partial<SettingsMap[K]>): SettingsMap[K] {
    const defaults = this.defaults[key] as unknown as Record<string, unknown>;
    const result = { ...base } as Record<string, unknown>;
    for (const [field, value] of Object.entries(patch as Record<string, unknown>)) {
      if (value === undefined) continue;
      if (value === null && defaults[field] !== null) continue;
      result[field] = value;
    }
    return result as unknown as SettingsMap[K];
  }

  async getAll(): Promise<SettingsMap> {
    const keys = Object.keys(this.defaults) as SettingsKey[];
    const values = await Promise.all(keys.map((k) => this.get(k)));
    return Object.fromEntries(keys.map((k, i) => [k, values[i]])) as unknown as SettingsMap;
  }

  async update<K extends SettingsKey>(key: K, patch: Partial<SettingsMap[K]>, actorId: string): Promise<SettingsMap[K]> {
    const before = await this.get(key);
    const after = this.merge(key, before, patch);
    await this.settingModel.updateOne(
      { key },
      { $set: { value: after, updatedBy: new Types.ObjectId(actorId) } },
      { upsert: true },
    );
    this.cache.delete(key);
    await this.audit.record({
      actorId,
      actorType: ActorType.Admin,
      action: AuditAction.SettingsChanged,
      targetType: 'PlatformSetting',
      targetId: key,
      before: before as unknown as Record<string, unknown>,
      after: after as unknown as Record<string, unknown>,
    });
    return after;
  }

  /** Test/ops helper: drop cached values so the next read hits the database. */
  invalidate(): void {
    this.cache.clear();
  }
}
