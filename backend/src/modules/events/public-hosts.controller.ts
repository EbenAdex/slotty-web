import { Controller, Get, HttpStatus, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ApiEnvelope, ApiErrors } from '../../common/decorators/api-envelope.decorator';
import { Public } from '../../common/decorators/auth.decorators';
import { ApiResult } from '../../common/dto/api-response';
import { buildPaginationMeta } from '../../common/dto/pagination.dto';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { toPublicHostProfile } from '../hosts/dto/host.dto';
import { HostsService } from '../hosts/hosts.service';
import { HostSearchItemDto, HostSearchQueryDto, PublicHostProfileWithEventsDto } from './dto/event.dto';
import { EventsService } from './events.service';

/** Public host directory and profile pages (lives here because it lists events). */
@ApiTags('Hosts')
@Controller('hosts')
export class PublicHostsController {
  constructor(
    private readonly hosts: HostsService,
    private readonly events: EventsService,
  ) {}

  @Public()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Get()
  @ApiOperation({ summary: 'Search hosts', description: 'Public. Matches display or organisation name. Verified hosts first. Suspended hosts are not listed.' })
  @ApiEnvelope(HostSearchItemDto, { paginated: true })
  async search(@Query() query: HostSearchQueryDto): Promise<ApiResult<HostSearchItemDto[]>> {
    const { items, total } = await this.hosts.searchPublic(query.q, query.skip, query.limit);
    const counts = await this.events.countHostedEvents(items.map((p) => p.userId));
    return ApiResult.paginated(
      items.map((p) => ({
        hostId: String(p.userId),
        displayName: p.displayName,
        organisationName: p.organisationName,
        isVerified: this.hosts.isVerified(p),
        avatarUrl: p.avatarUrl,
        eventsHostedCount: counts.get(String(p.userId)) ?? 0,
      })),
      buildPaginationMeta(query.page, query.limit, total),
    );
  }

  @Public()
  @Get(':hostId/profile')
  @ApiOperation({ summary: 'Public host profile with upcoming and past events' })
  @ApiEnvelope(PublicHostProfileWithEventsDto)
  @ApiErrors(HttpStatus.NOT_FOUND)
  async profile(@Param('hostId', ParseObjectIdPipe) hostId: string): Promise<PublicHostProfileWithEventsDto> {
    const profile = await this.hosts.getPublicProfile(hostId);
    const { upcoming, past, eventsHostedCount } = await this.events.publicEventsForHost(profile.userId);
    return { ...toPublicHostProfile(profile), eventsHostedCount, upcomingEvents: upcoming, pastEvents: past };
  }
}
