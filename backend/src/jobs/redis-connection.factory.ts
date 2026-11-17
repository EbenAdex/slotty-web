import { Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import IORedis, { Redis } from 'ioredis';
import { AppConfig } from '../config/configuration';

/** Creates and tracks Redis connections so they are all closed on shutdown. */
@Injectable()
export class RedisConnectionFactory implements OnApplicationShutdown {
  private readonly logger = new Logger('Redis');
  private readonly connections: Redis[] = [];

  constructor(private readonly config: ConfigService<AppConfig, true>) {}

  create(name: string): Redis {
    const redis = this.config.get('redis', { infer: true });
    const connection = new IORedis({
      host: redis.host,
      port: redis.port,
      password: redis.password,
      tls: redis.tls ? {} : undefined,
      connectionName: `slotty:${name}`,
      // Required by BullMQ for blocking commands.
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
    });
    connection.on('error', (err: Error) => this.logger.error(`Redis (${name}) error: ${err.message}`));
    this.connections.push(connection);
    return connection;
  }

  async onApplicationShutdown(): Promise<void> {
    await Promise.allSettled(this.connections.map((c) => c.quit()));
  }
}
