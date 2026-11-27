import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsEmail, IsEnum, IsInt, IsMongoId, IsOptional, IsString, Length, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { FeeBearer, OrderStatus, SettlementMode } from '../../../common/enums';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';
import { RefundPolicyResponseDto } from '../../events/dto/event.dto';

export class CheckoutItemDto {
  @ApiProperty() @IsMongoId() ticketTypeId!: string;
  @ApiProperty({ example: 2 }) @IsInt() @Min(1) @Max(50) quantity!: number;
}

export class BuyerDto {
  @ApiProperty({ example: 'Ada Obi' }) @IsString() @Length(2, 120) name!: string;
  @ApiProperty({ example: 'ada@example.com' }) @IsEmail() @MaxLength(254) email!: string;
  @ApiPropertyOptional({ example: '08031234567' }) @IsOptional() @IsString() @MaxLength(20) phone?: string;
}

export class AnswerDto {
  @ApiProperty({ example: 'tshirt_size' }) @IsString() @MaxLength(40) key!: string;
  @ApiProperty({ example: 'M' }) @IsString() @MaxLength(500) value!: string;
}

/**
 * Checkout request. Note there are deliberately NO price, fee or total
 * fields: amounts are always computed on the server from stored prices.
 */
export class CheckoutDto {
  @ApiProperty() @IsMongoId() eventId!: string;

  @ApiProperty({ type: [CheckoutItemDto] })
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(10) @ValidateNested({ each: true }) @Type(() => CheckoutItemDto)
  items!: CheckoutItemDto[];

  @ApiProperty({ type: BuyerDto }) @ValidateNested() @Type(() => BuyerDto) buyer!: BuyerDto;

  @ApiPropertyOptional({ type: [AnswerDto] })
  @IsOptional() @IsArray() @ArrayMaxSize(10) @ValidateNested({ each: true }) @Type(() => AnswerDto)
  answers?: AnswerDto[];
}

export class OrderItemResponseDto {
  @ApiProperty() ticketTypeId!: string;
  @ApiProperty() name!: string;
  @ApiProperty() unitPriceMinor!: number;
  @ApiProperty() quantity!: number;
  @ApiProperty() lineTotalMinor!: number;
}

export class OrderResponseDto {
  @ApiProperty({ example: 'SLT-7K3M9QX2AB' }) reference!: string;
  @ApiProperty({ enum: OrderStatus }) status!: OrderStatus;
  @ApiProperty() eventId!: string;
  @ApiPropertyOptional() eventTitle?: string;
  @ApiProperty({ type: [OrderItemResponseDto] }) items!: OrderItemResponseDto[];
  @ApiProperty() buyerName!: string;
  @ApiProperty() buyerEmail!: string;
  @ApiProperty() subtotalMinor!: number;
  @ApiProperty({ description: 'Slotty service fee' }) feeMinor!: number;
  @ApiProperty({ description: 'Amount the buyer pays' }) totalMinor!: number;
  @ApiProperty({ enum: FeeBearer }) feeBearer!: FeeBearer;
  @ApiProperty() currency!: string;
  @ApiProperty() ticketCount!: number;
  @ApiProperty() refundedMinor!: number;
  @ApiPropertyOptional({ nullable: true, description: 'Reservation expiry for unpaid orders' }) expiresAt?: Date | null;
  @ApiPropertyOptional({ nullable: true }) paidAt?: Date | null;
  @ApiPropertyOptional({ nullable: true }) failureReason?: string | null;
  @ApiPropertyOptional({
    enum: SettlementMode,
    nullable: true,
    description: 'DIRECT_SPLIT_SETTLED: face value settled straight to the host subaccount at Paystack. PLATFORM_BALANCE: settled to Slotty (legacy). Null for free or unpaid orders.',
  })
  settlementMode!: SettlementMode | null;
  @ApiProperty({ type: RefundPolicyResponseDto }) refundPolicy!: RefundPolicyResponseDto;
  @ApiProperty() createdAt!: Date;
}

export class PaymentInstructionsDto {
  @ApiProperty({ example: 'paystack' }) provider!: string;
  @ApiProperty({ description: 'Redirect the buyer here, or use accessCode with Paystack Inline' }) authorizationUrl!: string;
  @ApiProperty() accessCode!: string;
  @ApiProperty() reference!: string;
  @ApiPropertyOptional() publicKey?: string;
}

export class CheckoutResponseDto {
  @ApiProperty({ type: OrderResponseDto }) order!: OrderResponseDto;
  @ApiPropertyOptional({ type: PaymentInstructionsDto, nullable: true, description: 'Null for free orders (tickets issued immediately)' })
  payment!: PaymentInstructionsDto | null;
}

export class OrderStatusDto {
  @ApiProperty() reference!: string;
  @ApiProperty({ enum: OrderStatus }) status!: OrderStatus;
  @ApiProperty() ticketCount!: number;
  @ApiPropertyOptional({ nullable: true }) expiresAt?: Date | null;
  @ApiPropertyOptional() eventTitle?: string;
}

export class MyOrdersQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: OrderStatus }) @IsOptional() @IsEnum(OrderStatus) status?: OrderStatus;
}
