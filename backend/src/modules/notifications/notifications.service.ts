import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, mongo, Types } from 'mongoose';
import { NotificationChannel, NotificationStatus } from '../../common/enums';
import { hmacSha256, safeEqual } from '../../common/utils/crypto.util';
import { AppConfig } from '../../config/configuration';
import { JobHandler, JobHandlerRegistry, JobName, JobScheduler, QueueName } from '../../jobs/job-scheduler';
import { EmailAttachment, EmailProvider, PermanentDeliveryError, SmsProvider, WhatsAppProvider } from './providers/notification-providers';
import { EmailSuppression, Notification, NotificationDocument } from './schemas/notification.schemas';
import { NotificationTemplate, renderEmail, renderShortText } from './templates';

export interface NotifyInput {
  channel: NotificationChannel;
  to: string;
  template: NotificationTemplate;
  variables: Record<string, unknown>;
  userId?: string | Types.ObjectId | null;
  /** Same key twice => only one message (e.g. "reminder:day-before:<ticketOwner>:<event>"). */
  dedupeKey?: string;
  headers?: Record<string, string>;
  /** Do not send after this time (skipped instead): e.g. event reminders and ticket emails once the event is over. */
  expiresAt?: Date | null;
}

/** Adds content resolved at send time (never stored), e.g. ticket QR codes for an order confirmation. */
export type EmailEnricher = (variables: Record<string, unknown>) => Promise<{ variables?: Record<string, unknown>; attachments?: EmailAttachment[] }>;

const MAX_ATTEMPTS = 5;
const HOUR_MS = 3_600_000;

/**
 * Expiry for records queued before expiresAt existed (e.g. stuck by the old
 * job-id bug and later re-queued): never send a reminder after the event
 * started or a ticket email after the event is over.
 */
function legacyExpiry(template: string, variables: Record<string, unknown>): Date | null {
  const date = (v: unknown) => {
    const d = typeof v === 'string' || v instanceof Date ? new Date(v) : null;
    return d && !Number.isNaN(d.getTime()) ? d : null;
  };
  const startAt = date(variables.startAt);
  if (template === NotificationTemplate.EventReminder) return startAt;
  if (template === NotificationTemplate.OrderConfirmed || template === NotificationTemplate.TicketLink) {
    return date(variables.endAt) ?? (startAt ? new Date(startAt.getTime() + 24 * HOUR_MS) : null);
  }
  return null;
}

@Injectable()
export class NotificationsService implements OnModuleInit, JobHandler {
  private readonly logger = new Logger(NotificationsService.name);
  private readonly enrichers = new Map<NotificationTemplate, EmailEnricher>();

  constructor(
    @InjectModel(Notification.name) private readonly notificationModel: Model<Notification>,
    @InjectModel(EmailSuppression.name) private readonly suppressionModel: Model<EmailSuppression>,
    private readonly jobs: JobScheduler,
    private readonly registry: JobHandlerRegistry,
    private readonly email: EmailProvider,
    private readonly sms: SmsProvider,
    private readonly whatsapp: WhatsAppProvider,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  onModuleInit(): void {
    this.registry.register(QueueName.Notifications, this);
  }

  registerEmailEnricher(template: NotificationTemplate, enricher: EmailEnricher): void {
    this.enrichers.set(template, enricher);
  }

  /**
   * Records and queues a message. Never blocks the caller on delivery.
   * Returns false if the dedupe key was already used.
   */
  async queue(input: NotifyInput): Promise<boolean> {
    let doc: NotificationDocument;
    try {
      doc = await this.notificationModel.create({
        userId: input.userId ? new Types.ObjectId(String(input.userId)) : null,
        channel: input.channel,
        recipient: input.to,
        template: input.template,
        variables: { ...input.variables, ...(input.headers ? { __headers: input.headers } : {}) },
        dedupeKey: input.dedupeKey ?? null,
        expiresAt: input.expiresAt ?? null,
      });
    } catch (error) {
      if (error instanceof mongo.MongoServerError && error.code === 11000) return false;
      throw error;
    }
    await this.jobs.enqueue(QueueName.Notifications, JobName.SendNotification, { notificationId: doc.id }, { jobId: `notification:${doc.id}` });
    return true;
  }

  /**
   * Sends immediately without persisting the variables. Used for one-time
   * codes so the plaintext code never lands in the database or Redis.
   */
  async sendSensitiveNow(input: Omit<NotifyInput, 'dedupeKey'>): Promise<void> {
    const record = await this.notificationModel.create({
      userId: input.userId ? new Types.ObjectId(String(input.userId)) : null,
      channel: input.channel,
      recipient: input.to,
      template: input.template,
      variables: { redacted: true },
      attempts: 1,
    });
    try {
      const result = await this.deliver(input.channel, input.to, input.template, input.variables, record.id);
      await this.notificationModel.updateOne(
        { _id: record._id },
        { $set: { status: NotificationStatus.Sent, sentAt: new Date(), providerMessageId: result } },
      );
    } catch (error) {
      await this.notificationModel.updateOne(
        { _id: record._id },
        { $set: { status: NotificationStatus.Failed, lastError: (error as Error).message.slice(0, 1000) } },
      );
      throw error;
    }
  }

  async handle(name: JobName, data: unknown): Promise<void> {
    if (name !== JobName.SendNotification) return;
    const { notificationId } = data as { notificationId: string };
    await this.processQueued(notificationId);
  }

  /**
   * Safety net: messages recorded but never handed to the queue (e.g. Redis
   * was unreachable). Re-queued under their original job id, so BullMQ
   * ignores them if the job already exists: nothing is sent twice.
   */
  async requeueStale(now = new Date(), batchSize = 500): Promise<number> {
    const stale = await this.notificationModel
      .find({ status: NotificationStatus.Queued, createdAt: { $lte: new Date(now.getTime() - 10 * 60_000), $gte: new Date(now.getTime() - 7 * 86_400_000) } }, { _id: 1 })
      .sort({ createdAt: 1 })
      .limit(batchSize)
      .lean()
      .exec();
    for (const n of stale) {
      await this.jobs.enqueue(QueueName.Notifications, JobName.SendNotification, { notificationId: String(n._id) }, { jobId: `notification:${String(n._id)}` });
    }
    return stale.length;
  }

  /** Idempotent: a SENT/SKIPPED/FAILED record is never sent again. */
  async processQueued(notificationId: string): Promise<void> {
    const claimed = await this.notificationModel.findOneAndUpdate(
      { _id: notificationId, status: NotificationStatus.Queued },
      { $inc: { attempts: 1 } },
      { new: true },
    );
    if (!claimed) return;
    const { __headers, ...variables } = claimed.variables as Record<string, unknown> & { __headers?: Record<string, string> };
    const expiresAt = claimed.expiresAt ?? legacyExpiry(claimed.template, variables);
    if (expiresAt && expiresAt <= new Date()) {
      await this.notificationModel.updateOne({ _id: claimed._id }, { $set: { status: NotificationStatus.Skipped, lastError: 'EXPIRED: too late to be useful' } });
      return;
    }
    try {
      const providerMessageId = await this.deliver(claimed.channel, claimed.recipient, claimed.template as NotificationTemplate, variables, claimed.id, __headers);
      await this.notificationModel.updateOne(
        { _id: claimed._id },
        { $set: { status: NotificationStatus.Sent, sentAt: new Date(), providerMessageId, lastError: null } },
      );
    } catch (error) {
      const message = (error as Error).message.slice(0, 1000);
      if (error instanceof PermanentDeliveryError) {
        await this.notificationModel.updateOne({ _id: claimed._id }, { $set: { status: NotificationStatus.Skipped, lastError: message } });
        this.logger.warn({ msg: 'Notification not deliverable', notificationId, error: message });
        return;
      }
      const final = claimed.attempts >= MAX_ATTEMPTS;
      await this.notificationModel.updateOne(
        { _id: claimed._id },
        { $set: { lastError: message, ...(final ? { status: NotificationStatus.Failed } : {}) } },
      );
      // Rethrow so the queue retries with backoff.
      if (!final) throw error;
      this.logger.error({ msg: 'Notification failed permanently', notificationId, error: message });
    }
  }

  private async deliver(
    channel: NotificationChannel,
    to: string,
    template: NotificationTemplate,
    variables: Record<string, unknown>,
    idempotencyKey: string,
    headers?: Record<string, string>,
  ): Promise<string | null> {
    switch (channel) {
      case NotificationChannel.Email: {
        const enricher = this.enrichers.get(template);
        const extra = enricher ? await enricher(variables) : {};
        const rendered = renderEmail(template, { ...variables, ...extra.variables });
        return (await this.email.send({ to, ...rendered, headers, idempotencyKey, attachments: extra.attachments })).providerMessageId;
      }
      case NotificationChannel.Sms:
        if (!this.sms.enabled) throw new PermanentDeliveryError('SMS delivery is not configured');
        return (await this.sms.send({ to, body: renderShortText(template, variables) })).providerMessageId;
      case NotificationChannel.WhatsApp:
        if (!this.whatsapp.enabled) throw new PermanentDeliveryError('WhatsApp delivery is not configured');
        return (await this.whatsapp.send({ to, body: renderShortText(template, variables) })).providerMessageId;
    }
  }

  get smsEnabled(): boolean {
    return this.sms.enabled;
  }

  get whatsappEnabled(): boolean {
    return this.whatsapp.enabled;
  }

  // ---- Host message unsubscribe -------------------------------------------------

  /** Signed token so the unsubscribe link cannot be forged for other people. */
  createUnsubscribeToken(userId: string, hostId: string): string {
    const payload = `${userId}.${hostId}`;
    return `${payload}.${hmacSha256(this.config.get('security', { infer: true }).qrSigningSecret, `unsubscribe|${payload}`)}`;
  }

  async unsubscribe(token: string): Promise<boolean> {
    const [userId, hostId, signature] = token.split('.');
    if (!userId || !hostId || !signature || !Types.ObjectId.isValid(userId) || !Types.ObjectId.isValid(hostId)) return false;
    const expected = hmacSha256(this.config.get('security', { infer: true }).qrSigningSecret, `unsubscribe|${userId}.${hostId}`);
    if (!safeEqual(expected, signature)) return false;
    await this.suppressionModel.updateOne(
      { userId: new Types.ObjectId(userId), hostId: new Types.ObjectId(hostId) },
      { $setOnInsert: { userId: new Types.ObjectId(userId), hostId: new Types.ObjectId(hostId) } },
      { upsert: true },
    );
    return true;
  }

  async suppressedUserIds(hostId: string): Promise<Set<string>> {
    const rows = await this.suppressionModel.find({ hostId: new Types.ObjectId(hostId) }, { userId: 1 }).lean().exec();
    return new Set(rows.map((r) => String(r.userId)));
  }
}
