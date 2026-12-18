import { ApiProperty, ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDate,
  IsEnum,
  IsIn,
  IsInt,
  IsMongoId,
  IsOptional,
  IsString,
  IsUrl,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { EventStatus, FeeBearer, RefundPolicyType } from '../../../common/enums';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';
import { PublicHostProfileDto } from '../../hosts/dto/host.dto';
import { CreateTicketTypeDto, HostTicketTypeDto, PublicTicketTypeDto } from '../../ticket-types/dto/ticket-type.dto';
import { QuestionType } from '../schemas/event.schema';

const HTTPS_URL = { protocols: ['https'], require_protocol: true };

export class VenueDto {
  @ApiProperty({ example: 'Eko Convention Centre' }) @IsString() @Length(2, 160) name!: string;
  @ApiProperty({ example: 'Plot 1415 Adetokunbo Ademola St, Victoria Island' }) @IsString() @Length(3, 300) address!: string;
  @ApiProperty({ example: 'Lagos', description: 'Must be one of GET /cities' }) @IsString() @Length(2, 80) city!: string;
  @ApiPropertyOptional({ example: 'Lagos' }) @IsOptional() @IsString() @MaxLength(80) state?: string;
  @ApiPropertyOptional({ example: 'https://maps.google.com/?q=Eko+Convention+Centre' })
  @IsOptional() @IsUrl(HTTPS_URL) @MaxLength(500)
  mapUrl?: string;
}

const REFUND_POLICY_ALIASES: Record<string, RefundPolicyType> = { REFUNDABLE: RefundPolicyType.FullRefund, NON_REFUNDABLE: RefundPolicyType.NoRefunds };

export class RefundPolicyDto {
  @ApiProperty({
    enum: ['REFUNDABLE', 'NON_REFUNDABLE', ...Object.values(RefundPolicyType)],
    description: 'REFUNDABLE (= FULL_REFUND) or NON_REFUNDABLE (= NO_REFUNDS); UNTIL_DATE uses refundDeadline. Fees are never refunded.',
  })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' && REFUND_POLICY_ALIASES[value] ? REFUND_POLICY_ALIASES[value] : value))
  @IsEnum(RefundPolicyType)
  type!: RefundPolicyType;
  @ApiPropertyOptional({ description: 'Required for UNTIL_DATE' })
  @ValidateIf((o: RefundPolicyDto) => o.type === RefundPolicyType.UntilDate)
  @Type(() => Date) @IsDate()
  refundDeadline?: Date;
  @ApiPropertyOptional({ example: 48, minimum: 0, maximum: 720, description: 'REFUNDABLE only: requests close this many hours before the event starts (default 0 = at the start)' })
  @IsOptional() @IsInt() @Min(0) @Max(720)
  refundCutoffHours?: number;
}

export class CustomQuestionDto {
  @ApiProperty({ example: 'tshirt_size' }) @Matches(/^[a-z0-9_]{1,40}$/) key!: string;
  @ApiProperty({ example: 'T-shirt size' }) @IsString() @Length(1, 200) label!: string;
  @ApiProperty({ enum: QuestionType }) @IsEnum(QuestionType) type!: QuestionType;
  @ApiPropertyOptional({ type: [String], example: ['S', 'M', 'L'] })
  @ValidateIf((o: CustomQuestionDto) => o.type === QuestionType.Select)
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(30) @IsString({ each: true }) @MaxLength(100, { each: true })
  options?: string[];
  @ApiPropertyOptional({ default: false }) @IsOptional() @IsBoolean() required?: boolean;
}

export class CreateEventDto {
  @ApiProperty({ example: 'Lagos Jazz Night' }) @IsString() @Length(3, 150) title!: string;
  @ApiProperty() @IsString() @Length(20, 10000) description!: string;
  @ApiProperty({ description: 'Category id or slug from GET /categories', example: 'music' }) @IsString() @Length(2, 60) category!: string;

  @ApiProperty({ default: false }) @IsBoolean() isVirtual!: boolean;

  @ApiPropertyOptional({ type: VenueDto, description: 'Required for in-person events' })
  @ValidateIf((o: CreateEventDto) => !o.isVirtual)
  @ValidateNested() @Type(() => VenueDto)
  venue?: VenueDto;

  @ApiPropertyOptional({ description: 'Required for virtual events; only revealed to ticket holders' })
  @ValidateIf((o: CreateEventDto) => o.isVirtual)
  @IsUrl(HTTPS_URL) @MaxLength(500)
  onlineUrl?: string;

  @ApiProperty({ example: '2026-12-20T18:00:00.000Z' }) @Type(() => Date) @IsDate() startAt!: Date;
  @ApiProperty({ example: '2026-12-20T23:00:00.000Z' }) @Type(() => Date) @IsDate() endAt!: Date;
  @ApiPropertyOptional({ default: 'Africa/Lagos' }) @IsOptional() @IsString() @MaxLength(60) timezone?: string;

  @ApiPropertyOptional({ description: 'HTTPS URL from the uploads flow' }) @IsOptional() @IsUrl(HTTPS_URL) bannerUrl?: string;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(10) @IsUrl(HTTPS_URL, { each: true }) gallery?: string[];

  @ApiPropertyOptional({ type: RefundPolicyDto }) @IsOptional() @ValidateNested() @Type(() => RefundPolicyDto) refundPolicy?: RefundPolicyDto;
  @ApiPropertyOptional({ enum: FeeBearer, description: 'Who pays the Slotty fee (default from platform settings)' })
  @IsOptional() @IsEnum(FeeBearer)
  feeBearer?: FeeBearer;

  @ApiPropertyOptional({ type: [CustomQuestionDto] })
  @IsOptional() @IsArray() @ArrayMaxSize(10) @ValidateNested({ each: true }) @Type(() => CustomQuestionDto)
  customQuestions?: CustomQuestionDto[];

  @ApiProperty({ type: [CreateTicketTypeDto] })
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => CreateTicketTypeDto)
  ticketTypes!: CreateTicketTypeDto[];
}

export class UpdateEventDto extends PartialType(OmitType(CreateEventDto, ['ticketTypes'] as const)) {}

export class CancelEventDto {
  @ApiProperty({ example: 'Venue unavailable due to flooding' }) @IsString() @Length(5, 1000) reason!: string;
}

export class ReviewEventDto {
  @ApiProperty({ enum: ['APPROVE', 'REJECT'] }) @IsIn(['APPROVE', 'REJECT']) decision!: 'APPROVE' | 'REJECT';
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class FeatureEventDto {
  @ApiProperty() @IsBoolean() isFeatured!: boolean;
  @ApiPropertyOptional({ default: 0 }) @IsOptional() @Type(() => Number) featuredRank?: number;
}

export enum PriceFilter {
  Free = 'free',
  Paid = 'paid',
}

export enum EventSort {
  Date = 'date',
  Newest = 'newest',
  Relevance = 'relevance',
}

/** Which part of the catalogue to return. */
export enum EventWhen {
  /** Not yet ended and on sale (default). */
  Upcoming = 'upcoming',
  /** Ended or cancelled. Newest first. */
  Past = 'past',
  /** Upcoming, ended and cancelled. Newest first. */
  All = 'all',
}

/** Public statuses that can be filtered on. COMPLETED is an alias of ENDED. Drafts, reviews and suspended events are never public. */
export const PUBLIC_STATUS_FILTERS = ['PUBLISHED', 'SOLD_OUT', 'ENDED', 'COMPLETED', 'CANCELLED'] as const;
export type PublicStatusFilter = (typeof PUBLIC_STATUS_FILTERS)[number];

export class PublicEventQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Search text' }) @IsOptional() @IsString() @MaxLength(100) q?: string;
  @ApiPropertyOptional({ example: 'lagos' }) @IsOptional() @IsString() @MaxLength(80) city?: string;
  @ApiPropertyOptional({ example: 'music', description: 'Category slug' }) @IsOptional() @IsString() @MaxLength(60) category?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Date) @IsDate() from?: Date;
  @ApiPropertyOptional() @IsOptional() @Type(() => Date) @IsDate() to?: Date;
  @ApiPropertyOptional({ enum: PriceFilter }) @IsOptional() @IsEnum(PriceFilter) price?: PriceFilter;
  @ApiPropertyOptional({ description: 'Only featured events' })
  @IsOptional() @Transform(({ value }: { value: unknown }) => value === true || value === 'true') @IsBoolean()
  featured?: boolean;
  @ApiPropertyOptional({ description: 'Filter by host user id' }) @IsOptional() @IsMongoId() hostId?: string;
  @ApiPropertyOptional({ enum: EventSort, default: EventSort.Date }) @IsOptional() @IsEnum(EventSort) sort?: EventSort;
  @ApiPropertyOptional({
    enum: EventWhen,
    description:
      'upcoming (default): not ended and on sale. past: ended or cancelled, newest first. all: everything public, newest first. If omitted, includePast=true, a status filter, or a `to` date in the past switch to all.',
  })
  @IsOptional() @IsEnum(EventWhen)
  when?: EventWhen;
  @ApiPropertyOptional({ description: 'Shortcut for when=all' })
  @IsOptional() @Transform(({ value }: { value: unknown }) => value === true || value === 'true') @IsBoolean()
  includePast?: boolean;
  @ApiPropertyOptional({ enum: PUBLIC_STATUS_FILTERS, description: 'Only events with this status. ENDED includes events past their end time not yet marked ENDED. COMPLETED = ENDED.' })
  @IsOptional() @IsIn(PUBLIC_STATUS_FILTERS)
  status?: PublicStatusFilter;
}

export class HostEventQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: EventStatus }) @IsOptional() @IsEnum(EventStatus) status?: EventStatus;
}

export class AdminEventQueryDto extends HostEventQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) q?: string;
  @ApiPropertyOptional() @IsOptional() @IsMongoId() hostId?: string;
}

// ---- Responses -------------------------------------------------------------------

export class CategoryRefDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() slug!: string;
}

export class HostRefDto {
  @ApiProperty() hostId!: string;
  @ApiProperty() displayName!: string;
  @ApiProperty() isVerified!: boolean;
}

export class VenueResponseDto {
  @ApiPropertyOptional() name?: string;
  @ApiPropertyOptional() address?: string;
  @ApiPropertyOptional() city?: string;
  @ApiPropertyOptional() state?: string;
  @ApiProperty() country!: string;
  @ApiPropertyOptional() mapUrl?: string;
}

export class RefundPolicyResponseDto {
  @ApiProperty({ enum: RefundPolicyType }) type!: RefundPolicyType;
  @ApiProperty({ description: 'false for NO_REFUNDS (NON_REFUNDABLE)' }) refundable!: boolean;
  @ApiPropertyOptional({ nullable: true }) refundDeadline?: Date | null;
  @ApiPropertyOptional({ type: Number, nullable: true }) refundCutoffHours!: number | null;
  @ApiProperty({ example: 'Refunds available until 15 Dec 2026' }) summary!: string;
}

export class CustomQuestionResponseDto {
  @ApiProperty() key!: string;
  @ApiProperty() label!: string;
  @ApiProperty({ enum: QuestionType }) type!: QuestionType;
  @ApiProperty({ type: [String] }) options!: string[];
  @ApiProperty() required!: boolean;
}

export class SeoDto {
  @ApiProperty() title!: string;
  @ApiProperty() description!: string;
  @ApiPropertyOptional() imageUrl?: string;
  @ApiProperty() url!: string;
}

export class EventSummaryDto {
  @ApiProperty() id!: string;
  @ApiProperty() slug!: string;
  @ApiProperty() title!: string;
  @ApiPropertyOptional() bannerUrl?: string;
  @ApiProperty() startAt!: Date;
  @ApiProperty() endAt!: Date;
  @ApiProperty() timezone!: string;
  @ApiProperty() isVirtual!: boolean;
  @ApiPropertyOptional() city?: string;
  @ApiPropertyOptional() venueName?: string;
  @ApiPropertyOptional({ type: CategoryRefDto }) category?: CategoryRefDto;
  @ApiProperty() minPriceMinor!: number;
  @ApiProperty() maxPriceMinor!: number;
  @ApiProperty() currency!: string;
  @ApiProperty() isFree!: boolean;
  @ApiProperty({ enum: EventStatus }) status!: EventStatus;
  @ApiPropertyOptional({ type: HostRefDto }) host?: HostRefDto;
  @ApiProperty({ description: 'Clean shareable link' }) shareUrl!: string;
}

export class EventDetailDto extends EventSummaryDto {
  @ApiProperty({ description: 'The event has ended (or was cancelled)' }) isPast!: boolean;
  @ApiProperty({ description: 'Tickets can be bought right now. Purchases are also blocked server-side when false.' }) salesOpen!: boolean;
  @ApiProperty() description!: string;
  @ApiProperty({ type: [String] }) gallery!: string[];
  @ApiProperty({ type: VenueResponseDto }) venue!: VenueResponseDto;
  @ApiProperty({ type: RefundPolicyResponseDto }) refundPolicy!: RefundPolicyResponseDto;
  @ApiProperty({ enum: FeeBearer }) feeBearer!: FeeBearer;
  @ApiProperty({ type: [CustomQuestionResponseDto] }) customQuestions!: CustomQuestionResponseDto[];
  @ApiProperty({ type: [PublicTicketTypeDto] }) ticketTypes!: PublicTicketTypeDto[];
  @ApiPropertyOptional({ type: PublicHostProfileDto }) hostProfile?: PublicHostProfileDto;
  @ApiProperty({ type: SeoDto, description: 'For social preview cards (Open Graph / Twitter)' }) seo!: SeoDto;
}

export class EventTotalsDto {
  @ApiProperty() capacity!: number;
  @ApiProperty() sold!: number;
  @ApiProperty() reserved!: number;
  @ApiProperty() remaining!: number;
}

export class HostEventDto extends OmitType(EventDetailDto, ['ticketTypes'] as const) {
  @ApiProperty({ type: [HostTicketTypeDto] }) ticketTypes!: HostTicketTypeDto[];
  @ApiPropertyOptional({ nullable: true }) onlineUrl?: string | null;
  @ApiPropertyOptional({ nullable: true }) reviewNote?: string | null;
  @ApiPropertyOptional({ nullable: true }) cancellationReason?: string | null;
  @ApiPropertyOptional({ nullable: true }) suspensionReason?: string | null;
  @ApiPropertyOptional({ nullable: true }) publishedAt?: Date | null;
  @ApiProperty({ type: EventTotalsDto }) totals!: EventTotalsDto;
  @ApiProperty() createdAt!: Date;
}

export class OnlineAccessDto {
  @ApiProperty() onlineUrl!: string;
}

// ---- Public host directory / profile ------------------------------------------------------

export class PublicHostProfileWithEventsDto extends PublicHostProfileDto {
  @ApiProperty({ description: 'Public events (published, sold out or ended; not cancelled) this host has run or is running' }) eventsHostedCount!: number;
  @ApiProperty({ type: [EventSummaryDto], description: 'Not yet ended and on sale, soonest first (max 20)' }) upcomingEvents!: EventSummaryDto[];
  @ApiProperty({ type: [EventSummaryDto], description: 'Ended or cancelled, most recent first (max 20). Use GET /events?hostId=&when=past for more.' })
  pastEvents!: EventSummaryDto[];
}

export class HostSearchQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Matches display name or organisation name (case-insensitive, partial)' }) @IsOptional() @IsString() @MaxLength(80) q?: string;
}

export class HostSearchItemDto {
  @ApiProperty() hostId!: string;
  @ApiProperty() displayName!: string;
  @ApiPropertyOptional() organisationName?: string;
  @ApiProperty() isVerified!: boolean;
  @ApiPropertyOptional() avatarUrl?: string;
  @ApiProperty() eventsHostedCount!: number;
}
