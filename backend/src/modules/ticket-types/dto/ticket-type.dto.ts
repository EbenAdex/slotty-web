import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsDate, IsInt, IsOptional, IsString, Length, Max, MaxLength, Min } from 'class-validator';
import { TicketTypeDocument } from '../schemas/ticket-type.schema';

export class CreateTicketTypeDto {
  @ApiProperty({ example: 'Early Bird' })
  @IsString() @Length(1, 80)
  name!: string;

  @ApiPropertyOptional({ example: 'Limited first-release tickets' })
  @IsOptional() @IsString() @MaxLength(500)
  description?: string;

  @ApiProperty({ example: 500000, description: 'Price in kobo (₦5,000.00). 0 for free.' })
  @IsInt() @Min(0) @Max(100_000_000_00)
  priceMinor!: number;

  @ApiProperty({ example: 100, description: 'Hard capacity limit' })
  @IsInt() @Min(1) @Max(1_000_000)
  capacity!: number;

  @ApiPropertyOptional({ description: 'When sales open (default: immediately on publish)' })
  @IsOptional() @Type(() => Date) @IsDate()
  salesStartAt?: Date;

  @ApiPropertyOptional({ description: 'When sales close (default: event start)' })
  @IsOptional() @Type(() => Date) @IsDate()
  salesEndAt?: Date;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional() @IsInt() @Min(1) @Max(50)
  minPerOrder?: number;

  @ApiPropertyOptional({ default: 10 })
  @IsOptional() @IsInt() @Min(1) @Max(50)
  maxPerOrder?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional() @IsInt() @Min(0)
  sortOrder?: number;
}

export class UpdateTicketTypeDto extends PartialType(CreateTicketTypeDto) {
  @ApiPropertyOptional({ description: 'Inactive ticket types are hidden and cannot be bought' })
  @IsOptional() @IsBoolean()
  isActive?: boolean;
}

export enum TicketTypeSaleState {
  OnSale = 'ON_SALE',
  SoldOut = 'SOLD_OUT',
  NotStarted = 'NOT_STARTED',
  Ended = 'ENDED',
  Inactive = 'INACTIVE',
}

export class PublicTicketTypeDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiPropertyOptional() description?: string;
  @ApiProperty({ example: 500000 }) priceMinor!: number;
  @ApiProperty({ example: 'NGN' }) currency!: string;
  @ApiProperty({ description: 'Tickets still available (capacity - sold - held in checkout)' }) remaining!: number;
  @ApiProperty() minPerOrder!: number;
  @ApiProperty() maxPerOrder!: number;
  @ApiPropertyOptional({ nullable: true }) salesStartAt?: Date | null;
  @ApiPropertyOptional({ nullable: true }) salesEndAt?: Date | null;
  @ApiProperty({ enum: TicketTypeSaleState }) saleState!: TicketTypeSaleState;
}

export class HostTicketTypeDto extends PublicTicketTypeDto {
  @ApiProperty() capacity!: number;
  @ApiProperty() soldCount!: number;
  @ApiProperty() reservedCount!: number;
  @ApiProperty() isActive!: boolean;
  @ApiProperty() sortOrder!: number;
  @ApiProperty({ description: 'After the first sale, capacity can only be raised through a capacity request' }) capacityLocked!: boolean;
}

export function saleStateOf(tt: TicketTypeDocument, eventStartAt: Date, now = new Date()): TicketTypeSaleState {
  if (!tt.isActive) return TicketTypeSaleState.Inactive;
  if (tt.salesStartAt && tt.salesStartAt > now) return TicketTypeSaleState.NotStarted;
  if ((tt.salesEndAt ?? eventStartAt) <= now) return TicketTypeSaleState.Ended;
  if (tt.soldCount + tt.reservedCount >= tt.capacity) return TicketTypeSaleState.SoldOut;
  return TicketTypeSaleState.OnSale;
}

export function toPublicTicketType(tt: TicketTypeDocument, eventStartAt: Date): PublicTicketTypeDto {
  return {
    id: tt.id,
    name: tt.name,
    description: tt.description,
    priceMinor: tt.priceMinor,
    currency: tt.currency,
    remaining: Math.max(0, tt.capacity - tt.soldCount - tt.reservedCount),
    minPerOrder: tt.minPerOrder,
    maxPerOrder: tt.maxPerOrder,
    salesStartAt: tt.salesStartAt,
    salesEndAt: tt.salesEndAt,
    saleState: saleStateOf(tt, eventStartAt),
  };
}

export function toHostTicketType(tt: TicketTypeDocument, eventStartAt: Date): HostTicketTypeDto {
  return {
    ...toPublicTicketType(tt, eventStartAt),
    capacity: tt.capacity,
    soldCount: tt.soldCount,
    reservedCount: tt.reservedCount,
    isActive: tt.isActive,
    sortOrder: tt.sortOrder,
    capacityLocked: !!tt.firstSoldAt || tt.soldCount > 0,
  };
}
