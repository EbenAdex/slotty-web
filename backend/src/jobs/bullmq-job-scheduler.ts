import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Job, Queue, Worker } from 'bullmq';
import { AppConfig } from '../config/configuration';
import { EnqueueOptions, JobHandlerRegistry, JobName, JobScheduler, MAINTENANCE_SCHEDULE, QueueName, toQueueJobId } from './job-scheduler';
import { RedisConnectionFactory } from './redis-connection.factory';

const WORKER_CONCURRENCY: Record<QueueName, number> = {
  [QueueName.Reservations]: 10,
  [QueueName.Notifications]: 10,
  [QueueName.Refunds]: 2,
  [QueueName.Payouts]: 1,
  [QueueName.Maintenance]: 1,
};

/** Durable Redis-backed scheduler. Workers run in this process when JOBS_ENABLED=true. */
@Injectable()
export class BullMqJobScheduler extends JobScheduler implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger('Jobs');
  private readonly queues = new Map<QueueName, Queue>();
  private readonly workers: Worker[] = [];

  constructor(
    private readonly registry: JobHandlerRegistry,
    private readonly redis: RedisConnectionFactory,
    private readonly config: ConfigService<AppConfig, true>,
  ) {
    super();
    for (const name of Object.values(QueueName)) {
      this.queues.set(
        name,
        new Queue(name, {
          connection: this.redis.create(`queue:${name}`),
          defaultJobOptions: {
            attempts: 5,
            backoff: { type: 'exponential', delay: 5_000 },
            removeOnComplete: { age: 24 * 3600, count: 5_000 },
            removeOnFail: { age: 14 * 24 * 3600 },
          },
        }),
      );
    }
  }

  async enqueue<T extends object>(queue: QueueName, name: JobName, data: T, options: EnqueueOptions = {}): Promise<void> {
    const q = this.queues.get(queue);
    if (!q) throw new Error(`Unknown queue ${queue}`);
    await q.add(name, data, {
      delay: options.delayMs,
      jobId: options.jobId ? toQueueJobId(options.jobId) : undefined,
      ...(options.attempts ? { attempts: options.attempts } : {}),
    });
  }

  async onApplicationBootstrap(): Promise<void> {
    if (!this.config.get('jobsEnabled', { infer: true })) {
      this.logger.log('Queue workers disabled on this instance (JOBS_ENABLED=false)');
      return;
    }
    for (const queueName of Object.values(QueueName)) {
      const worker = new Worker(
        queueName,
        async (job: Job) => {
          const handler = this.registry.get(queueName);
          if (!handler) throw new Error(`No handler registered for queue ${queueName}`);
          await handler.handle(job.name as JobName, job.data);
        },
        { connection: this.redis.create(`worker:${queueName}`), concurrency: WORKER_CONCURRENCY[queueName] },
      );
      worker.on('failed', (job, err) =>
        this.logger.error({ msg: 'Job failed', queue: queueName, job: job?.name, jobId: job?.id, attempt: job?.attemptsMade, error: err.message }),
      );
      worker.on('error', (err) => this.logger.error({ msg: 'Worker error', queue: queueName, error: err.message }));
      this.workers.push(worker);
    }
    const maintenance = this.queues.get(QueueName.Maintenance);
    for (const entry of MAINTENANCE_SCHEDULE) {
      // Upsert is idempotent across restarts and multiple instances.
      await maintenance?.upsertJobScheduler(entry.name, { every: entry.everyMs }, { name: entry.name, data: {} });
    }
    this.logger.log(`Queue workers started for ${this.workers.length} queues`);
  }

  async onApplicationShutdown(): Promise<void> {
    // Workers finish their current job before closing (graceful shutdown).
    await Promise.all(this.workers.map((w) => w.close()));
    await Promise.all([...this.queues.values()].map((q) => q.close()));
  }
}
