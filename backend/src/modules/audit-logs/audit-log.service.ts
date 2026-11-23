import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { hkdfSync } from 'crypto';
import { ClientSession, FilterQuery, Model, Types } from 'mongoose';
import { RequestContext } from '../../common/context/request-context';
import { hmacSha256, safeEqual } from '../../common/utils/crypto.util';
import { AppConfig } from '../../config/configuration';
import { ActorType, AuditLog, AuditLogDocument, Counter } from './schemas/audit-log.schema';

export interface AuditEntryInput {
  actorId?: string | Types.ObjectId | null;
  actorType: ActorType;
  action: string;
  targetType: string;
  targetId?: string | Types.ObjectId | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  metadata?: Record<string, unknown> | null;
}

/** Keys whose values must never be written to the audit trail. */
const REDACTED_KEYS = /password|secret|token|otp|code$|accountnumber|authorization|cvv|pin/i;

function redact(value: unknown, depth = 0): unknown {
  if (depth > 5 || value === null || value === undefined) return value;
  if (value instanceof Types.ObjectId) return value.toHexString();
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));
  if (typeof value === 'object') {
    // Mongoose documents/subdocuments carry circular internals: use their plain form.
    const withToObject = value as { toObject?: () => unknown };
    if (typeof withToObject.toObject === 'function') return redact(withToObject.toObject(), depth + 1);
    const proto = Object.getPrototypeOf(value) as unknown;
    if (proto !== Object.prototype && proto !== null) return String(value);
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = REDACTED_KEYS.test(k) ? '[REDACTED]' : redact(v, depth + 1);
    }
    return out;
  }
  return value;
}

/** Deterministic JSON (sorted keys) so signatures are stable. */
function canonical(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value ?? null);
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : 1));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(',')}}`;
}

export interface AuditVerificationResult {
  checked: number;
  firstSeq: number | null;
  lastSeq: number | null;
  missingSeqs: number[];
  invalidSignatures: number[];
  intact: boolean;
}

@Injectable()
export class AuditLogService {
  private readonly logger = new Logger(AuditLogService.name);
  private readonly signingKey: Buffer;

  constructor(
    @InjectModel(AuditLog.name) private readonly auditModel: Model<AuditLog>,
    @InjectModel(Counter.name) private readonly counterModel: Model<Counter>,
    config: ConfigService<AppConfig, true>,
  ) {
    // Separate key derived for this purpose so the encryption key itself is never used as an HMAC key.
    this.signingKey = Buffer.from(
      hkdfSync('sha256', config.get('security', { infer: true }).dataEncryptionKey, Buffer.alloc(0), 'slotty-audit-log-v1', 32),
    );
  }

  /**
   * Appends an entry. Pass the transaction session when the audited change is
   * transactional, so the entry and the change commit or abort together.
   */
  async record(input: AuditEntryInput, session?: ClientSession): Promise<void> {
    const ctx = RequestContext.get();
    const counter = await this.counterModel.findOneAndUpdate(
      { _id: 'audit_logs' },
      { $inc: { seq: 1 } },
      { upsert: true, new: true, session },
    );
    const entry = {
      seq: counter.seq,
      actorId: input.actorId ? new Types.ObjectId(String(input.actorId)) : null,
      actorType: input.actorType,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId ? String(input.targetId) : null,
      before: (redact(input.before) as Record<string, unknown> | undefined) ?? null,
      after: (redact(input.after) as Record<string, unknown> | undefined) ?? null,
      metadata: (redact(input.metadata) as Record<string, unknown> | undefined) ?? null,
      ip: ctx?.ip ?? null,
      userAgent: ctx?.userAgent ?? null,
      correlationId: ctx?.correlationId ?? null,
      createdAt: new Date(),
    };
    const signature = this.sign(entry);
    await this.auditModel.create([{ ...entry, signature }], { session });
  }

  /** Best-effort variant for non-transactional contexts: never fails the caller, but logs loudly. */
  async recordSafely(input: AuditEntryInput): Promise<void> {
    try {
      await this.record(input);
    } catch (error) {
      this.logger.error({ msg: 'Failed to write audit log entry', action: input.action, error: (error as Error).message });
    }
  }

  async list(filter: FilterQuery<AuditLog>, skip: number, limit: number): Promise<{ items: AuditLogDocument[]; total: number }> {
    const [items, total] = await Promise.all([
      this.auditModel.find(filter).sort({ seq: -1 }).skip(skip).limit(limit).exec(),
      this.auditModel.countDocuments(filter),
    ]);
    return { items, total };
  }

  /** Checks sequence continuity and signatures for a range of entries. */
  async verify(fromSeq = 1, limit = 10_000): Promise<AuditVerificationResult> {
    const entries = await this.auditModel.find({ seq: { $gte: fromSeq } }).sort({ seq: 1 }).limit(limit).lean().exec();
    const missingSeqs: number[] = [];
    const invalidSignatures: number[] = [];
    let expected = fromSeq;
    for (const entry of entries) {
      while (expected < entry.seq) missingSeqs.push(expected++);
      expected = entry.seq + 1;
      const { signature, _id, __v, ...content } = entry as typeof entry & { _id: unknown; __v?: unknown };
      void _id;
      void __v;
      if (!safeEqual(this.sign(content), signature)) invalidSignatures.push(entry.seq);
    }
    return {
      checked: entries.length,
      firstSeq: entries[0]?.seq ?? null,
      lastSeq: entries[entries.length - 1]?.seq ?? null,
      missingSeqs: missingSeqs.slice(0, 1000),
      invalidSignatures: invalidSignatures.slice(0, 1000),
      intact: missingSeqs.length === 0 && invalidSignatures.length === 0,
    };
  }

  private sign(entry: Record<string, unknown>): string {
    const material = canonical({
      seq: entry.seq,
      actorId: entry.actorId ? String(entry.actorId) : null,
      actorType: entry.actorType,
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId ?? null,
      before: entry.before ?? null,
      after: entry.after ?? null,
      metadata: entry.metadata ?? null,
      ip: entry.ip ?? null,
      userAgent: entry.userAgent ?? null,
      correlationId: entry.correlationId ?? null,
      createdAt: entry.createdAt instanceof Date ? entry.createdAt.toISOString() : String(entry.createdAt),
    });
    return hmacSha256(this.signingKey, material);
  }
}
