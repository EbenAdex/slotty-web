import { Controller, Get, Global, Header, HttpStatus, Module, Param, Query, StreamableFile } from '@nestjs/common';
import { ApiOperation, ApiProduces, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional } from 'class-validator';
import { ApiEnvelope, ApiErrors } from '../../common/decorators/api-envelope.decorator';
import { Authenticated, CurrentUser } from '../../common/decorators/auth.decorators';
import { ApiResult } from '../../common/dto/api-response';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { AppException, ErrorCode } from '../../common/exceptions/app.exception';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { TicketDetailDto, TicketDto, TicketHistoryEntryDto } from './dto/ticket.dto';
import { QrTokenService } from './qr-token.service';
import { TicketsService } from './tickets.service';

class MyTicketsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Only tickets for events that have not ended' })
  @IsOptional() @Transform(({ value }: { value: unknown }) => value === true || value === 'true') @IsBoolean()
  upcoming?: boolean;
  @ApiPropertyOptional({ description: 'Only tickets for events that have ended or were cancelled. Without either filter, all tickets are returned (they are never deleted).' })
  @IsOptional() @Transform(({ value }: { value: unknown }) => value === true || value === 'true') @IsBoolean()
  past?: boolean;
}

const TICKET_ID_RE = /^TKT-[2-9A-HJ-NP-Z]{12}$/;
function assertTicketId(id: string): string {
  if (!TICKET_ID_RE.test(id)) throw AppException.badRequest(ErrorCode.ValidationFailed, 'Invalid ticket id');
  return id;
}

@ApiTags('Tickets')
@Authenticated()
@Controller('tickets')
export class TicketsController {
  constructor(private readonly tickets: TicketsService) {}

  @Get()
  @ApiOperation({ summary: 'My tickets' })
  @ApiEnvelope(TicketDto, { paginated: true })
  async list(@CurrentUser() user: AuthUser, @Query() query: MyTicketsQueryDto): Promise<ApiResult<TicketDto[]>> {
    const { items, meta } = await this.tickets.listMine(user.id, query.page, query.limit, query.upcoming ? 'upcoming' : query.past ? 'past' : 'all');
    return ApiResult.paginated(items, meta);
  }

  @Get(':ticketId')
  @ApiOperation({ summary: 'Ticket details with QR code' })
  @ApiEnvelope(TicketDetailDto)
  @ApiErrors(HttpStatus.NOT_FOUND)
  get(@CurrentUser() user: AuthUser, @Param('ticketId') ticketId: string): Promise<TicketDetailDto> {
    return this.tickets.getDetail(user.id, assertTicketId(ticketId));
  }

  @Get(':ticketId/qr.png')
  @ApiOperation({ summary: 'QR code image' })
  @ApiProduces('image/png')
  @Header('Cache-Control', 'private, no-store')
  async qr(@CurrentUser() user: AuthUser, @Param('ticketId') ticketId: string): Promise<StreamableFile> {
    return new StreamableFile(await this.tickets.qrPng(user.id, assertTicketId(ticketId)), { type: 'image/png' });
  }

  @Get(':ticketId/pdf')
  @ApiOperation({ summary: 'Download ticket as PDF' })
  @ApiProduces('application/pdf')
  @Header('Cache-Control', 'private, no-store')
  async pdf(@CurrentUser() user: AuthUser, @Param('ticketId') ticketId: string): Promise<StreamableFile> {
    const id = assertTicketId(ticketId);
    return new StreamableFile(await this.tickets.pdf(user.id, id), { type: 'application/pdf', disposition: `attachment; filename="slotty-${id}.pdf"` });
  }

  @Get(':ticketId/calendar.ics')
  @ApiOperation({ summary: 'Add to calendar (iCalendar)' })
  @ApiProduces('text/calendar')
  async calendar(@CurrentUser() user: AuthUser, @Param('ticketId') ticketId: string): Promise<StreamableFile> {
    const id = assertTicketId(ticketId);
    return new StreamableFile(Buffer.from(await this.tickets.calendar(user.id, id)), {
      type: 'text/calendar; charset=utf-8',
      disposition: `attachment; filename="slotty-${id}.ics"`,
    });
  }

  @Get(':ticketId/history')
  @ApiOperation({ summary: 'Scan history of my ticket' })
  @ApiEnvelope(TicketHistoryEntryDto, { isArray: true })
  history(@CurrentUser() user: AuthUser, @Param('ticketId') ticketId: string): Promise<TicketHistoryEntryDto[]> {
    return this.tickets.history(user.id, assertTicketId(ticketId));
  }
}

@Global()
@Module({ controllers: [TicketsController], providers: [TicketsService, QrTokenService], exports: [TicketsService, QrTokenService] })
export class TicketsModule {}
