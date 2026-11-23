import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsEnum, IsIn, IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';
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

export class RefundDecisionDto {
  @ApiProperty({ enum: ['APPROVE', 'REJECT'] }) @IsIn(['APPROVE', 'REJECT']) decision!: 'APPROVE' | 'REJECT';
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) note?: string;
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
  @ApiProperty() amountMinor!: number;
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
