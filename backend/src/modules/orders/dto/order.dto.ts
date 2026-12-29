import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsEmail, IsEnum, IsInt, IsMongoId, IsOptional, IsString, Length, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { FeeBearer, OrderStatus } from '../../../common/enums';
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

  @ApiPropertyOptional({
    example: 'ADE-2027',
    description: "Optional director code: the Slotty fee is recomputed at the code's discounted rate (e.g. 5% to 3%). Invalid codes are rejected with 422 DIRECTOR_CODE_INVALID.",
  })
  @IsOptional() @IsString() @Length(3, 32)
  directorCode?: string;
}

export class DirectorDiscountDto {
  @ApiProperty() code!: string;
  @ApiProperty({ description: 'Slotty fee without the code' }) originalFeeMinor!: number;
  @ApiProperty({ description: 'Slotty fee charged (same as feeMinor)' }) discountedFeeMinor!: number;
  @ApiProperty() savingsMinor!: number;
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
  @ApiProperty({ description: 'Slotty fee (5% commission by default; paid by the host when feeBearer is HOST, so not added to the buyer total)' }) feeMinor!: number;
  @ApiProperty({ description: 'Amount the buyer pays' }) totalMinor!: number;
  @ApiProperty({ description: 'Ticket face value (same as subtotalMinor)' }) ticketSubtotalMinor!: number;
  @ApiProperty({ description: 'Slotty fee, non-refundable (same as feeMinor)' }) slottyFeeMinor!: number;
  @ApiProperty({ description: 'Payment processing (Paystack) fee added to the buyer total, non-refundable. 0 when the host absorbs it.' }) processingFeeMinor!: number;
  @ApiProperty({ description: 'What the buyer was charged (same as totalMinor)' }) grossChargedMinor!: number;
  @ApiProperty({ enum: FeeBearer }) feeBearer!: FeeBearer;
  @ApiPropertyOptional({ type: DirectorDiscountDto, nullable: true, description: 'Director code applied to this order' }) directorDiscount!: DirectorDiscountDto | null;
  @ApiProperty() currency!: string;
  @ApiProperty() ticketCount!: number;
  @ApiProperty() refundedMinor!: number;
  @ApiPropertyOptional({ nullable: true, description: 'Reservation expiry for unpaid orders' }) expiresAt?: Date | null;
  @ApiPropertyOptional({ nullable: true }) paidAt?: Date | null;
  @ApiPropertyOptional({ nullable: true }) failureReason?: string | null;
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
