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
}

export interface CheckoutSettings {
  maxPendingOrdersPerBuyerPerEvent: number;
}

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
        defaultFeeBearer: FeeBearer.Buyer,
      },
      payouts: {
        holdHoursAfterEventEnd: d.payoutHoldHours,
        earlyPayoutsEnabled: true,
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
      refunds: { largeRefundThresholdMinor: d.largeRefundThresholdMinor },
      checkout: { maxPendingOrdersPerBuyerPerEvent: 2 },
    };
  }

  async get<K extends SettingsKey>(key: K): Promise<SettingsMap[K]> {
    const cached = this.cache.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.value as SettingsMap[K];
    const doc = await this.settingModel.findOne({ key }).lean().exec();
    const value = { ...this.defaults[key], ...((doc?.value as Partial<SettingsMap[K]>) ?? {}) } as SettingsMap[K];
    this.cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
    return value;
  }

  async getAll(): Promise<SettingsMap> {
    const keys = Object.keys(this.defaults) as SettingsKey[];
    const values = await Promise.all(keys.map((k) => this.get(k)));
    return Object.fromEntries(keys.map((k, i) => [k, values[i]])) as unknown as SettingsMap;
  }

  async update<K extends SettingsKey>(key: K, patch: Partial<SettingsMap[K]>, actorId: string): Promise<SettingsMap[K]> {
    const before = await this.get(key);
    const after = { ...before, ...patch } as SettingsMap[K];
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
