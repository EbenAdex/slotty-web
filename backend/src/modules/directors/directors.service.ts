import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, FilterQuery, Model, mongo, Types } from 'mongoose';
import { FeeBearer, OrderStatus } from '../../common/enums';
import { AppException, ErrorCode } from '../../common/exceptions/app.exception';
import { calculateOrderFees, FeeBreakdown, formatNaira, OrderLineForFees } from '../../common/utils/money.util';
import { AuditAction } from '../audit-logs/audit-actions';
import { AuditLogService } from '../audit-logs/audit-log.service';
import { ActorType } from '../audit-logs/schemas/audit-log.schema';
import { Event } from '../events/schemas/event.schema';
import { HostProfile } from '../hosts/schemas/host-profile.schema';
import { FeeSettings, PlatformSettingsService } from '../platform-settings/platform-settings.service';
import { Order, OrderDocument } from '../orders/schemas/order.schema';
import { User } from '../users/schemas/user.schema';
import {
  AdminNotification,
  AttributionEvent,
  Director,
  DirectorAttribution,
  DirectorCode,
  DirectorCodeDocument,
  DirectorCodePurpose,
  DirectorDocument,
  DirectorReferral,
  MAX_ACTIVE_DIRECTORS,
} from './directors.schemas';

export type DirectorCodeContext = 'signup' | 'checkout';
export type CodeRejection = 'NOT_FOUND' | 'INACTIVE' | 'NOT_STARTED' | 'EXPIRED' | 'LIMIT_REACHED' | 'WRONG_PURPOSE' | 'DIRECTOR_INACTIVE';

const REJECTION_MESSAGES: Record<CodeRejection, string> = {
  NOT_FOUND: 'This director code does not exist',
  INACTIVE: 'This director code is paused',
  NOT_STARTED: 'This director code is not active yet',
  EXPIRED: 'This director code has expired',
  LIMIT_REACHED: 'This director code has reached its usage limit',
  WRONG_PURPOSE: 'This director code cannot be used here',
  DIRECTOR_INACTIVE: 'This director code is no longer available',
};

const CODE_RE = /^[A-Z0-9][A-Z0-9_-]{2,31}$/;

export function normalizeDirectorCode(code: string): string {
  return code.trim().toUpperCase();
}

function purposeAllows(purpose: DirectorCodePurpose, context: DirectorCodeContext): boolean {
  return purpose === 'BOTH' || (context === 'signup' ? purpose === 'REGISTRATION' : purpose === 'CHECKOUT_FEE');
}

export interface UsableCode {
  code: DirectorCodeDocument;
  director: DirectorDocument;
}

export interface DiscountedFees {
  breakdown: FeeBreakdown;
  originalFeeMinor: number;
  originalTotalMinor: number;
  savingsMinor: number;
}

/**
 * Director codes. Rules that protect money live here and are re-checked
 * server-side at signup and checkout; the validate endpoint is only a preview.
 * A "use" is claimed atomically (active, in its window, under maxUses) inside
 * the same transaction as the order or attribution, so a paused or exhausted
 * code can never be used, and a failed checkout never consumes a use.
 */
@Injectable()
export class DirectorsService {
  private readonly logger = new Logger(DirectorsService.name);

  constructor(
    @InjectModel(Director.name) private readonly directorModel: Model<Director>,
    @InjectModel(DirectorCode.name) private readonly codeModel: Model<DirectorCode>,
    @InjectModel(DirectorAttribution.name) private readonly attributionModel: Model<DirectorAttribution>,
    @InjectModel(AdminNotification.name) private readonly notificationModel: Model<AdminNotification>,
    @InjectModel(User.name) private readonly userModel: Model<User>,
    @InjectModel(HostProfile.name) private readonly profileModel: Model<HostProfile>,
    @InjectModel(Event.name) private readonly eventModel: Model<Event>,
    @InjectModel(Order.name) private readonly orderModel: Model<Order>,
    private readonly settings: PlatformSettingsService,
    private readonly audit: AuditLogService,
  ) {}

  // ---- Checking a code ---------------------------------------------------------------

  async evaluate(rawCode: string, context: DirectorCodeContext, now = new Date()): Promise<{ ok: true; usable: UsableCode } | { ok: false; reason: CodeRejection }> {
    const code = await this.codeModel.findOne({ code: normalizeDirectorCode(rawCode) }).exec();
    if (!code) return { ok: false, reason: 'NOT_FOUND' };
    if (!purposeAllows(code.purpose, context)) return { ok: false, reason: 'WRONG_PURPOSE' };
    if (!code.isActive) return { ok: false, reason: 'INACTIVE' };
    if (code.startsAt > now) return { ok: false, reason: 'NOT_STARTED' };
    if (code.expiresAt && code.expiresAt <= now) return { ok: false, reason: 'EXPIRED' };
    if (code.maxUses && code.usedCount >= code.maxUses) return { ok: false, reason: 'LIMIT_REACHED' };
    const director = await this.directorModel.findById(code.directorId).exec();
    if (!director?.isActive) return { ok: false, reason: 'DIRECTOR_INACTIVE' };
    return { ok: true, usable: { code, director } };
  }

  /** Throws 422 DIRECTOR_CODE_INVALID with the reason. */
  async requireUsable(rawCode: string, context: DirectorCodeContext): Promise<UsableCode> {
    const result = await this.evaluate(rawCode, context);
    if (!result.ok) throw AppException.unprocessable(ErrorCode.DirectorCodeInvalid, REJECTION_MESSAGES[result.reason], { reason: result.reason });
    return result.usable;
  }

  /** Atomically takes one use. False if the code was paused, expired or exhausted in the meantime. */
  private async claimUse(codeId: Types.ObjectId, session?: ClientSession, now = new Date()): Promise<boolean> {
    const res = await this.codeModel.updateOne(
      {
        _id: codeId,
        isActive: true,
        startsAt: { $lte: now },
        $and: [{ $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] }, { $or: [{ maxUses: null }, { $expr: { $lt: ['$usedCount', '$maxUses'] } }] }],
      },
      { $inc: { usedCount: 1 } },
      { session },
    );
    return res.modifiedCount === 1;
  }

  /** Slotty fee with the code's discounted rate. Same rounding and processing-fee rules as normal checkout. */
  discountFees(lines: OrderLineForFees[], fees: FeeSettings, feeBearer: FeeBearer, code: DirectorCode): DiscountedFees {
    const original = calculateOrderFees(lines, fees, feeBearer);
    const discounted = calculateOrderFees(lines, { ...fees, percentBps: Math.min(fees.percentBps, code.discountedFeeBps) }, feeBearer);
    return {
      breakdown: discounted,
      originalFeeMinor: original.feeMinor,
      originalTotalMinor: original.totalMinor,
      savingsMinor: Math.max(0, original.feeMinor - discounted.feeMinor),
    };
  }

  /** Public preview. Never trusted later: signup and checkout re-check everything. */
  async validate(input: { code: string; context: DirectorCodeContext; eventId?: string; subtotalMinor?: number; currency?: string }) {
    const result = await this.evaluate(input.code, input.context);
    if (!result.ok) return { valid: false, reason: result.reason, message: REJECTION_MESSAGES[result.reason] };
    const { code, director } = result.usable;
    const base = {
      valid: true,
      code: code.code,
      purpose: code.purpose,
      directorName: director.name,
      standardFeeBps: code.standardFeeBps,
      discountedFeeBps: code.discountedFeeBps,
      expiresAt: code.expiresAt ?? null,
    };
    if (input.context === 'signup') return { ...base, message: `Code applied: you were invited by ${director.name}.` };

    const fees = await this.settings.get('fees');
    let feeBearer = fees.defaultFeeBearer;
    let currency = input.currency ?? 'NGN';
    if (input.eventId && Types.ObjectId.isValid(input.eventId)) {
      const event = await this.eventModel.findById(input.eventId, { feeBearer: 1, currency: 1 }).lean().exec();
      if (event) {
        feeBearer = event.feeBearer;
        currency = event.currency;
      }
    }
    const subtotalMinor = Math.max(0, Math.floor(input.subtotalMinor ?? 0));
    const d = this.discountFees([{ unitPriceMinor: subtotalMinor, quantity: 1 }], fees, feeBearer, code);
    return {
      ...base,
      feeMode: feeBearer,
      currency,
      subtotalMinor,
      originalFeeMinor: d.originalFeeMinor,
      discountedFeeMinor: d.breakdown.feeMinor,
      savingsMinor: d.savingsMinor,
      originalTotalMinor: d.originalTotalMinor,
      finalTotalMinor: d.breakdown.totalMinor,
      message:
        feeBearer === FeeBearer.Buyer
          ? `Code applied: Slotty fee reduced to ${code.discountedFeeBps / 100}%. You save ${formatNaira(d.savingsMinor)}.`
          : `Code applied: the host's Slotty fee is reduced to ${code.discountedFeeBps / 100}%.`,
    };
  }

  // ---- Signup / host onboarding ---------------------------------------------------------

  /**
   * Attaches a director to a brand-new user (permanent). Never blocks signup:
   * if the code stopped being usable since it was entered, the user is simply
   * created without attribution.
   */
  async attributeSignup(userId: Types.ObjectId, rawCode: string): Promise<boolean> {
    const result = await this.evaluate(rawCode, 'signup');
    if (!result.ok) {
      this.logger.warn({ msg: 'Director code no longer usable at signup', reason: result.reason });
      return false;
    }
    const { code, director } = result.usable;
    if (!(await this.claimUse(code._id))) return false;
    const referral: DirectorReferral = { directorId: director._id, codeId: code._id, codeUsed: code.code, attributedAt: new Date() };
    const set = await this.userModel.updateOne({ _id: userId, directorReferral: null }, { $set: { directorReferral: referral } });
    if (set.modifiedCount === 0) {
      await this.codeModel.updateOne({ _id: code._id, usedCount: { $gt: 0 } }, { $inc: { usedCount: -1 } });
      return false;
    }
    const user = await this.userModel.findById(userId, { fullName: 1, email: 1 }).lean().exec();
    const name = user?.fullName || user?.email || 'a new user';
    await this.record('SIGNUP', { director, code, userId, subjectName: name });
    await this.notify('DIRECTOR_SIGNUP', `${director.name} brought in ${name} using ${code.code}`, { directorId: String(director._id), userId: String(userId), code: code.code });
    return true;
  }

  /**
   * A user becoming a host: copies the user's existing director (no new use),
   * or applies a code given now if the user has none.
   */
  async attributeHost(profileId: Types.ObjectId, userId: Types.ObjectId, rawCode?: string): Promise<void> {
    const user = await this.userModel.findById(userId, { fullName: 1, directorReferral: 1 }).lean().exec();
    if (!user) return;
    let referral = user.directorReferral ?? null;
    if (!referral && rawCode) {
      const usable = await this.requireUsable(rawCode, 'signup');
      if (!(await this.claimUse(usable.code._id))) throw AppException.unprocessable(ErrorCode.DirectorCodeInvalid, REJECTION_MESSAGES.LIMIT_REACHED, { reason: 'LIMIT_REACHED' });
      referral = { directorId: usable.director._id, codeId: usable.code._id, codeUsed: usable.code.code, attributedAt: new Date() };
      await this.userModel.updateOne({ _id: userId, directorReferral: null }, { $set: { directorReferral: referral } });
    }
    if (!referral) return;
    const set = await this.profileModel.updateOne({ _id: profileId, directorReferral: null }, { $set: { directorReferral: referral } });
    if (set.modifiedCount === 0) return;
    const [director, code, profile] = await Promise.all([
      this.directorModel.findById(referral.directorId).exec(),
      this.codeModel.findById(referral.codeId).exec(),
      this.profileModel.findById(profileId, { displayName: 1 }).lean().exec(),
    ]);
    if (!director || !code) return;
    const name = profile?.displayName ?? user.fullName ?? 'a new host';
    await this.record('HOST_ONBOARD', { director, code, userId, hostProfileId: profileId, subjectName: name });
    await this.notify('DIRECTOR_HOST', `${director.name} brought in host ${name} using ${code.code}`, {
      directorId: String(director._id),
      userId: String(userId),
      hostProfileId: String(profileId),
      code: code.code,
    });
  }

  // ---- Checkout ------------------------------------------------------------------------

  /**
   * Checkout uses count only once paid. Before payment, unpaid unexpired
   * checkouts holding the code count too, so maxUses cannot be overshot by
   * many simultaneous checkouts. Throws LIMIT_REACHED.
   */
  async assertCheckoutCapacity(usable: UsableCode, now = new Date()): Promise<void> {
    const { code } = usable;
    if (!code.maxUses) return;
    const pending = await this.orderModel.countDocuments({ directorCodeId: code._id, status: OrderStatus.AwaitingPayment, expiresAt: { $gt: now } });
    if (code.usedCount + pending >= code.maxUses) {
      throw AppException.unprocessable(ErrorCode.DirectorCodeInvalid, REJECTION_MESSAGES.LIMIT_REACHED, { reason: 'LIMIT_REACHED' });
    }
  }

  /**
   * Called in the payment-confirmation transaction when an order with a
   * director code becomes PAID: counts the use and records the attribution
   * and admin notification. The buyer already paid the discounted total, so
   * this never fails because the code was paused meanwhile. Idempotent per
   * order (unique attribution).
   */
  async recordPaidCheckout(order: OrderDocument, session: ClientSession): Promise<void> {
    if (!order.directorCodeId || !order.directorId || order.standardFeeMinor == null) return;
    const already = await this.attributionModel.exists({ orderId: order._id }).session(session);
    if (already) return;
    const [code, director] = await Promise.all([
      this.codeModel.findById(order.directorCodeId).session(session).exec(),
      this.directorModel.findById(order.directorId).session(session).exec(),
    ]);
    if (!code || !director) return;
    await this.codeModel.updateOne({ _id: code._id }, { $inc: { usedCount: 1 } }, { session });
    const savingsMinor = Math.max(0, order.standardFeeMinor - order.feeMinor);
    await this.record(
      'CHECKOUT',
      {
        director,
        code,
        userId: order.userId,
        orderId: order._id,
        eventId: order.eventId,
        subjectName: order.buyer.name,
        originalFeeMinor: order.standardFeeMinor,
        discountedFeeMinor: order.feeMinor,
        savingsMinor,
        currency: order.currency,
      },
      session,
    );
    await this.notificationModel.create(
      [
        {
          type: 'DIRECTOR_CHECKOUT',
          message: `${director.name}'s code ${code.code} cut the Slotty fee on order ${order.reference} (${order.buyer.name}) from ${formatNaira(order.standardFeeMinor)} to ${formatNaira(order.feeMinor)}`.slice(0, 500),
          data: {
            directorId: String(director._id),
            orderId: String(order._id),
            orderReference: order.reference,
            code: code.code,
            originalFeeMinor: order.standardFeeMinor,
            discountedFeeMinor: order.feeMinor,
            savingsMinor,
          },
        },
      ],
      { session },
    );
  }

  private async record(
    eventType: AttributionEvent,
    input: {
      director: DirectorDocument;
      code: DirectorCodeDocument;
      userId: Types.ObjectId;
      subjectName?: string | null;
      hostProfileId?: Types.ObjectId;
      orderId?: Types.ObjectId;
      eventId?: Types.ObjectId;
      originalFeeMinor?: number;
      discountedFeeMinor?: number;
      savingsMinor?: number;
      currency?: string;
    },
    session?: ClientSession,
  ): Promise<void> {
    try {
      await this.attributionModel.create(
        [
          {
            directorId: input.director._id,
            codeId: input.code._id,
            code: input.code.code,
            eventType,
            userId: input.userId,
            hostProfileId: input.hostProfileId ?? null,
            orderId: input.orderId ?? null,
            eventId: input.eventId ?? null,
            subjectName: input.subjectName?.slice(0, 160) ?? null,
            originalFeeMinor: input.originalFeeMinor ?? null,
            discountedFeeMinor: input.discountedFeeMinor ?? null,
            savingsMinor: input.savingsMinor ?? null,
            currency: input.currency ?? null,
          },
        ],
        { session },
      );
    } catch (error) {
      // Already attributed (one per user / per order): keep the first, permanently.
      if (error instanceof mongo.MongoServerError && error.code === 11000) return;
      throw error;
    }
  }

  private async notify(type: string, message: string, data: Record<string, unknown>): Promise<void> {
    await this.notificationModel.create({ type, message: message.slice(0, 500), data });
  }

  // ---- Admin ----------------------------------------------------------------------------

  async listDirectors() {
    const directors = await this.directorModel.find().sort({ isActive: -1, createdAt: 1 }).lean().exec();
    const ids = directors.map((d) => d._id);
    const [codes, stats] = await Promise.all([
      this.codeModel.aggregate<{ _id: Types.ObjectId; codes: number; active: number }>([
        { $match: { directorId: { $in: ids } } },
        { $group: { _id: '$directorId', codes: { $sum: 1 }, active: { $sum: { $cond: ['$isActive', 1, 0] } } } },
      ]),
      this.attributionModel.aggregate<{ _id: { d: Types.ObjectId; t: AttributionEvent }; n: number; savings: number }>([
        { $match: { directorId: { $in: ids } } },
        { $group: { _id: { d: '$directorId', t: '$eventType' }, n: { $sum: 1 }, savings: { $sum: { $ifNull: ['$savingsMinor', 0] } } } },
      ]),
    ]);
    const codeBy = new Map(codes.map((c) => [String(c._id), c]));
    const stat = (id: Types.ObjectId, t: AttributionEvent) => stats.find((s) => String(s._id.d) === String(id) && s._id.t === t);
    return directors.map((d) => ({
      id: String(d._id),
      name: d.name,
      email: d.email ?? null,
      phone: d.phone ?? null,
      userId: d.userId ? String(d.userId) : null,
      isActive: d.isActive,
      codesCount: codeBy.get(String(d._id))?.codes ?? 0,
      activeCodesCount: codeBy.get(String(d._id))?.active ?? 0,
      signups: stat(d._id, 'SIGNUP')?.n ?? 0,
      hosts: stat(d._id, 'HOST_ONBOARD')?.n ?? 0,
      checkouts: stat(d._id, 'CHECKOUT')?.n ?? 0,
      totalSavingsMinor: stat(d._id, 'CHECKOUT')?.savings ?? 0,
      createdAt: d.createdAt,
    }));
  }

  private async assertSlot(excludeId?: Types.ObjectId): Promise<void> {
    const active = await this.directorModel.countDocuments({ isActive: true, ...(excludeId ? { _id: { $ne: excludeId } } : {}) });
    if (active >= MAX_ACTIVE_DIRECTORS) {
      throw AppException.unprocessable(ErrorCode.ValidationFailed, `Slotty can have at most ${MAX_ACTIVE_DIRECTORS} active directors. Deactivate one first.`);
    }
  }

  async createDirector(input: { name: string; email?: string; phone?: string; userId?: string }, adminId: string) {
    await this.assertSlot();
    const director = await this.directorModel.create({
      name: input.name.trim(),
      email: input.email ?? null,
      phone: input.phone ?? null,
      userId: input.userId ? new Types.ObjectId(input.userId) : null,
      isActive: true,
    });
    // Close the race where two admins add the 5th director at the same time.
    if ((await this.directorModel.countDocuments({ isActive: true })) > MAX_ACTIVE_DIRECTORS) {
      await this.directorModel.deleteOne({ _id: director._id });
      throw AppException.conflict(ErrorCode.Conflict, `Slotty can have at most ${MAX_ACTIVE_DIRECTORS} active directors`);
    }
    await this.audit.record({ actorId: adminId, actorType: ActorType.Admin, action: AuditAction.DirectorCreated, targetType: 'Director', targetId: director.id, after: { name: director.name } });
    return director;
  }

  async updateDirector(id: string, patch: { name?: string; email?: string | null; phone?: string | null; isActive?: boolean }, adminId: string) {
    const director = await this.directorModel.findById(id).exec();
    if (!director) throw AppException.notFound('Director');
    if (patch.isActive === true && !director.isActive) await this.assertSlot(director._id);
    const before = { name: director.name, isActive: director.isActive };
    if (patch.name !== undefined) director.name = patch.name.trim();
    if (patch.email !== undefined) director.email = patch.email;
    if (patch.phone !== undefined) director.phone = patch.phone;
    if (patch.isActive !== undefined) director.isActive = patch.isActive;
    await director.save();
    // Deactivating a director pauses all their codes.
    if (patch.isActive === false) await this.codeModel.updateMany({ directorId: director._id, isActive: true }, { $set: { isActive: false } });
    await this.audit.record({ actorId: adminId, actorType: ActorType.Admin, action: AuditAction.DirectorUpdated, targetType: 'Director', targetId: director.id, before, after: { name: director.name, isActive: director.isActive } });
    return director;
  }

  async listCodes(filter: { directorId?: string; isActive?: boolean }) {
    const q: FilterQuery<DirectorCode> = {};
    if (filter.directorId) q.directorId = new Types.ObjectId(filter.directorId);
    if (filter.isActive !== undefined) q.isActive = filter.isActive;
    const codes = await this.codeModel.find(q).sort({ createdAt: -1 }).exec();
    const directors = await this.directorModel.find({ _id: { $in: codes.map((c) => c.directorId) } }, { name: 1 }).lean().exec();
    const nameBy = new Map(directors.map((d) => [String(d._id), d.name]));
    return codes.map((c) => this.presentCode(c, nameBy.get(String(c.directorId)) ?? null));
  }

  presentCode(c: DirectorCodeDocument, directorName: string | null) {
    const now = new Date();
    const status = !c.isActive
      ? 'PAUSED'
      : c.startsAt > now
        ? 'SCHEDULED'
        : c.expiresAt && c.expiresAt <= now
          ? 'EXPIRED'
          : c.maxUses && c.usedCount >= c.maxUses
            ? 'EXHAUSTED'
            : 'LIVE';
    return {
      id: c.id as string,
      directorId: String(c.directorId),
      directorName,
      code: c.code,
      purpose: c.purpose,
      isActive: c.isActive,
      status,
      startsAt: c.startsAt,
      expiresAt: c.expiresAt ?? null,
      maxUses: c.maxUses ?? null,
      usedCount: c.usedCount,
      standardFeeBps: c.standardFeeBps,
      discountedFeeBps: c.discountedFeeBps,
      label: c.label ?? null,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    };
  }

  private assertFeeOrder(standardFeeBps: number, discountedFeeBps: number): void {
    if (discountedFeeBps > standardFeeBps) {
      throw AppException.badRequest(ErrorCode.ValidationFailed, 'discountedFeeBps must not be higher than standardFeeBps');
    }
  }

  private assertWindow(startsAt: Date, expiresAt: Date | null | undefined): void {
    if (expiresAt && expiresAt <= startsAt) throw AppException.badRequest(ErrorCode.ValidationFailed, 'expiresAt must be after startsAt');
  }

  async createCode(
    input: { directorId: string; code: string; purpose: DirectorCodePurpose; isActive?: boolean; startsAt?: Date; expiresAt?: Date | null; maxUses?: number | null; standardFeeBps?: number; discountedFeeBps?: number; label?: string },
    adminId: string,
  ) {
    const director = await this.directorModel.findById(input.directorId).exec();
    if (!director) throw AppException.notFound('Director');
    if (!director.isActive) throw AppException.unprocessable(ErrorCode.ValidationFailed, 'This director is inactive');
    const code = normalizeDirectorCode(input.code);
    if (!CODE_RE.test(code)) throw AppException.badRequest(ErrorCode.ValidationFailed, 'Code must be 3-32 letters, digits, - or _');
    const standardFeeBps = input.standardFeeBps ?? 500;
    const discountedFeeBps = input.discountedFeeBps ?? 300;
    this.assertFeeOrder(standardFeeBps, discountedFeeBps);
    const startsAt = input.startsAt ?? new Date();
    this.assertWindow(startsAt, input.expiresAt);
    try {
      const created = await this.codeModel.create({
        directorId: director._id,
        code,
        purpose: input.purpose,
        isActive: input.isActive ?? false,
        startsAt,
        expiresAt: input.expiresAt ?? null,
        maxUses: input.maxUses ?? null,
        standardFeeBps,
        discountedFeeBps,
        label: input.label ?? null,
      });
      await this.audit.record({ actorId: adminId, actorType: ActorType.Admin, action: AuditAction.DirectorCodeCreated, targetType: 'DirectorCode', targetId: created.id, after: this.presentCode(created, director.name) });
      return this.presentCode(created, director.name);
    } catch (error) {
      if (error instanceof mongo.MongoServerError && error.code === 11000) throw AppException.conflict(ErrorCode.Conflict, 'That code already exists');
      throw error;
    }
  }

  async updateCode(
    id: string,
    patch: { code?: string; purpose?: DirectorCodePurpose; startsAt?: Date; expiresAt?: Date | null; maxUses?: number | null; standardFeeBps?: number; discountedFeeBps?: number; label?: string | null },
    adminId: string,
  ) {
    const code = await this.codeModel.findById(id).exec();
    if (!code) throw AppException.notFound('Director code');
    const director = await this.directorModel.findById(code.directorId, { name: 1 }).lean().exec();
    const before = this.presentCode(code, director?.name ?? null);
    if (patch.code !== undefined) {
      const next = normalizeDirectorCode(patch.code);
      if (next !== code.code && code.usedCount > 0) throw AppException.unprocessable(ErrorCode.ValidationFailed, 'A code that has been used cannot be renamed. Create a new code instead.');
      if (!CODE_RE.test(next)) throw AppException.badRequest(ErrorCode.ValidationFailed, 'Code must be 3-32 letters, digits, - or _');
      code.code = next;
    }
    if (patch.purpose !== undefined) code.purpose = patch.purpose;
    if (patch.startsAt !== undefined) code.startsAt = patch.startsAt;
    if (patch.expiresAt !== undefined) code.expiresAt = patch.expiresAt;
    if (patch.maxUses !== undefined) {
      if (patch.maxUses !== null && patch.maxUses < code.usedCount) throw AppException.badRequest(ErrorCode.ValidationFailed, `maxUses cannot be below the ${code.usedCount} uses so far`);
      code.maxUses = patch.maxUses;
    }
    if (patch.standardFeeBps !== undefined) code.standardFeeBps = patch.standardFeeBps;
    if (patch.discountedFeeBps !== undefined) code.discountedFeeBps = patch.discountedFeeBps;
    if (patch.label !== undefined) code.label = patch.label;
    this.assertFeeOrder(code.standardFeeBps, code.discountedFeeBps);
    this.assertWindow(code.startsAt, code.expiresAt);
    try {
      await code.save();
    } catch (error) {
      if (error instanceof mongo.MongoServerError && error.code === 11000) throw AppException.conflict(ErrorCode.Conflict, 'That code already exists');
      throw error;
    }
    const after = this.presentCode(code, director?.name ?? null);
    await this.audit.record({ actorId: adminId, actorType: ActorType.Admin, action: AuditAction.DirectorCodeUpdated, targetType: 'DirectorCode', targetId: code.id, before, after });
    return after;
  }

  /** Takes effect immediately for new uses; existing attributions are never changed. */
  async setActive(id: string, active: boolean, adminId: string, note?: string) {
    const code = await this.codeModel.findById(id).exec();
    if (!code) throw AppException.notFound('Director code');
    const director = await this.directorModel.findById(code.directorId).exec();
    if (active && !director?.isActive) throw AppException.unprocessable(ErrorCode.ValidationFailed, 'This director is inactive');
    code.isActive = active;
    await code.save();
    await this.audit.record({
      actorId: adminId,
      actorType: ActorType.Admin,
      action: active ? AuditAction.DirectorCodeActivated : AuditAction.DirectorCodePaused,
      targetType: 'DirectorCode',
      targetId: code.id,
      after: { isActive: active, note: note ?? null },
    });
    return this.presentCode(code, director?.name ?? null);
  }

  async listAttributions(filter: { directorId?: string; eventType?: AttributionEvent }, skip: number, limit: number) {
    const q: FilterQuery<DirectorAttribution> = {};
    if (filter.directorId) q.directorId = new Types.ObjectId(filter.directorId);
    if (filter.eventType) q.eventType = filter.eventType;
    const [rows, total] = await Promise.all([
      this.attributionModel.find(q).sort({ createdAt: -1 }).skip(skip).limit(limit).lean().exec(),
      this.attributionModel.countDocuments(q),
    ]);
    const directors = await this.directorModel.find({ _id: { $in: rows.map((r) => r.directorId) } }, { name: 1 }).lean().exec();
    const nameBy = new Map(directors.map((d) => [String(d._id), d.name]));
    return {
      total,
      items: rows.map((r) => ({
        id: String(r._id),
        directorId: String(r.directorId),
        directorName: nameBy.get(String(r.directorId)) ?? null,
        code: r.code,
        eventType: r.eventType,
        userId: String(r.userId),
        subjectName: r.subjectName ?? null,
        hostProfileId: r.hostProfileId ? String(r.hostProfileId) : null,
        orderId: r.orderId ? String(r.orderId) : null,
        eventId: r.eventId ? String(r.eventId) : null,
        originalFeeMinor: r.originalFeeMinor ?? null,
        discountedFeeMinor: r.discountedFeeMinor ?? null,
        savingsMinor: r.savingsMinor ?? null,
        currency: r.currency ?? null,
        createdAt: r.createdAt,
      })),
    };
  }

  async listNotifications(unreadOnly: boolean, skip: number, limit: number) {
    const q = unreadOnly ? { readAt: null } : {};
    const [items, total, unread] = await Promise.all([
      this.notificationModel.find(q).sort({ createdAt: -1 }).skip(skip).limit(limit).lean().exec(),
      this.notificationModel.countDocuments(q),
      this.notificationModel.countDocuments({ readAt: null }),
    ]);
    return {
      total,
      unread,
      items: items.map((n) => ({ id: String(n._id), type: n.type, message: n.message, data: n.data, readAt: n.readAt ?? null, createdAt: n.createdAt })),
    };
  }

  async markNotificationRead(id: string, adminId: string): Promise<void> {
    const res = await this.notificationModel.updateOne({ _id: id, readAt: null }, { $set: { readAt: new Date(), readBy: new Types.ObjectId(adminId) } });
    if (res.matchedCount === 0 && !(await this.notificationModel.exists({ _id: id }))) throw AppException.notFound('Notification');
  }
}
