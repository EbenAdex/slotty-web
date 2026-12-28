import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDate,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { Permission } from '../../../common/constants/permissions';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';
import { ApprovalStatus, ApprovalType, FeeBearer, HostVerificationStatus, Role, UserSource, UserStatus } from '../../../common/enums';
import { UserCounterStats } from '../../users/users.service';
import { VisitorDayDto } from '../../analytics/analytics.module';

// ---- Dashboard ------------------------------------------------------------------

export class UserCounterDto implements UserCounterStats {
  @ApiProperty({ description: 'Live count of non-deleted user records' }) totalUsers!: number;
  @ApiProperty() newToday!: number;
  @ApiProperty() newThisWeek!: number;
  @ApiProperty() newThisMonth!: number;
  @ApiProperty() attendeesOnly!: number;
  @ApiProperty() hostsOnly!: number;
  @ApiProperty() attendeesAndHosts!: number;
  @ApiProperty({ type: Object, example: { REGISTRATION: 120, TICKET_PURCHASE: 340, HOST_SIGNUP: 0 } }) bySource!: Record<string, number>;
}

export class GrowthPointDto {
  @ApiProperty({ example: '2026-11-09' }) date!: string;
  @ApiProperty() newUsers!: number;
}

export class PendingItemsDto {
  @ApiProperty() capacityRequests!: number;
  @ApiProperty() hostVerifications!: number;
  @ApiProperty() reportedEvents!: number;
  @ApiProperty() refundRequests!: number;
  @ApiProperty() approvals!: number;
  @ApiProperty() dataRequests!: number;
  @ApiProperty({ description: 'Disputes awaiting evidence from Slotty' }) disputesAwaitingEvidence!: number;
  @ApiProperty({ description: 'Open data breaches the NDPC has not been notified of' }) breachesAwaitingNdpc!: number;
  @ApiProperty() newComplaints!: number;
  @ApiProperty() newContactMessages!: number;
}

export class DailySeriesPointDto {
  @ApiProperty({ example: '2026-11-09', description: 'Calendar day in Africa/Lagos' }) date!: string;
  @ApiProperty({ description: 'Total paid by buyers for orders paid that day (kobo)' }) grossSalesMinor!: number;
  @ApiProperty({ description: 'Slotty service fees on those orders (kobo)' }) feeRevenueMinor!: number;
  @ApiProperty() ordersPaid!: number;
  @ApiProperty() newSignups!: number;
}

export class AdminDashboardDto {
  @ApiProperty({ type: UserCounterDto }) users!: UserCounterDto;
  @ApiProperty({ type: [GrowthPointDto] }) growth!: GrowthPointDto[];
  @ApiProperty({ type: [VisitorDayDto] }) visitors!: VisitorDayDto[];
  @ApiProperty({ nullable: true, type: Number, description: 'New users / unique (consenting) visitors in the period' }) visitorConversionRate!: number | null;
  @ApiProperty() totalEvents!: number;
  @ApiProperty() liveEvents!: number;
  @ApiProperty() ticketsSold!: number;
  @ApiProperty() grossSalesMinor!: number;
  @ApiProperty() slottyFeeRevenueMinor!: number;
  @ApiProperty({ description: 'Refunded amounts recorded on orders (includes refunds still in progress)' }) refundedMinor!: number;
  @ApiProperty({ description: 'Money Paystack has actually returned to buyers (refunds PROCESSED), kobo' }) issuedRefundsMinor!: number;
  @ApiProperty({ description: 'Events currently sold out and not yet ended' }) soldOutEvents!: number;
  @ApiProperty({
    description:
      'Sum of daily unique (consenting, anonymous) visitors over the period. Visitors are deliberately not tracked across days, so this counts visitor-days, not people.',
  })
  anonymousVisitorsTotal!: number;
  @ApiProperty({ type: [DailySeriesPointDto], description: 'One point per Lagos day for the requested period (default 30 days)' })
  dailySeries!: DailySeriesPointDto[];
  @ApiProperty({ description: 'When the sales, ticket and event figures were computed (cached up to 60 s). User counts and pending queues are always live.' }) generatedAt!: Date;
  @ApiProperty({ type: PendingItemsDto }) pending!: PendingItemsDto;
}

export class DashboardQueryDto {
  @ApiPropertyOptional({ default: 30, minimum: 7, maximum: 365 }) @IsOptional() @Type(() => Number) @IsInt() @Min(7) @Max(365) days = 30;
}

// ---- Users ----------------------------------------------------------------------

/** Simplified join source for the console; `joinedVia` keeps the detailed source. */
export enum JoinSource {
  DirectSignup = 'DIRECT_SIGNUP',
  TicketPurchase = 'TICKET_PURCHASE',
  HostSignup = 'HOST_SIGNUP',
  StaffInvite = 'STAFF_INVITE',
}

export const JOIN_SOURCE_GROUPS: Record<JoinSource, UserSource[]> = {
  [JoinSource.DirectSignup]: [UserSource.Registration, UserSource.OtpLogin, UserSource.Google],
  [JoinSource.TicketPurchase]: [UserSource.TicketPurchase],
  [JoinSource.HostSignup]: [UserSource.HostSignup],
  [JoinSource.StaffInvite]: [UserSource.GateStaffInvite],
};

export function joinSourceOf(source: UserSource): JoinSource {
  return (Object.entries(JOIN_SOURCE_GROUPS) as [JoinSource, UserSource[]][]).find(([, list]) => list.includes(source))?.[0] ?? JoinSource.DirectSignup;
}

export class AdminUserQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) q?: string;
  @ApiPropertyOptional({ enum: UserStatus }) @IsOptional() @IsEnum(UserStatus) status?: UserStatus;
  @ApiPropertyOptional({ enum: Role }) @IsOptional() @IsEnum(Role) role?: Role;
  @ApiPropertyOptional({ enum: UserSource }) @IsOptional() @IsEnum(UserSource) source?: UserSource;
  @ApiPropertyOptional({ enum: JoinSource, description: 'DIRECT_SIGNUP = email registration, code sign-in or Google' })
  @IsOptional() @IsEnum(JoinSource)
  joinSource?: JoinSource;
}

export class AdminUserListItemDto {
  @ApiProperty() id!: string;
  @ApiPropertyOptional() fullName?: string;
  @ApiPropertyOptional({ nullable: true }) email!: string | null;
  @ApiPropertyOptional({ nullable: true }) phone!: string | null;
  @ApiProperty({ enum: UserStatus }) status!: UserStatus;
  @ApiProperty({ enum: Role, isArray: true }) roles!: Role[];
  @ApiProperty({ enum: UserSource, description: 'How they joined (detailed)' }) joinedVia!: UserSource;
  @ApiProperty({ enum: JoinSource, description: 'How they joined (grouped)' }) joinSource!: JoinSource;
  @ApiProperty() createdAt!: Date;
  @ApiProperty() ticketsBought!: number;
  @ApiProperty() eventsHosted!: number;
  @ApiProperty({ description: 'Paid orders (including later refunded ones)' }) ordersCount!: number;
  @ApiProperty({ description: 'Total paid minus amounts refunded, kobo' }) totalSpentMinor!: number;
}

export class AdminOrderSummaryDto {
  @ApiProperty() reference!: string;
  @ApiProperty() status!: string;
  @ApiProperty() totalMinor!: number;
  @ApiProperty() ticketCount!: number;
  @ApiProperty() createdAt!: Date;
}

export class AdminHostedEventDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty() status!: string;
  @ApiProperty() startAt!: Date;
}

export class AdminUserDetailDto extends AdminUserListItemDto {
  @ApiPropertyOptional() lastLoginAt?: Date;
  @ApiPropertyOptional({ nullable: true }) suspendedAt?: Date | null;
  @ApiPropertyOptional({ nullable: true }) suspensionReason?: string | null;
  @ApiProperty({ type: [AdminOrderSummaryDto] }) recentOrders!: AdminOrderSummaryDto[];
  @ApiProperty({ type: [AdminHostedEventDto] }) hostedEvents!: AdminHostedEventDto[];
}

export class SuspendUserDto {
  @ApiProperty() @IsString() @Length(5, 500) reason!: string;
}

export class CorrectUserDto {
  @ApiProperty() @IsString() @Length(2, 120) fullName!: string;
}

// ---- Hosts ----------------------------------------------------------------------

export class AdminHostQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: HostVerificationStatus }) @IsOptional() @IsEnum(HostVerificationStatus) verificationStatus?: HostVerificationStatus;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) q?: string;
  @ApiPropertyOptional({ description: 'Only hosts whose payout account is flagged as shared with another host' })
  @IsOptional() @Transform(({ value }: { value: unknown }) => value === true || value === 'true') @IsBoolean()
  bankFlagged?: boolean;
}

export class BankReviewDecisionDto {
  @ApiProperty({ enum: ['CLEAR', 'FLAG'], description: 'CLEAR: legitimate (e.g. same owner), release payouts. FLAG: hold payouts.' })
  @IsIn(['CLEAR', 'FLAG'])
  decision!: 'CLEAR' | 'FLAG';
  @ApiPropertyOptional({ description: 'Why (audit log)' }) @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class HostVerificationDecisionDto {
  @ApiProperty({ enum: ['APPROVE', 'REJECT'] }) @IsIn(['APPROVE', 'REJECT']) decision!: 'APPROVE' | 'REJECT';
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class HostLimitsDto {
  @ApiPropertyOptional({ nullable: true, type: Number, description: 'Per-ticket-type capacity cap override; null = platform default' })
  @IsOptional() @ValidateIf((_o, v) => v !== null) @IsInt() @Min(1)
  maxCapacityOverride?: number | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() earlyPayoutEnabled?: boolean;
  @ApiPropertyOptional({
    description:
      'Instant settlement: sales are split at checkout and the host share settles straight to their bank (Paystack schedule). Requires a verified host with a linked bank account.',
  })
  @IsOptional() @IsBoolean()
  instantSettlement?: boolean;
  @ApiPropertyOptional({ description: 'Reason for the change (audit log)' }) @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

// ---- Roles & admins -------------------------------------------------------------

export class CreateRoleDto {
  @ApiProperty({ example: 'SENIOR_SUPPORT' }) @Matches(/^[A-Z][A-Z0-9_]{1,40}$/) key!: string;
  @ApiProperty() @IsString() @Length(2, 80) name!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) description?: string;
  @ApiProperty({ enum: Permission, isArray: true }) @IsArray() @ArrayMinSize(1) @IsEnum(Permission, { each: true }) permissions!: Permission[];
}

export class UpdateRoleDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(2, 80) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) description?: string;
  @ApiPropertyOptional({ enum: Permission, isArray: true }) @IsOptional() @IsArray() @IsEnum(Permission, { each: true }) permissions?: Permission[];
}

export class RoleDto {
  @ApiProperty() key!: string;
  @ApiProperty() name!: string;
  @ApiPropertyOptional() description?: string;
  @ApiProperty({ enum: Permission, isArray: true }) permissions!: Permission[];
  @ApiProperty() isSystem!: boolean;
}

export class GrantAdminDto {
  @ApiProperty({ description: 'Email of an existing, active Slotty account' }) @IsEmail() email!: string;
  @ApiProperty({ example: ['SUPPORT'] }) @IsArray() @ArrayMinSize(1) @IsString({ each: true }) roleKeys!: string[];
}

export class UpdateAdminDto {
  @ApiPropertyOptional() @IsOptional() @IsArray() @ArrayMinSize(1) @IsString({ each: true }) roleKeys?: string[];
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class AdminAccountDto {
  @ApiProperty() id!: string;
  @ApiProperty() userId!: string;
  @ApiProperty({ type: [String] }) roleKeys!: string[];
  @ApiProperty() isActive!: boolean;
  @ApiProperty() twoFactorEnabled!: boolean;
  @ApiProperty() createdAt!: Date;
}

// ---- Approvals ------------------------------------------------------------------

export class ApprovalQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ApprovalStatus, default: ApprovalStatus.Pending }) @IsOptional() @IsEnum(ApprovalStatus) status: ApprovalStatus = ApprovalStatus.Pending;
}

export class ApprovalDto {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: ApprovalType }) type!: ApprovalType;
  @ApiProperty() targetType!: string;
  @ApiProperty() targetId!: string;
  @ApiProperty({ type: Object }) summary!: Record<string, unknown>;
  @ApiProperty() requestedBy!: string;
  @ApiProperty({ enum: ApprovalStatus }) status!: ApprovalStatus;
  @ApiPropertyOptional({ nullable: true }) decidedBy?: string | null;
  @ApiPropertyOptional({ nullable: true }) decidedAt?: Date | null;
  @ApiPropertyOptional({ nullable: true }) note?: string | null;
  @ApiProperty() createdAt!: Date;
}

export class ApprovalDecisionDto {
  @ApiProperty({ enum: ['APPROVE', 'REJECT'] }) @IsIn(['APPROVE', 'REJECT']) decision!: 'APPROVE' | 'REJECT';
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

// ---- Audit ----------------------------------------------------------------------

export class AuditQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) action?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) targetType?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) targetId?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^[a-f0-9]{24}$/) actorId?: string;
  @ApiPropertyOptional({ description: 'Actor email (exact)' }) @IsOptional() @IsEmail() actor?: string;
  @ApiPropertyOptional({ type: String, format: 'date-time', description: 'Entries at or after this time' }) @IsOptional() @Type(() => Date) @IsDate() from?: Date;
  @ApiPropertyOptional({ type: String, format: 'date-time', description: 'Entries before this time' }) @IsOptional() @Type(() => Date) @IsDate() to?: Date;
}

export class AuditEntryDto {
  @ApiProperty() seq!: number;
  @ApiPropertyOptional({ nullable: true }) actorId?: string | null;
  @ApiProperty() actorType!: string;
  @ApiPropertyOptional({ type: String, nullable: true, description: 'Resolved when the log is read; empty for erased (NDPA) accounts' }) actorName!: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) actorEmail!: string | null;
  @ApiPropertyOptional({ type: String, nullable: true, example: 'SUPER_ADMIN', description: 'Admin role keys (comma-separated), USER or SYSTEM' }) actorRole!: string | null;
  @ApiPropertyOptional({ type: String, nullable: true, description: 'Readable label for the target (event title, order reference, user name...)' }) entityLabel!: string | null;
  @ApiProperty() action!: string;
  @ApiProperty() targetType!: string;
  @ApiPropertyOptional({ nullable: true }) targetId?: string | null;
  @ApiPropertyOptional({ type: Object, nullable: true }) before?: Record<string, unknown> | null;
  @ApiPropertyOptional({ type: Object, nullable: true }) after?: Record<string, unknown> | null;
  @ApiPropertyOptional({ type: Object, nullable: true }) metadata?: Record<string, unknown> | null;
  @ApiPropertyOptional({ nullable: true }) ip?: string | null;
  @ApiPropertyOptional({ nullable: true }) correlationId?: string | null;
  @ApiProperty() createdAt!: Date;
}

export class AdminSessionDto {
  @ApiProperty() id!: string;
  @ApiProperty() userId!: string;
  @ApiPropertyOptional({ type: String, nullable: true }) name!: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) email!: string | null;
  @ApiProperty({ type: [String], example: ['SUPER_ADMIN'] }) roleKeys!: string[];
  @ApiPropertyOptional({ type: String, nullable: true }) ip!: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) userAgent!: string | null;
  @ApiProperty() createdAt!: Date;
  @ApiPropertyOptional({ type: Date, nullable: true }) lastUsedAt!: Date | null;
  @ApiProperty({ description: 'Two-factor verified within the last 12 hours (admin routes allowed)' }) mfaVerified!: boolean;
  @ApiPropertyOptional({ type: Date, nullable: true }) mfaVerifiedAt!: Date | null;
  @ApiProperty() expiresAt!: Date;
  @ApiProperty({ description: 'The session making this request' }) current!: boolean;
}

export class AuditVerificationDto {
  @ApiProperty() checked!: number;
  @ApiPropertyOptional({ nullable: true, type: Number }) firstSeq!: number | null;
  @ApiPropertyOptional({ nullable: true, type: Number }) lastSeq!: number | null;
  @ApiProperty({ type: [Number] }) missingSeqs!: number[];
  @ApiProperty({ type: [Number] }) invalidSignatures!: number[];
  @ApiProperty() intact!: boolean;
}

// ---- Settings -------------------------------------------------------------------

export class FeeSettingsDto {
  @ApiPropertyOptional({ example: 500, description: 'Slotty commission in basis points (500 = 5%)' }) @IsOptional() @IsInt() @Min(0) @Max(5000) percentBps?: number;
  @ApiPropertyOptional({ example: 10000, description: 'Flat fee per paid ticket, kobo' }) @IsOptional() @IsInt() @Min(0) flatMinorPerPaidTicket?: number;
  @ApiPropertyOptional({ example: 0, description: 'Flat fee per free ticket, kobo' }) @IsOptional() @IsInt() @Min(0) flatMinorPerFreeTicket?: number;
  @ApiPropertyOptional({ enum: FeeBearer, description: 'Who pays the Slotty commission on new events (HOST = deducted from sales)' }) @IsOptional() @IsEnum(FeeBearer) defaultFeeBearer?: FeeBearer;
  @ApiPropertyOptional({ description: 'Buyer pays the Paystack processing fee on top (true) or it comes out of the host share (false)' })
  @IsOptional() @IsBoolean()
  buyerPaysProcessingFee?: boolean;
}

export class PayoutSettingsDto {
  @ApiPropertyOptional({ description: 'Master switch for instant (split) settlement to opted-in hosts' }) @IsOptional() @IsBoolean() instantSettlementEnabled?: boolean;
  @ApiPropertyOptional({ description: 'Percent of an instant host allocation held in escrow until after the event (refund/charge-back reserve)' })
  @IsOptional() @IsInt() @Min(0) @Max(100)
  instantReservePercent?: number;
  @ApiPropertyOptional({ description: 'Eligibility: ended events needed before instant settlement' }) @IsOptional() @IsInt() @Min(0) @Max(1000) instantMinEndedEvents?: number;
  @ApiPropertyOptional({ description: 'Eligibility: max percent of paid orders refunded' }) @IsOptional() @IsInt() @Min(0) @Max(100) instantMaxRefundRatePercent?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(24 * 60) holdHoursAfterEventEnd?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() earlyPayoutsEnabled?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(100) earlyPayoutMaxPercent?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) minimumPayoutMinor?: number;
}

export class HostLimitSettingsDto {
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) unverifiedMaxCapacityPerTicketType?: number;
  @ApiPropertyOptional({ nullable: true, type: Number }) @IsOptional() @ValidateIf((_o, v) => v !== null) @IsInt() @Min(1) verifiedMaxCapacityPerTicketType?: number | null;
}

export class ModerationSettingsDto {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() requireApprovalBeforePublish?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() requireApprovalForUnverifiedHosts?: boolean;
}

export class RefundSettingsDto {
  @ApiPropertyOptional({ description: 'Refunds at or above this (kobo) need a second admin' }) @IsOptional() @IsInt() @Min(0) largeRefundThresholdMinor?: number;
  @ApiPropertyOptional({ description: 'Cancelled/suspended events: refund fees too (Slotty absorbs them). Default false.' })
  @IsOptional() @IsBoolean()
  refundFeesOnCancellation?: boolean;
  @ApiPropertyOptional({ description: 'Slotty gives up its commission on refunded tickets, so hosts repay only what they were allocated. Default true.' })
  @IsOptional() @IsBoolean()
  waiveCommissionOnRefund?: boolean;
  @ApiPropertyOptional({ description: 'Auto-approve buyer refunds the host confirms in-app when escrow covers them (below the large-refund threshold). Default true.' })
  @IsOptional() @IsBoolean()
  autoApproveHostConfirmed?: boolean;
}

export class CheckoutSettingsDto {
  @ApiPropertyOptional({ minimum: 1, maximum: 10 }) @IsOptional() @IsInt() @Min(1) @Max(10) maxPendingOrdersPerBuyerPerEvent?: number;
  @ApiPropertyOptional({ minimum: 1, maximum: 100, example: 50, description: 'Platform cap on tickets per order; each ticket type maxPerOrder still applies' })
  @IsOptional() @IsInt() @Min(1) @Max(100)
  maxTicketsPerOrder?: number;
  @ApiPropertyOptional({ minimum: 5, maximum: 20, example: 10, description: 'Minutes a checkout holds tickets while the buyer pays. New checkouts only.' })
  @IsOptional() @IsInt() @Min(5) @Max(20)
  reservationHoldMinutes?: number;
}
