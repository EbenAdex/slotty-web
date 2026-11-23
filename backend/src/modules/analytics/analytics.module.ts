import { Body, Controller, Global, HttpCode, HttpStatus, Injectable, Module, Post } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsOptional, Matches } from 'class-validator';
import { Model, mongo } from 'mongoose';
import { ApiEnvelope } from '../../common/decorators/api-envelope.decorator';
import { Public } from '../../common/decorators/auth.decorators';
import { ApiResult } from '../../common/dto/api-response';
import { hmacSha256 } from '../../common/utils/crypto.util';
import { addDays, startOfDayInLagos } from '../../common/utils/misc.util';
import { AppConfig } from '../../config/configuration';
import { PrivacyService } from '../consents/consents.module';
import { DailyVisitorStat, VisitorDayMarker } from './schemas/visitor-stats.schemas';

export class PageViewDto {
  @ApiPropertyOptional({ description: 'Random browser id. Send ONLY after the visitor accepted analytics cookies.' })
  @IsOptional() @Matches(/^[A-Za-z0-9_-]{16,64}$/)
  anonymousId?: string;
}

export class VisitorDayDto {
  @ApiProperty({ example: '2026-11-09' }) date!: string;
  @ApiProperty() pageViews!: number;
  @ApiProperty() uniqueVisitors!: number;
}

export function lagosDateKey(date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(date);
}

/**
 * Anonymous visitor totals (spec 9, optional). Page views are a strictly
 * necessary aggregate count with no identifier. Unique visitors are counted
 * only for browsers that accepted analytics cookies (checked server-side
 * against the consent record), using a daily-rotating keyed hash so the
 * same browser cannot be linked across days. Nothing personal is stored.
 */
@Injectable()
export class AnalyticsService {
  constructor(
    @InjectModel(DailyVisitorStat.name) private readonly statModel: Model<DailyVisitorStat>,
    @InjectModel(VisitorDayMarker.name) private readonly markerModel: Model<VisitorDayMarker>,
    private readonly privacy: PrivacyService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  async recordPageView(anonymousId?: string): Promise<void> {
    const date = lagosDateKey();
    let unique = 0;
    if (anonymousId && (await this.privacy.hasAnalyticsConsent(anonymousId))) {
      const visitorHash = hmacSha256(this.config.get('security', { infer: true }).otpPepper, `visitor|${date}|${anonymousId}`);
      try {
        await this.markerModel.create({ date, visitorHash });
        unique = 1;
      } catch (error) {
        if (!(error instanceof mongo.MongoServerError && error.code === 11000)) throw error;
      }
    }
    await this.statModel.updateOne({ date }, { $inc: { pageViews: 1, uniqueVisitors: unique } }, { upsert: true });
  }

  async series(days: number): Promise<VisitorDayDto[]> {
    const from = addDays(startOfDayInLagos(), -(days - 1));
    const keys = Array.from({ length: days }, (_, i) => lagosDateKey(addDays(from, i)));
    const rows = await this.statModel.find({ date: { $in: keys } }).lean().exec();
    const byDate = new Map(rows.map((r) => [r.date, r]));
    return keys.map((date) => ({ date, pageViews: byDate.get(date)?.pageViews ?? 0, uniqueVisitors: byDate.get(date)?.uniqueVisitors ?? 0 }));
  }
}

@ApiTags('Analytics')
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Public()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Post('pageview')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Count an anonymous page view' })
  @ApiEnvelope(null, { status: HttpStatus.ACCEPTED })
  async pageView(@Body() dto: PageViewDto): Promise<ApiResult<null>> {
    await this.analytics.recordPageView(dto.anonymousId);
    return new ApiResult(null, 'Recorded');
  }
}

@Global()
@Module({ controllers: [AnalyticsController], providers: [AnalyticsService], exports: [AnalyticsService] })
export class AnalyticsModule {}
