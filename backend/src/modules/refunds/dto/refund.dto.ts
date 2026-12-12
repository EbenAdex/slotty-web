import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsBoolean, IsEnum, IsIn, IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';
import { RefundInitiator, RefundStatus } from '../../../common/enums';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

export class RequestRefundDto {
  @ApiPropertyOptional({ type: [String], description: 'Ticket ids to refund; defaults to all unused tickets in the order' })
  @IsOptional() @IsArray() @ArrayMaxSize(50) @Matches(/^TKT-[2-9A-HJ-NP-Z]{12}$/, { each: true })
  ticketIds?: string[];

  @ApiProperty({ example: 'I can no longer attend' })
  @IsString() @Length(3, 1000)
  reason!: string;
}

export class HostRefundConfirmDto {
  @ApiPropertyOptional({ example: 'Buyer emailed me; happy to refund' }) @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class RefundDecisionDto {
  @ApiProperty({ enum: ['APPROVE', 'REJECT'] }) @IsIn(['APPROVE', 'REJECT']) decision!: 'APPROVE' | 'REJECT';
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) note?: string;
  @ApiPropertyOptional({ description: 'Required (true) to APPROVE a buyer-requested refund: the admin confirmed it with the host' })
  @IsOptional() @IsBoolean()
  hostVerified?: boolean;
  @ApiPropertyOptional({ example: 'Called the host on 5 Dec; agreed', description: 'How the host confirmed (recorded on the refund and in the audit log)' })
  @IsOptional() @IsString() @MaxLength(1000)
  hostVerificationNote?: string;
  @ApiPropertyOptional({
    description:
      'Approve even though the host escrow does not cover it (409 HOST_FUNDS_REQUIRED otherwise). Slotty pays the shortfall now and it becomes a host debt, recovered from their next sales.',
  })
  @IsOptional() @IsBoolean()
  coverShortfall?: boolean;
}

export class RefundQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: RefundStatus }) @IsOptional() @IsEnum(RefundStatus) status?: RefundStatus;
}

export class RefundResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() orderReference!: string;
  @ApiProperty() eventId!: string;
  @ApiPropertyOptional() eventTitle?: string;
  @ApiProperty({ type: [String] }) ticketIds!: string[];
  @ApiProperty({ description: 'Returned to the buyer: the host allocation for the refunded tickets (fees are non-refundable)' }) amountMinor!: number;
  @ApiProperty({ description: 'Deducted from the host escrow for this event' }) hostDeductionMinor!: number;
  @ApiProperty() hostVerified!: boolean;
  @ApiPropertyOptional({ type: String, nullable: true }) hostVerificationNote!: string | null;
  @ApiProperty() currency!: string;
  @ApiProperty() reason!: string;
  @ApiProperty({ enum: RefundStatus }) status!: RefundStatus;
  @ApiProperty({ enum: RefundInitiator }) initiator!: RefundInitiator;
  @ApiPropertyOptional({ nullable: true }) decisionNote?: string | null;
  @ApiPropertyOptional({ nullable: true }) failureReason?: string | null;
  @ApiPropertyOptional({ nullable: true }) processedAt?: Date | null;
  @ApiProperty() requiresSecondApproval!: boolean;
  @ApiProperty() createdAt!: Date;
}
