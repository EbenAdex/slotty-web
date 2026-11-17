import { DynamicModule, Global, Module, Provider } from '@nestjs/common';
import { BullMqJobScheduler } from './bullmq-job-scheduler';
import { InlineJobScheduler } from './inline-job-scheduler';
import { JobHandlerRegistry, JobScheduler } from './job-scheduler';
import { RedisConnectionFactory } from './redis-connection.factory';

@Global()
@Module({})
export class JobsModule {
  static forRoot(driver: 'bullmq' | 'inline'): DynamicModule {
    const providers: Provider[] = [JobHandlerRegistry, RedisConnectionFactory];
    if (driver === 'bullmq') {
      providers.push(BullMqJobScheduler, { provide: JobScheduler, useExisting: BullMqJobScheduler });
    } else {
      providers.push(InlineJobScheduler, { provide: JobScheduler, useExisting: InlineJobScheduler });
    }
    return {
      module: JobsModule,
      providers,
      exports: [JobScheduler, JobHandlerRegistry, RedisConnectionFactory, ...(driver === 'inline' ? [InlineJobScheduler] : [])],
    };
  }
}
