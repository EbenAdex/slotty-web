import { Controller, Get, Global, Headers, HttpCode, HttpStatus, Injectable, Logger, Module, Post, Query, Req } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { IsEnum, IsOptional } from 'class-validator';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import { FilterQuery, Model, mongo } from 'mongoose';
import { Permission } from '../../common/constants/permissions';
import { ApiEnvelope } from '../../common/decorators/api-envelope.decorator';
import { AdminPermissions, Public } from '../../common/decorators/auth.decorators';
import { RawResponse } from '../../common/decorators/raw-response.decorator';
import { ApiResult } from '../../common/dto/api-response';
import { buildPaginationMeta, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { PaymentStatus } from '../../common/enums';
import { AppException, ErrorCode } from '../../common/exceptions/app.exception';
import { DisputesService } from '../disputes/disputes.module';
import { OrderFulfillmentService } from '../orders/order-fulfillment.service';
import { Order } from '../orders/schemas/order.schema';
import { PayoutsService } from '../payouts/payouts.service';
import { RefundsService } from '../refunds/refunds.service';
import { PaymentProvider, PaymentWebhookEvent } from './provider/payment-provider';
import { Payment, PaymentDocument, WebhookEvent, WebhookEventStatus } from './schemas/payment.schema';

@Injectable()
export class PaymentWebhookService {
  private readonly logger = new Logger(PaymentWebhookService.name);

  constructor(
    @InjectModel(WebhookEvent.name) private readonly webhookModel: Model<WebhookEvent>,
    private readonly provider: PaymentProvider,
    private readonly fulfillment: OrderFulfillmentService,
    private readonly refunds: RefundsService,
    private readonly payouts: PayoutsService,
    private readonly disputes: DisputesService,
  ) {}

  /**
   * Webhook pipeline:
   *  1. Verify the HMAC-SHA512 signature over the RAW body (before parsing).
   *  2. Deduplicate: a unique (provider, dedupeKey) record. Already processed
   *     or ignored deliveries are acknowledged without doing anything.
   *  3. Dispatch. Every handler is itself idempotent and re-verifies with the
   *     provider, so a replayed or forged-but-signed payload cannot grant tickets.
   *  4. On handler error the record is marked FAILED and a 500 is returned,
   *     so the provider redelivers later.
   */
  async handle(rawBody: Buffer | undefined, signature: string | undefined): Promise<void> {
    if (!rawBody || !this.provider.verifyWebhookSignature(rawBody, signature)) {
      throw new AppException(ErrorCode.WebhookSignatureInvalid, 'Invalid signature', HttpStatus.UNAUTHORIZED);
    }
    let event: PaymentWebhookEvent;
    try {
      event = this.provider.parseWebhook(rawBody);
    } catch {
      throw AppException.badRequest(ErrorCode.ValidationFailed, 'Malformed webhook payload');
    }
    const record = await this.claim(event);
    if (!record) return;

    try {
      switch (event.kind) {
        case 'charge.success':
          // Signed by Paystack: enough to flag the order as charged (never enough to issue tickets).
          await this.fulfillment.markProviderPaidByReference(event.reference);
          await this.fulfillment.confirmPayment(event.reference, 'WEBHOOK');
          break;
        case 'refund':
          await this.refunds.handleProviderUpdate(event.providerRefundId, event.transactionReference, event.status);
          break;
        case 'transfer':
          await this.payouts.handleTransferUpdate(event.reference, event.status, event.reason);
          break;
        case 'dispute':
          // Re-fetched from Paystack; the payload is only a trigger.
          await this.disputes.refreshFromProvider(event.providerDisputeId);
          break;
        case 'ignored':
          await this.webhookModel.updateOne({ _id: record }, { $set: { status: WebhookEventStatus.Ignored, processedAt: new Date() } });
          return;
      }
      await this.webhookModel.updateOne({ _id: record }, { $set: { status: WebhookEventStatus.Processed, processedAt: new Date(), error: null } });
    } catch (error) {
      await this.webhookModel.updateOne({ _id: record }, { $set: { status: WebhookEventStatus.Failed, error: (error as Error).message.slice(0, 1000) } });
      this.logger.error({ msg: 'Webhook processing failed; provider will retry', kind: event.kind, error: (error as Error).message });
      throw error;
    }
  }

  /** Returns the record id to process, or null if this delivery was already handled. */
  private async claim(event: PaymentWebhookEvent): Promise<unknown> {
    const reference =
      event.kind === 'charge.success' || event.kind === 'transfer'
        ? event.reference
        : event.kind === 'refund'
          ? event.transactionReference
          : event.kind === 'dispute'
            ? `dispute:${event.providerDisputeId}`
            : undefined;
    try {
      const created = await this.webhookModel.create({ provider: this.provider.name, dedupeKey: event.dedupeKey, eventType: event.kind === 'ignored' ? event.type : event.kind, reference });
      return created._id;
    } catch (error) {
      if (!(error instanceof mongo.MongoServerError) || error.code !== 11000) throw error;
      const existing = await this.webhookModel
        .findOneAndUpdate({ provider: this.provider.name, dedupeKey: event.dedupeKey }, { $inc: { deliveries: 1 } }, { new: true })
        .exec();
      // Retry deliveries whose earlier processing failed; skip the rest.
      return existing && existing.status === WebhookEventStatus.Failed ? existing._id : null;
    }
  }
}

@ApiTags('Payments')
@Controller('webhooks')
export class PaymentWebhooksController {
  constructor(private readonly webhooks: PaymentWebhookService) {}

  @Public()
  @SkipThrottle()
  @RawResponse()
  @Post('paystack')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Paystack webhook receiver',
    description: 'Requires a valid x-paystack-signature (HMAC-SHA512 of the raw body). Not for client use.',
  })
  async paystack(@Req() req: RawBodyRequest<Request>, @Headers('x-paystack-signature') signature?: string): Promise<{ received: true }> {
    await this.webhooks.handle(req.rawBody, signature);
    return { received: true };
  }
}

export class TransactionQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: PaymentStatus }) @IsOptional() @IsEnum(PaymentStatus) status?: PaymentStatus;
}

export class TransactionDto {
  @ApiProperty() id!: string;
  @ApiProperty() reference!: string;
  @ApiProperty() orderReference!: string;
  @ApiProperty() provider!: string;
  @ApiProperty() amountMinor!: number;
  @ApiPropertyOptional({ nullable: true }) paidAmountMinor?: number | null;
  @ApiProperty() currency!: string;
  @ApiProperty({ enum: PaymentStatus }) status!: PaymentStatus;
  @ApiPropertyOptional({ nullable: true }) channel?: string | null;
  @ApiPropertyOptional({ nullable: true }) confirmedVia?: string | null;
  @ApiPropertyOptional({ nullable: true }) failureReason?: string | null;
  @ApiPropertyOptional({ nullable: true }) paidAt?: Date | null;
  @ApiProperty() createdAt!: Date;
}

@ApiTags('Admin - Finance')
@Controller('admin/transactions')
export class AdminTransactionsController {
  constructor(
    @InjectModel(Payment.name) private readonly paymentModel: Model<Payment>,
    @InjectModel(Order.name) private readonly orderModel: Model<Order>,
  ) {}

  @AdminPermissions(Permission.FinanceRead)
  @Get()
  @ApiOperation({ summary: 'All payment transactions with status and provider reference' })
  @ApiEnvelope(TransactionDto, { paginated: true })
  async list(@Query() query: TransactionQueryDto): Promise<ApiResult<TransactionDto[]>> {
    const filter: FilterQuery<Payment> = query.status ? { status: query.status } : {};
    const [payments, total] = await Promise.all([
      this.paymentModel.find(filter).sort({ createdAt: query.order === 'asc' ? 1 : -1 }).skip(query.skip).limit(query.limit).exec(),
      this.paymentModel.countDocuments(filter),
    ]);
    const orders = await this.orderModel.find({ _id: { $in: payments.map((p) => p.orderId) } }, { reference: 1 }).lean().exec();
    const refs = new Map(orders.map((o) => [String(o._id), o.reference]));
    const toDto = (p: PaymentDocument): TransactionDto => ({
      id: p.id,
      reference: p.reference,
      orderReference: refs.get(String(p.orderId)) ?? '',
      provider: p.provider,
      amountMinor: p.amountMinor,
      paidAmountMinor: p.paidAmountMinor,
      currency: p.currency,
      status: p.status,
      channel: p.channel,
      confirmedVia: p.confirmedVia,
      failureReason: p.failureReason,
      paidAt: p.paidAt,
      createdAt: p.createdAt,
    });
    return ApiResult.paginated(payments.map(toDto), buildPaginationMeta(query.page, query.limit, total));
  }
}

@Global()
@Module({
  controllers: [PaymentWebhooksController, AdminTransactionsController],
  providers: [PaymentWebhookService],
  exports: [PaymentWebhookService],
})
export class PaymentsModule {}

