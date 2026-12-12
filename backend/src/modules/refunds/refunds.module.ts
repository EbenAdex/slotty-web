import { Body, Controller, Get, Global, HttpCode, HttpStatus, Module, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Types } from 'mongoose';
import { Permission } from '../../common/constants/permissions';
import { Role } from '../../common/enums';
import { ApiEnvelope, ApiErrors } from '../../common/decorators/api-envelope.decorator';
import { AdminPermissions, Authenticated, CurrentUser, Roles } from '../../common/decorators/auth.decorators';
import { ApiResult } from '../../common/dto/api-response';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { HostRefundConfirmDto, RefundDecisionDto, RefundQueryDto, RefundResponseDto, RequestRefundDto } from './dto/refund.dto';
import { RefundsService } from './refunds.service';

@ApiTags('Refunds')
@Authenticated()
@Controller()
export class RefundsController {
  constructor(private readonly refunds: RefundsService) {}

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('orders/:reference/refund-requests')
  @ApiOperation({ summary: "Request a refund under the event's refund policy" })
  @ApiEnvelope(RefundResponseDto, { status: HttpStatus.CREATED })
  @ApiErrors(HttpStatus.NOT_FOUND, HttpStatus.UNPROCESSABLE_ENTITY)
  async request(@CurrentUser() user: AuthUser, @Param('reference') reference: string, @Body() dto: RequestRefundDto): Promise<ApiResult<RefundResponseDto>> {
    const refund = await this.refunds.requestByAttendee(user.id, reference, dto.ticketIds, dto.reason);
    const [presented] = await this.refunds.present([refund]);
    return new ApiResult(presented, 'Refund requested');
  }

  @Get('refunds')
  @ApiOperation({ summary: 'My refund requests' })
  @ApiEnvelope(RefundResponseDto, { paginated: true })
  async mine(@CurrentUser() user: AuthUser, @Query() query: PaginationQueryDto): Promise<ApiResult<RefundResponseDto[]>> {
    const { items, meta } = await this.refunds.list({ buyerUserId: new Types.ObjectId(user.id) }, query.page, query.limit);
    return ApiResult.paginated(items, meta);
  }
}

@ApiTags('Host - Refunds')
@Roles(Role.Host)
@Controller('host/refunds')
export class HostRefundsController {
  constructor(private readonly refunds: RefundsService) {}

  @Get()
  @ApiOperation({ summary: 'Refund requests and refunds for my events', description: 'Filter by status=REQUESTED for requests waiting for my confirmation.' })
  @ApiEnvelope(RefundResponseDto, { paginated: true })
  async list(@CurrentUser() user: AuthUser, @Query() query: RefundQueryDto): Promise<ApiResult<RefundResponseDto[]>> {
    const { items, meta } = await this.refunds.list({ hostId: new Types.ObjectId(user.id), ...(query.status ? { status: query.status } : {}) }, query.page, query.limit);
    return ApiResult.paginated(items, meta);
  }

  @Post(':refundId/confirm')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Confirm a buyer's refund request",
    description:
      'Refunds are paid from your escrow. If your escrow covers it (and it is below the large-refund threshold) it is approved immediately; otherwise an admin reviews it.',
  })
  @ApiEnvelope(RefundResponseDto)
  @ApiErrors(HttpStatus.NOT_FOUND)
  async confirm(@CurrentUser() user: AuthUser, @Param('refundId', ParseObjectIdPipe) refundId: string, @Body() dto: HostRefundConfirmDto): Promise<RefundResponseDto> {
    const [presented] = await this.refunds.present([await this.refunds.confirmByHost(refundId, user.id, dto.note)]);
    return presented;
  }
}

@ApiTags('Admin - Finance')
@Controller('admin/refunds')
export class AdminRefundsController {
  constructor(private readonly refunds: RefundsService) {}

  @AdminPermissions(Permission.FinanceRead)
  @Get()
  @ApiOperation({ summary: 'Refund queue' })
  @ApiEnvelope(RefundResponseDto, { paginated: true })
  async list(@Query() query: RefundQueryDto): Promise<ApiResult<RefundResponseDto[]>> {
    const { items, meta } = await this.refunds.list(query.status ? { status: query.status } : {}, query.page, query.limit);
    return ApiResult.paginated(items, meta);
  }

  @AdminPermissions(Permission.RefundsManage)
  @Post(':refundId/decision')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve or reject a refund', description: 'Refunds at or above the large-refund threshold then wait for a second admin (see /admin/approvals).' })
  @ApiEnvelope(RefundResponseDto)
  @ApiErrors(HttpStatus.CONFLICT, HttpStatus.NOT_FOUND)
  async decide(@CurrentUser() user: AuthUser, @Param('refundId', ParseObjectIdPipe) refundId: string, @Body() dto: RefundDecisionDto): Promise<RefundResponseDto> {
    const [presented] = await this.refunds.present([await this.refunds.decide(refundId, user.id, dto.decision === 'APPROVE', dto.note, { verified: dto.hostVerified, note: dto.hostVerificationNote, coverShortfall: dto.coverShortfall })]);
    return presented;
  }

  @AdminPermissions(Permission.RefundsManage)
  @Post(':refundId/retry')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Retry a failed refund with the payment provider' })
  @ApiEnvelope(null)
  @ApiErrors(HttpStatus.CONFLICT)
  async retry(@CurrentUser() user: AuthUser, @Param('refundId', ParseObjectIdPipe) refundId: string): Promise<ApiResult<null>> {
    await this.refunds.retry(refundId, user.id);
    return new ApiResult(null, 'Refund retry queued');
  }
}

@Global()
@Module({ controllers: [RefundsController, HostRefundsController, AdminRefundsController], providers: [RefundsService], exports: [RefundsService] })
export class RefundsModule {}
