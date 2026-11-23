import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CheckInResult, TicketStatus } from '../../../common/enums';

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
