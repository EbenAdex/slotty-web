import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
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
  @ApiProperty() refundedMinor!: number;
  @ApiProperty({ type: PendingItemsDto }) pending!: PendingItemsDto;
}

export class DashboardQueryDto {
  @ApiPropertyOptional({ default: 30, minimum: 7, maximum: 365 }) @IsOptional() @Type(() => Number) @IsInt() @Min(7) @Max(365) days = 30;
}

// ---- Users ----------------------------------------------------------------------

export class AdminUserQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) q?: string;
  @ApiPropertyOptional({ enum: UserStatus }) @IsOptional() @IsEnum(UserStatus) status?: UserStatus;
  @ApiPropertyOptional({ enum: Role }) @IsOptional() @IsEnum(Role) role?: Role;
  @ApiPropertyOptional({ enum: UserSource }) @IsOptional() @IsEnum(UserSource) source?: UserSource;
}

export class AdminUserListItemDto {
  @ApiProperty() id!: string;
  @ApiPropertyOptional() fullName?: string;
  @ApiPropertyOptional({ nullable: true }) email!: string | null;
  @ApiPropertyOptional({ nullable: true }) phone!: string | null;
  @ApiProperty({ enum: UserStatus }) status!: UserStatus;
  @ApiProperty({ enum: Role, isArray: true }) roles!: Role[];
  @ApiProperty({ enum: UserSource, description: 'How they joined' }) joinedVia!: UserSource;
  @ApiProperty() createdAt!: Date;
  @ApiProperty() ticketsBought!: number;
  @ApiProperty() eventsHosted!: number;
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
}

export class AuditEntryDto {
  @ApiProperty() seq!: number;
  @ApiPropertyOptional({ nullable: true }) actorId?: string | null;
  @ApiProperty() actorType!: string;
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
  @ApiPropertyOptional({ example: 350, description: 'Percentage fee in basis points (350 = 3.5%)' }) @IsOptional() @IsInt() @Min(0) @Max(5000) percentBps?: number;
  @ApiPropertyOptional({ example: 10000, description: 'Flat fee per paid ticket, kobo' }) @IsOptional() @IsInt() @Min(0) flatMinorPerPaidTicket?: number;
  @ApiPropertyOptional({ example: 0, description: 'Flat fee per free ticket, kobo' }) @IsOptional() @IsInt() @Min(0) flatMinorPerFreeTicket?: number;
  @ApiPropertyOptional({ enum: FeeBearer }) @IsOptional() @IsEnum(FeeBearer) defaultFeeBearer?: FeeBearer;
}

export class PayoutSettingsDto {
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
}

export class CheckoutSettingsDto {
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(10) maxPendingOrdersPerBuyerPerEvent?: number;
}
