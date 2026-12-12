import { Body, Controller, Get, Global, HttpCode, HttpStatus, Module, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsEnum, IsIn, IsInt, IsMongoId, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { Types } from 'mongoose';
import { Permission } from '../../common/constants/permissions';
import { ApiEnvelope, ApiErrors } from '../../common/decorators/api-envelope.decorator';
import { AdminPermissions, CurrentUser, Roles } from '../../common/decorators/auth.decorators';
import { ApiResult } from '../../common/dto/api-response';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { EventStatus, PayoutStatus, Role } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { PayoutsService } from './payouts.service';
import { PayoutDocument } from './schemas/payout.schema';

export class EventEscrowDto {
  @ApiProperty() eventId!: string;
  @ApiProperty() title!: string;
  @ApiProperty() endAt!: Date;
  @ApiProperty({ enum: EventStatus }) eventStatus!: EventStatus;
  @ApiProperty({ description: 'Held for this event: host allocations (ticket price - Paystack fee) minus refunds and open refund holds, kobo' })
  escrowBalanceMinor!: number;
  @ApiProperty() pendingRefundsMinor!: number;
  @ApiProperty({ description: 'Instant settlement: host share paid straight to the host for this event at checkout (not in escrow), kobo' }) directSettledMinor!: number;
  @ApiProperty({ description: 'Instant settlement: refunds/lost disputes on those sales the host must repay, kobo' }) directDebtMinor!: number;
  @ApiPropertyOptional({ type: Date, nullable: true, description: 'When it becomes payable (event end + holding period); null while frozen' }) releasesAt!: Date | null;
  @ApiProperty({ enum: ['HELD', 'RELEASED', 'FROZEN'] }) state!: string;
}

export class HostBalanceDto {
  @ApiProperty({ example: 'NGN' }) currency!: string;
  @ApiProperty() totalEarnedMinor!: number;
  @ApiProperty() releasedMinor!: number;
  @ApiProperty() pendingReleaseMinor!: number;
  @ApiProperty() pendingRefundsMinor!: number;
  @ApiProperty() paidOutMinor!: number;
  @ApiProperty() inFlightPayoutsMinor!: number;
  @ApiProperty() availableMinor!: number;
  @ApiProperty() earlyAvailableMinor!: number;
  @ApiProperty({ description: 'Instant settlement: total paid straight to the host at checkout, kobo' }) directSettledMinor!: number;
  @ApiProperty({ description: 'Instant settlement: refunds/lost disputes on instantly-settled sales, recovered from escrow first, kobo' }) directDebtMinor!: number;
  @ApiProperty({ description: 'Owed to Slotty beyond all escrow. While > 0, new sales go to escrow until it is repaid, kobo' }) owedMinor!: number;
  @ApiProperty() holdHoursAfterEventEnd!: number;
  @ApiProperty({ type: [EventEscrowDto], description: 'Escrow per event, soonest release first' }) events!: EventEscrowDto[];
}

export class PayoutNoteDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class RequestPayoutDto {
  @ApiProperty({ example: 2500000, description: 'Amount in kobo' }) @IsInt() @Min(1) amountMinor!: number;
}

export class PayoutDecisionDto {
  @ApiProperty({ enum: ['APPROVE', 'REJECT'] }) @IsIn(['APPROVE', 'REJECT']) decision!: 'APPROVE' | 'REJECT';
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class AdminPayoutQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: PayoutStatus }) @IsOptional() @IsEnum(PayoutStatus) status?: PayoutStatus;
  @ApiPropertyOptional() @IsOptional() @IsMongoId() hostId?: string;
}

export class PayoutDto {
  @ApiProperty() id!: string;
  @ApiProperty() reference!: string;
  @ApiProperty() hostId!: string;
  @ApiProperty() amountMinor!: number;
  @ApiProperty() currency!: string;
  @ApiProperty({ enum: PayoutStatus }) status!: PayoutStatus;
  @ApiProperty() isEarly!: boolean;
  @ApiProperty() bankName!: string;
  @ApiProperty() accountNumberLast4!: string;
  @ApiProperty() accountName!: string;
  @ApiProperty() requestedAt!: Date;
  @ApiPropertyOptional({ nullable: true }) paidAt?: Date | null;
  @ApiPropertyOptional({ nullable: true }) decisionNote?: string | null;
  @ApiPropertyOptional({ nullable: true }) failureReason?: string | null;
}

const toDto = (p: PayoutDocument): PayoutDto => ({
  id: p.id,
  reference: p.reference,
  hostId: String(p.hostId),
  amountMinor: p.amountMinor,
  currency: p.currency,
  status: p.status,
  isEarly: p.isEarly,
  bankName: p.bank.bankName,
  accountNumberLast4: p.bank.accountNumberLast4,
  accountName: p.bank.accountName,
  requestedAt: p.requestedAt,
  paidAt: p.paidAt,
  decisionNote: p.decisionNote,
  failureReason: p.failureReason,
});

@ApiTags('Host - Payouts')
@Roles(Role.Host)
@Controller('host/payouts')
export class HostPayoutsController {
  constructor(private readonly payouts: PayoutsService) {}

  @Get('balance')
  @ApiOperation({ summary: 'Payout balance', description: 'Derived live from paid orders, refunds and payouts.' })
  @ApiEnvelope(HostBalanceDto)
  balance(@CurrentUser() user: AuthUser): Promise<HostBalanceDto> {
    return this.payouts.balance(user.id);
  }

  @Get()
  @ApiOperation({ summary: 'Payout history' })
  @ApiEnvelope(PayoutDto, { paginated: true })
  async list(@CurrentUser() user: AuthUser, @Query() query: PaginationQueryDto): Promise<ApiResult<PayoutDto[]>> {
    const { items, meta } = await this.payouts.list({ hostId: new Types.ObjectId(user.id) }, query.page, query.limit);
    return ApiResult.paginated(items.map(toDto), meta);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post()
  @ApiOperation({ summary: 'Request a payout', description: 'Paid to the approved bank account after admin approval.' })
  @ApiEnvelope(PayoutDto, { status: HttpStatus.CREATED })
  @ApiErrors(HttpStatus.UNPROCESSABLE_ENTITY, HttpStatus.FORBIDDEN)
  async request(@CurrentUser() user: AuthUser, @Body() dto: RequestPayoutDto): Promise<ApiResult<PayoutDto>> {
    return new ApiResult(toDto(await this.payouts.request(user.id, dto.amountMinor)), 'Payout requested');
  }
}

@ApiTags('Admin - Finance')
@Controller('admin/payouts')
export class AdminPayoutsController {
  constructor(private readonly payouts: PayoutsService) {}

  @AdminPermissions(Permission.FinanceRead)
  @Get()
  @ApiOperation({ summary: 'Payout requests and history' })
  @ApiEnvelope(PayoutDto, { paginated: true })
  async list(@Query() query: AdminPayoutQueryDto): Promise<ApiResult<PayoutDto[]>> {
    const filter = { ...(query.status ? { status: query.status } : {}), ...(query.hostId ? { hostId: new Types.ObjectId(query.hostId) } : {}) };
    const { items, meta } = await this.payouts.list(filter, query.page, query.limit);
    return ApiResult.paginated(items.map(toDto), meta);
  }

  @AdminPermissions(Permission.FinanceRead)
  @Get('hosts/:hostId/balance')
  @ApiOperation({ summary: "A host's payout balance" })
  @ApiEnvelope(HostBalanceDto)
  hostBalance(@Param('hostId', ParseObjectIdPipe) hostId: string): Promise<HostBalanceDto> {
    return this.payouts.balance(hostId);
  }

  @AdminPermissions(Permission.PayoutsManage)
  @Post(':payoutId/decision')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve (triggers bank transfer) or reject a payout' })
  @ApiEnvelope(PayoutDto)
  @ApiErrors(HttpStatus.CONFLICT)
  async decide(@CurrentUser() user: AuthUser, @Param('payoutId', ParseObjectIdPipe) payoutId: string, @Body() dto: PayoutDecisionDto): Promise<PayoutDto> {
    return toDto(await this.payouts.decide(payoutId, user.id, dto.decision === 'APPROVE', dto.note));
  }

  @AdminPermissions(Permission.PayoutsManage)
  @Post(':payoutId/approve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Approve a payout: transfers it by Paystack to the host\'s transfer recipient',
    description: 'Re-checks the released escrow first; fails with 409 if refunds since the request reduced it below the payout.',
  })
  @ApiEnvelope(PayoutDto)
  @ApiErrors(HttpStatus.CONFLICT)
  async approve(@CurrentUser() user: AuthUser, @Param('payoutId', ParseObjectIdPipe) payoutId: string, @Body() dto: PayoutNoteDto): Promise<PayoutDto> {
    return toDto(await this.payouts.decide(payoutId, user.id, true, dto.note));
  }

  @AdminPermissions(Permission.PayoutsManage)
  @Post(':payoutId/reject')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reject a payout (the amount stays in the host balance)' })
  @ApiEnvelope(PayoutDto)
  @ApiErrors(HttpStatus.CONFLICT)
  async reject(@CurrentUser() user: AuthUser, @Param('payoutId', ParseObjectIdPipe) payoutId: string, @Body() dto: PayoutNoteDto): Promise<PayoutDto> {
    return toDto(await this.payouts.decide(payoutId, user.id, false, dto.note));
  }
}


@Global()
@Module({ controllers: [HostPayoutsController, AdminPayoutsController], providers: [PayoutsService], exports: [PayoutsService] })
export class PayoutsModule {}
