import { Body, Controller, Get, Global, Headers, HttpCode, HttpStatus, Injectable, Module, Param, Post } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiHeader, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsDate, IsString, MaxLength, ValidateNested } from 'class-validator';
import { Model, Types } from 'mongoose';
import { ApiEnvelope, ApiErrors } from '../../common/decorators/api-envelope.decorator';
import { CurrentUser, Roles } from '../../common/decorators/auth.decorators';
import { CheckInResult, Role, TicketStatus } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { Event, EventDocument } from '../events/schemas/event.schema';
import { GateAccessService } from '../gate-staff/gate-staff.module';
import { QrTokenService } from '../tickets/qr-token.service';
import { CheckInLog, Ticket, TicketDocument } from '../tickets/schemas/ticket.schema';
import { User } from '../users/schemas/user.schema';

export class ScanDto {
  @ApiProperty({ description: 'Raw QR payload (SLT1.<ticketId>.<signature>)' }) @IsString() @MaxLength(200) qrPayload!: string;
}

export class OfflineScanDto extends ScanDto {
  @ApiProperty({ description: 'When the device scanned it' }) @Type(() => Date) @IsDate() scannedAt!: Date;
}

export class SyncScansDto {
  @ApiProperty({ type: [OfflineScanDto] })
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500) @ValidateNested({ each: true }) @Type(() => OfflineScanDto)
  scans!: OfflineScanDto[];
}

export class ScanTicketInfoDto {
  @ApiProperty() id!: string;
  @ApiProperty() holderName!: string;
  @ApiProperty() ticketTypeName!: string;
}

export class CheckInStatsDto {
  @ApiProperty() checkedIn!: number;
  @ApiProperty() total!: number;
}

export class ScanResultDto {
  @ApiProperty({ enum: CheckInResult }) result!: CheckInResult;
  @ApiProperty({ example: 'Entry granted' }) message!: string;
  @ApiPropertyOptional({ type: ScanTicketInfoDto }) ticket?: ScanTicketInfoDto;
  @ApiPropertyOptional({ nullable: true, description: 'For ALREADY_USED: when it was first scanned' }) usedAt?: Date | null;
  @ApiPropertyOptional({ nullable: true, description: 'For ALREADY_USED: who scanned it first' }) usedBy?: string | null;
  @ApiPropertyOptional({ description: 'For WRONG_EVENT: which event the ticket is for' }) ticketEventTitle?: string;
  @ApiProperty({ type: CheckInStatsDto }) stats!: CheckInStatsDto;
}

export class SyncResultItemDto {
  @ApiProperty() index!: number;
  @ApiProperty({ enum: CheckInResult }) result!: CheckInResult;
  @ApiPropertyOptional() ticketId?: string;
  @ApiProperty({ description: 'True when another device admitted this ticket first (possible double entry while offline)' }) conflict!: boolean;
}

export class ManifestEntryDto {
  @ApiProperty({ description: 'SHA-256 of the QR payload. Recognises a QR without being able to create one.' }) h!: string;
  @ApiProperty({ description: 'Ticket type name' }) t!: string;
  @ApiProperty({ description: 'Holder initials only (data minimisation)' }) n!: string;
  @ApiProperty({ enum: TicketStatus }) s!: TicketStatus;
}

export class ManifestDto {
  @ApiProperty() eventId!: string;
  @ApiProperty() generatedAt!: Date;
  @ApiProperty({ type: [ManifestEntryDto] }) tickets!: ManifestEntryDto[];
}

/**
 * Gate check-in (spec 5.4).
 *
 * Online scans are authoritative: VALID -> USED is a single conditional
 * update, so when two gates scan the same QR at the same moment exactly one
 * gets "Valid" and the other "Already used".
 *
 * Offline mode (documented limitation): devices can download a manifest of
 * hashed QR payloads and keep scanning without signal, then sync. While
 * offline, a device cannot know about scans made by OTHER devices, so the
 * same ticket could be admitted at two offline gates. Sync detects and
 * reports these conflicts (first scan by time wins in the record) but cannot
 * undo an entry. Mitigations: use one gate per ticket type when offline,
 * sync often, and keep online mode as the default.
 */
@Injectable()
export class CheckInService {
  constructor(
    @InjectModel(Ticket.name) private readonly ticketModel: Model<Ticket>,
    @InjectModel(CheckInLog.name) private readonly logModel: Model<CheckInLog>,
    @InjectModel(Event.name) private readonly eventModel: Model<Event>,
    @InjectModel(User.name) private readonly userModel: Model<User>,
    private readonly access: GateAccessService,
    private readonly qr: QrTokenService,
  ) {}

  async scan(user: AuthUser, eventId: string, payload: string, deviceId?: string): Promise<ScanResultDto> {
    const event = await this.access.assertCanScan(user, eventId);
    const outcome = await this.scanOne(user, event, payload, new Date(), deviceId, false);
    return { ...outcome.result, stats: await this.stats(event._id) };
  }

  /** Applies offline scans in the order they happened. */
  async sync(user: AuthUser, eventId: string, scans: OfflineScanDto[], deviceId?: string): Promise<SyncResultItemDto[]> {
    const event = await this.access.assertCanScan(user, eventId);
    const now = Date.now();
    const ordered = scans.map((s, index) => ({ ...s, index })).sort((a, b) => a.scannedAt.getTime() - b.scannedAt.getTime());
    const results: SyncResultItemDto[] = [];
    for (const scan of ordered) {
      // Clamp device clocks: never in the future, never before the event day.
      const at = new Date(Math.min(now, Math.max(scan.scannedAt.getTime(), event.startAt.getTime() - 86_400_000)));
      const { result, previousUseAt } = await this.scanOne(user, event, scan.qrPayload, at, deviceId, true);
      results.push({
        index: scan.index,
        result: result.result,
        ticketId: result.ticket?.id,
        conflict: result.result === CheckInResult.AlreadyUsed && !!previousUseAt && Math.abs(previousUseAt.getTime() - at.getTime()) < 6 * 3600_000,
      });
    }
    return results.sort((a, b) => a.index - b.index);
  }

  async manifest(user: AuthUser, eventId: string): Promise<ManifestDto> {
    const event = await this.access.assertCanScan(user, eventId);
    const tickets = await this.ticketModel
      .find({ eventId: event._id, status: { $in: [TicketStatus.Valid, TicketStatus.Used] } }, { publicId: 1, qrNonce: 1, ticketTypeName: 1, holderName: 1, status: 1 })
      .select('+qrNonce')
      .lean()
      .exec();
    return {
      eventId: event.id,
      generatedAt: new Date(),
      tickets: tickets.map((t) => ({
        h: this.qr.manifestHash(this.qr.build(t.publicId, t.qrNonce)),
        t: t.ticketTypeName,
        n: t.holderName
          .split(/\s+/)
          .filter(Boolean)
          .map((p) => p[0]?.toUpperCase())
          .join('')
          .slice(0, 3),
        s: t.status,
      })),
    };
  }

  async statsFor(user: AuthUser, eventId: string): Promise<CheckInStatsDto> {
    const event = await this.access.assertCanScan(user, eventId);
    return this.stats(event._id);
  }

  async stats(eventId: Types.ObjectId): Promise<CheckInStatsDto> {
    const [checkedIn, total] = await Promise.all([
      this.ticketModel.countDocuments({ eventId, status: TicketStatus.Used }),
      this.ticketModel.countDocuments({ eventId, status: { $in: [TicketStatus.Valid, TicketStatus.Used] } }),
    ]);
    return { checkedIn, total };
  }

  private async scanOne(
    user: AuthUser,
    event: EventDocument,
    payload: string,
    at: Date,
    deviceId: string | undefined,
    offline: boolean,
  ): Promise<{ result: Omit<ScanResultDto, 'stats'>; previousUseAt?: Date }> {
    const log = (result: CheckInResult, ticketId?: Types.ObjectId) =>
      this.logModel.create({ ticketId: ticketId ?? null, gateEventId: event._id, scannedBy: new Types.ObjectId(user.id), result, scannedAt: at, deviceId: deviceId ?? null, offline });

    const parsed = this.qr.parse(payload);
    const ticket = parsed ? await this.ticketModel.findOne({ publicId: parsed.publicId }).select('+qrNonce').exec() : null;
    if (!parsed || !ticket || !this.qr.verify(ticket.publicId, ticket.qrNonce, parsed.signature)) {
      await log(CheckInResult.Invalid);
      return { result: { result: CheckInResult.Invalid, message: 'Invalid ticket. Do not admit.' } };
    }
    const info = this.ticketInfo(ticket);
    if (!ticket.eventId.equals(event._id)) {
      await log(CheckInResult.WrongEvent, ticket._id);
      const other = await this.eventModel.findById(ticket.eventId, { title: 1 }).lean().exec();
      return { result: { result: CheckInResult.WrongEvent, message: 'This ticket is for a different event.', ticket: info, ticketEventTitle: other?.title } };
    }

    // The single atomic step that makes a ticket single-use.
    const admitted = await this.ticketModel
      .findOneAndUpdate(
        { _id: ticket._id, status: TicketStatus.Valid },
        { $set: { status: TicketStatus.Used, usedAt: at, scannedBy: new Types.ObjectId(user.id), scannedDeviceId: deviceId ?? null } },
        { new: true },
      )
      .exec();
    if (admitted) {
      await log(CheckInResult.Valid, ticket._id);
      return { result: { result: CheckInResult.Valid, message: 'Entry granted', ticket: info } };
    }

    const current = await this.ticketModel.findById(ticket._id).exec();
    if (current?.status === TicketStatus.Used) {
      await log(CheckInResult.AlreadyUsed, ticket._id);
      const scanner = current.scannedBy ? await this.userModel.findById(current.scannedBy, { fullName: 1 }).lean().exec() : null;
      return {
        result: {
          result: CheckInResult.AlreadyUsed,
          message: 'Already used. Do not admit.',
          ticket: info,
          usedAt: current.usedAt ?? null,
          usedBy: scanner?.fullName ?? 'Gate staff',
        },
        previousUseAt: current.usedAt ?? undefined,
      };
    }
    await log(CheckInResult.NotAdmissible, ticket._id);
    return { result: { result: CheckInResult.NotAdmissible, message: `Ticket is ${current?.status ?? 'not valid'}. Do not admit.`, ticket: info } };
  }

  private ticketInfo(ticket: TicketDocument): ScanTicketInfoDto {
    return { id: ticket.publicId, holderName: ticket.holderName, ticketTypeName: ticket.ticketTypeName };
  }
}

@ApiTags('Check-in')
@Roles(Role.Host, Role.GateStaff)
@Controller('check-in/events/:eventId')
export class CheckInController {
  constructor(private readonly checkIn: CheckInService) {}

  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @Post('scan')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Scan a ticket QR (marks it used immediately if valid)' })
  @ApiHeader({ name: 'X-Device-Id', required: false })
  @ApiEnvelope(ScanResultDto)
  @ApiErrors(HttpStatus.FORBIDDEN, HttpStatus.NOT_FOUND)
  scan(
    @CurrentUser() user: AuthUser,
    @Param('eventId', ParseObjectIdPipe) eventId: string,
    @Body() dto: ScanDto,
    @Headers('x-device-id') deviceId?: string,
  ): Promise<ScanResultDto> {
    return this.checkIn.scan(user, eventId, dto.qrPayload, deviceId?.slice(0, 64));
  }

  @Get('manifest')
  @ApiOperation({ summary: 'Offline manifest (hashed QR payloads) for poor connectivity', description: 'See README: offline scanning cannot prevent double entry across separate offline devices.' })
  @ApiEnvelope(ManifestDto)
  manifest(@CurrentUser() user: AuthUser, @Param('eventId', ParseObjectIdPipe) eventId: string): Promise<ManifestDto> {
    return this.checkIn.manifest(user, eventId);
  }

  @Post('sync')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Upload scans made offline', description: 'Applied in scan-time order; reports conflicts where another device admitted the ticket first.' })
  @ApiHeader({ name: 'X-Device-Id', required: false })
  @ApiEnvelope(SyncResultItemDto, { isArray: true })
  sync(
    @CurrentUser() user: AuthUser,
    @Param('eventId', ParseObjectIdPipe) eventId: string,
    @Body() dto: SyncScansDto,
    @Headers('x-device-id') deviceId?: string,
  ): Promise<SyncResultItemDto[]> {
    return this.checkIn.sync(user, eventId, dto.scans, deviceId?.slice(0, 64));
  }

  @Get('stats')
  @ApiOperation({ summary: 'Check-in progress (scanned vs total)' })
  @ApiEnvelope(CheckInStatsDto)
  stats(@CurrentUser() user: AuthUser, @Param('eventId', ParseObjectIdPipe) eventId: string): Promise<CheckInStatsDto> {
    return this.checkIn.statsFor(user, eventId);
  }
}

@Global()
@Module({ controllers: [CheckInController], providers: [CheckInService], exports: [CheckInService] })
export class CheckInModule {}

