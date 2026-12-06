import { Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import { EnqueueOptions, JobHandlerRegistry, JobName, JobScheduler, QueueName, toQueueJobId } from './job-scheduler';

export interface RecordedJob {
  queue: QueueName;
  name: JobName;
  data: unknown;
  options: EnqueueOptions;
}

/**
 * In-process scheduler for automated tests. Jobs are recorded and only run
 * when a test calls `runPending()`, which keeps tests deterministic.
 * Delayed jobs are run regardless of their delay; tests that care about
 * timing manipulate the database clock fields instead. Refused in production
 * by environment validation.
 */
@Injectable()
export class InlineJobScheduler extends JobScheduler implements OnApplicationShutdown {
  private readonly logger = new Logger('InlineJobs');
  readonly pending: RecordedJob[] = [];
  readonly history: RecordedJob[] = [];
  private readonly seenJobIds = new Set<string>();

  constructor(private readonly registry: JobHandlerRegistry) {
    super();
  }

  async enqueue<T extends object>(queue: QueueName, name: JobName, data: T, options: EnqueueOptions = {}): Promise<void> {
    if (options.jobId) {
      // Same id rules as BullMQ, so tests fail where production would.
      const jobId = toQueueJobId(options.jobId);
      if (jobId.includes(':') || /^\d+$/.test(jobId)) throw new Error(`Invalid job id for BullMQ: ${jobId}`);
      if (this.seenJobIds.has(jobId)) return;
      this.seenJobIds.add(jobId);
    }
    const job = { queue, name, data, options };
    this.pending.push(job);
    this.history.push(job);
  }

  /** Runs queued jobs (and any they enqueue) until the queue is empty. Optionally filter by queue. */
  async runPending(filter?: QueueName): Promise<void> {
    for (let guard = 0; guard < 1000; guard++) {
      const index = this.pending.findIndex((j) => !filter || j.queue === filter);
      if (index === -1) return;
      const [job] = this.pending.splice(index, 1);
      await this.runJob(job);
    }
    throw new Error('InlineJobScheduler: too many chained jobs');
  }

  async runJob(job: Pick<RecordedJob, 'queue' | 'name' | 'data'>): Promise<void> {
    const handler = this.registry.get(job.queue);
    if (!handler) throw new Error(`No handler registered for queue ${job.queue}`);
    await handler.handle(job.name, job.data);
  }

  clear(): void {
    this.pending.length = 0;
    this.history.length = 0;
    this.seenJobIds.clear();
  }

  onApplicationShutdown(): void {
    if (this.pending.length > 0) this.logger.debug(`${this.pending.length} inline jobs discarded at shutdown`);
  }
}
