export enum QueueName {
  Reservations = 'reservations',
  Notifications = 'notifications',
  Refunds = 'refunds',
  Payouts = 'payouts',
  Maintenance = 'maintenance',
}

export enum JobName {
  ExpireReservation = 'expire-reservation',
  SendNotification = 'send-notification',
  ProcessRefund = 'process-refund',
  ExecutePayoutTransfer = 'execute-payout-transfer',
  SweepExpiredReservations = 'sweep-expired-reservations',
  MarkEndedEvents = 'mark-ended-events',
  QueueEventReminders = 'queue-event-reminders',
  ReconcilePayments = 'reconcile-payments',
}

/**
 * BullMQ rejects custom job ids that contain ":" (its key separator) or are
 * plain integers. Ids stay deterministic, so de-duplication still works.
 */
export function toQueueJobId(id: string): string {
  const safe = id.replace(/:/g, '_');
  return /^\d+$/.test(safe) ? `id_${safe}` : safe;
}

export interface EnqueueOptions {
  delayMs?: number;
  /** Deterministic id: enqueuing the same id twice is a no-op (BullMQ dedupe). */
  jobId?: string;
  attempts?: number;
}

/**
 * Port for background work. Domain services depend on this abstraction, never
 * on BullMQ directly. Jobs must be idempotent: every handler re-checks state
 * in the database before acting, because jobs can be retried or delivered
 * more than once.
 */
export abstract class JobScheduler {
  abstract enqueue<T extends object>(queue: QueueName, name: JobName, data: T, options?: EnqueueOptions): Promise<void>;
}

export interface JobHandler {
  handle(name: JobName, data: unknown): Promise<void>;
}

/** Handlers register themselves at module init; drivers dispatch to them. */
export class JobHandlerRegistry {
  private readonly handlers = new Map<QueueName, JobHandler>();

  register(queue: QueueName, handler: JobHandler): void {
    if (this.handlers.has(queue)) throw new Error(`Handler already registered for queue ${queue}`);
    this.handlers.set(queue, handler);
  }

  get(queue: QueueName): JobHandler | undefined {
    return this.handlers.get(queue);
  }
}

/** Recurring maintenance jobs and their intervals. */
export const MAINTENANCE_SCHEDULE: { name: JobName; everyMs: number }[] = [
  // Safety net behind the per-order delayed expiry job.
  { name: JobName.SweepExpiredReservations, everyMs: 60_000 },
  { name: JobName.MarkEndedEvents, everyMs: 15 * 60_000 },
  { name: JobName.QueueEventReminders, everyMs: 15 * 60_000 },
  { name: JobName.ReconcilePayments, everyMs: 10 * 60_000 },
];
