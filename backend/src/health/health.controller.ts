import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectConnection } from '@nestjs/mongoose';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { Connection } from 'mongoose';
import { Public } from '../common/decorators/auth.decorators';
import { RawResponse } from '../common/decorators/raw-response.decorator';
import { AppConfig } from '../config/configuration';
import { RedisConnectionFactory } from '../jobs/redis-connection.factory';
import type { Redis } from 'ioredis';

/**
 * Liveness: the process is up. Readiness: dependencies answer, so a load
 * balancer only routes traffic to instances that can serve it.
 * Both are excluded from the /api/v1 prefix and the response envelope.
 */
@ApiTags('Health')
@Public()
@RawResponse()
@Controller('health')
export class HealthController {
  private redis: Redis | null = null;

  constructor(
    @InjectConnection() private readonly connection: Connection,
    private readonly redisFactory: RedisConnectionFactory,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  @Get('live')
  @ApiOperation({ summary: 'Liveness probe' })
  live(): { status: 'ok' } {
    return { status: 'ok' };
  }

  @Get('ready')
  @ApiOperation({ summary: 'Readiness probe (MongoDB and Redis)' })
  async ready(@Res() res: Response): Promise<void> {
    const checks: Record<string, 'up' | 'down' | 'skipped'> = { mongodb: 'down', redis: 'skipped' };
    try {
      await this.connection.db?.admin().ping();
      checks.mongodb = 'up';
    } catch {
      checks.mongodb = 'down';
    }
    if (this.config.get('queueDriver', { infer: true }) === 'bullmq') {
      try {
        this.redis ??= this.redisFactory.create('health');
        checks.redis = (await this.redis.ping()) === 'PONG' ? 'up' : 'down';
      } catch {
        checks.redis = 'down';
      }
    }
    const healthy = !Object.values(checks).includes('down');
    res.status(healthy ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE).json({ status: healthy ? 'ok' : 'unavailable', checks });
  }
}
