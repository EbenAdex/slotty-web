import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CheckInResult, EventStatus, TicketStatus } from '../../../common/enums';

/**
 * What the ticket means to the holder now (status stays the gate's source of truth):
 * UPCOMING (valid, event not over), CHECKED_IN (scanned at the gate: attended),
 * EXPIRED (never scanned and the event is over: had a ticket, did not attend),
 * EVENT_CANCELLED, REFUNDED, CANCELLED.
 */
export const TICKET_DISPLAY_STATUSES = ['UPCOMING', 'CHECKED_IN', 'EXPIRED', 'EVENT_CANCELLED', 'REFUNDED', 'CANCELLED'] as const;
export type TicketDisplayStatus = (typeof TICKET_DISPLAY_STATUSES)[number];

export class TicketHostDto {
  @ApiProperty() hostId!: string;
  @ApiProperty() displayName!: string;
  @ApiPropertyOptional() organisationName?: string;
}

export class TicketEventInfoDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty() slug!: string;
  @ApiPropertyOptional() bannerUrl?: string;
  @ApiProperty() startAt!: Date;
  @ApiProperty() endAt!: Date;
  @ApiProperty() timezone!: string;
  @ApiProperty() isVirtual!: boolean;
  @ApiPropertyOptional() venueName?: string;
  @ApiPropertyOptional() venueAddress?: string;
  @ApiPropertyOptional() city?: string;
  @ApiPropertyOptional() mapUrl?: string;
}

export class TicketDto {
  @ApiProperty({ example: 'TKT-7K3M9QX2ABCD' }) id!: string;
  @ApiProperty({ example: 'SLT-7K3M9QX2AB' }) orderReference!: string;
  @ApiProperty() ticketTypeName!: string;
  @ApiProperty() holderName!: string;
  @ApiProperty() unitPriceMinor!: number;
  @ApiProperty({ enum: TicketStatus }) status!: TicketStatus;
  @ApiPropertyOptional({ nullable: true }) usedAt?: Date | null;
  @ApiProperty() issuedAt!: Date;
  @ApiProperty({ type: TicketEventInfoDto }) event!: TicketEventInfoDto;
  @ApiProperty({ enum: TICKET_DISPLAY_STATUSES, description: 'UPCOMING, CHECKED_IN (attended), EXPIRED (event over, never scanned), EVENT_CANCELLED, REFUNDED, CANCELLED' })
  displayStatus!: TicketDisplayStatus;
  @ApiProperty({ description: 'Scanned in at the gate' }) attended!: boolean;
  @ApiProperty() eventSlug!: string;
  @ApiProperty() eventTitle!: string;
  @ApiProperty() startAt!: Date;
  @ApiProperty() endAt!: Date;
  @ApiProperty({ enum: EventStatus, description: 'ENDED once the end time has passed' }) eventStatus!: EventStatus;
  @ApiPropertyOptional({ type: TicketHostDto, nullable: true }) host!: TicketHostDto | null;
}

export class TicketDetailDto extends TicketDto {
  @ApiProperty({ description: 'Signed QR payload. Show only to the ticket holder.' }) qrPayload!: string;
  @ApiProperty({ description: 'PNG data URL of the QR code' }) qrImageDataUrl!: string;
}

export class TicketHistoryEntryDto {
  @ApiProperty({ enum: CheckInResult }) result!: CheckInResult;
  @ApiProperty() scannedAt!: Date;
  @ApiProperty() offline!: boolean;
}
