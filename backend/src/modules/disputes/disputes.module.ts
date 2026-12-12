import { Body, Controller, Get, Global, HttpCode, HttpStatus, Injectable, Logger, Module, Param, Post, Query } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, Length } from 'class-validator';
import { FilterQuery, Model, Types } from 'mongoose';
import { Permission } from '../../common/constants/permissions';
import { ApiEnvelope, ApiErrors } from '../../common/decorators/api-envelope.decorator';
import { AdminPermissions, CurrentUser } from '../../common/decorators/auth.decorators';
import { ApiResult } from '../../common/dto/api-response';
import { buildPaginationMeta, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { OrderStatus, TicketStatus } from '../../common/enums';
import { AppException, ErrorCode } from '../../common/exceptions/app.exception';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { addDays } from '../../common/utils/misc.util';
import { TransactionRunner } from '../../database/transaction-runner.service';
import { AuditAction } from '../audit-logs/audit-actions';
import { AuditLogService } from '../audit-logs/audit-log.service';
import { ActorType } from '../audit-logs/schemas/audit-log.schema';
import { Event } from '../events/schemas/event.schema';
import { formatLagosDate } from '../notifications/templates';
import { Order } from '../orders/schemas/order.schema';
import { PaymentProvider, ProviderDispute } from '../payments/provider/payment-provider';
import { Payment } from '../payments/schemas/payment.schema';
import { Ticket } from '../tickets/schemas/ticket.schema';
import { DISPUTE_RESOLUTIONS, DISPUTE_STATUSES, Dispute, DisputeDocument } from './dispute.schema';

const OPEN_STATUSES = ['AWAITING_MERCHANT_FEEDBACK', 'AWAITING_BANK_FEEDBACK', 'PENDING'] as const;
const STATUS_FILTERS = ['OPEN', ...DISPUTE_STATUSES] as const;
const PAID_STATUSES = [OrderStatus.Paid, OrderStatus.PartiallyRefunded, OrderStatus.Refunded];

// ---- DTOs -------------------------------------------------------------------------

export class AdminDisputeQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: STATUS_FILTERS, description: 'OPEN = any status except RESOLVED (soonest due first)' })
  @IsOptional() @IsIn(STATUS_FILTERS)
  status?: (typeof STATUS_FILTERS)[number];
}

export class AdminDisputeDto {
  @ApiProperty() id!: string;
  @ApiProperty({ description: 'Paystack dispute id' }) disputeReference!: string;
  @ApiPropertyOptional({ type: String, nullable: true }) orderReference!: string | null;
  @ApiProperty() paymentReference!: string;
  @ApiPropertyOptional({ type: String, nullable: true }) eventTitle!: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) buyerEmail!: string | null;
  @ApiProperty({ description: 'Disputed transaction amount, kobo' }) amountMinor!: number;
  @ApiProperty({ description: 'Refunded to the buyer on resolution, kobo (0 until resolved against Slotty)' }) refundAmountMinor!: number;
  @ApiProperty() currency!: string;
  @ApiPropertyOptional({ type: String, nullable: true, example: 'chargeback', description: 'Paystack dispute category' }) reason!: string | null;
  @ApiProperty({ enum: DISPUTE_STATUSES }) status!: string;
  @ApiPropertyOptional({ enum: DISPUTE_RESOLUTIONS, nullable: true, description: 'MERCHANT_ACCEPTED = buyer refunded (lost); DECLINED = dispute rejected (won)' })
  resolution!: string | null;
  @ApiPropertyOptional({ type: Date, nullable: true, description: 'Paystack deadline for evidence' }) dueAt!: Date | null;
  @ApiProperty() evidenceSubmitted!: boolean;
  @ApiPropertyOptional({ type: Date, nullable: true }) evidenceSubmittedAt!: Date | null;
  @ApiPropertyOptional({ type: String, nullable: true }) evidenceNote!: string | null;
  @ApiProperty() createdAt!: Date;
}

export class DisputeEvidenceDto {
  @ApiProperty({
    example: 'Buyer attended: both tickets were scanned at the gate at 7:42 pm.',
    description: 'Added to the service details Slotty builds automatically (event, tickets issued, check-ins, refund policy).',
  })
  @IsString() @Length(5, 1000)
  note!: string;
}

export class DisputeSyncResultDto {
  @ApiProperty() synced!: number;
}

// ---- Service ----------------------------------------------------------------------

/**
 * Paystack charge-backs. Records are refreshed from Paystack (webhooks,
 * a periodic sync and on demand) and never trusted from payloads alone.
 *
 * When a dispute is lost (MERCHANT_ACCEPTED), the buyer was refunded from
 * Slotty's balance: the order's remaining valid tickets are cancelled, the
 * order is marked refunded, and the host's share is deducted from their
 * escrow balance. This happens exactly once per dispute.
 */
@Injectable()
export class DisputesService {
  private readonly logger = new Logger(DisputesService.name);

  constructor(
    @InjectModel(Dispute.name) private readonly disputeModel: Model<Dispute>,
    @InjectModel(Payment.name) private readonly paymentModel: Model<Payment>,
    @InjectModel(Order.name) private readonly orderModel: Model<Order>,
    @InjectModel(Event.name) private readonly eventModel: Model<Event>,
    @InjectModel(Ticket.name) private readonly ticketModel: Model<Ticket>,
    private readonly provider: PaymentProvider,
    private readonly audit: AuditLogService,
    private readonly tx: TransactionRunner,
  ) {}

  /** Webhook entry point: re-fetch from Paystack, then upsert. */
  async refreshFromProvider(providerDisputeId: string): Promise<DisputeDocument> {
    return this.upsert(await this.provider.fetchDispute(providerDisputeId));
  }

  /** Safety net for missed webhooks: pulls disputes created in the last `days`. */
  async sync(days = 3, maxPages = 10): Promise<number> {
    const to = new Date();
    const from = addDays(to, -days);
    let synced = 0;
    for (let page = 1; page <= maxPages; page++) {
      const batch = await this.provider.listDisputes({ from, to, page, perPage: 100 });
      for (const pd of batch) {
        await this.upsert(pd);
        synced++;
      }
      if (batch.length < 100) break;
    }
    return synced;
  }

  async upsert(pd: ProviderDispute): Promise<DisputeDocument> {
    const payment = pd.transactionReference ? await this.paymentModel.findOne({ reference: pd.transactionReference }, { orderId: 1 }).lean().exec() : null;
    const order = payment ? await this.orderModel.findById(payment.orderId, { eventId: 1, hostId: 1, buyer: 1 }).lean().exec() : null;
    const dispute = await this.disputeModel
      .findOneAndUpdate(
        { providerDisputeId: pd.id },
        {
          $set: {
            transactionAmountMinor: pd.transactionAmountMinor,
            refundAmountMinor: pd.refundAmountMinor,
            currency: pd.currency,
            status: pd.status,
            resolution: pd.resolution,
            category: pd.category,
            dueAt: pd.dueAt,
            resolvedAt: pd.resolvedAt,
          },
          $max: { evidenceSubmitted: pd.evidenceSubmitted },
          $setOnInsert: {
            paymentReference: pd.transactionReference,
            orderId: order?._id ?? null,
            eventId: order?.eventId ?? null,
            hostId: order?.hostId ?? null,
            buyerEmail: order?.buyer.email ?? null,
            providerCreatedAt: pd.createdAt,
          },
        },
        { upsert: true, new: true },
      )
      .exec();
    if (!order) this.logger.warn({ msg: 'Dispute for a payment Slotty does not know', disputeId: pd.id, reference: pd.transactionReference });
    if (dispute.status === 'RESOLVED' && dispute.resolution === 'MERCHANT_ACCEPTED' && !dispute.lossApplied) await this.applyLoss(dispute);
    return dispute;
  }

  async list(query: AdminDisputeQueryDto): Promise<ApiResult<AdminDisputeDto[]>> {
    const filter: FilterQuery<Dispute> =
      query.status === 'OPEN' ? { status: { $in: OPEN_STATUSES } } : query.status ? { status: query.status } : {};
    const sort: Record<string, 1 | -1> = query.status === 'OPEN' ? { dueAt: 1, _id: 1 } : { providerCreatedAt: -1, _id: -1 };
    const [items, total] = await Promise.all([
      this.disputeModel.find(filter).sort(sort).skip(query.skip).limit(query.limit).exec(),
      this.disputeModel.countDocuments(filter),
    ]);
    return ApiResult.paginated(await this.present(items), buildPaginationMeta(query.page, query.limit, total));
  }

  async get(id: string): Promise<AdminDisputeDto> {
    const dispute = await this.disputeModel.findById(id).exec();
    if (!dispute) throw AppException.notFound('Dispute');
    return (await this.present([dispute]))[0];
  }

  /**
   * Sends evidence to Paystack. The service details are built from Slotty's
   * own records (what was bought, when it was delivered, whether the tickets
   * were scanned at the gate) plus the admin's note.
   */
  async submitEvidence(id: string, admin: AuthUser, note: string): Promise<AdminDisputeDto> {
    const dispute = await this.disputeModel.findById(id).exec();
    if (!dispute) throw AppException.notFound('Dispute');
    if (dispute.status !== 'AWAITING_MERCHANT_FEEDBACK') {
      throw AppException.conflict(ErrorCode.Conflict, 'Paystack is not waiting for evidence on this dispute');
    }
    if (!dispute.orderId) throw AppException.unprocessable(ErrorCode.ValidationFailed, 'This dispute is not linked to a Slotty order; respond on the Paystack dashboard');
    const order = await this.orderModel.findById(dispute.orderId).exec();
    const event = order ? await this.eventModel.findById(order.eventId, { title: 1, startAt: 1, venue: 1, isVirtual: 1 }).lean().exec() : null;
    if (!order || !event) throw AppException.notFound('Order');
    const tickets = await this.ticketModel.find({ orderId: order._id }, { status: 1, usedAt: 1 }).lean().exec();
    const scanned = tickets.filter((t) => t.usedAt).sort((a, b) => a.usedAt!.getTime() - b.usedAt!.getTime());
    const venue = event.isVirtual ? 'online' : [event.venue?.name, event.venue?.city].filter(Boolean).join(', ');
    const details = [
      `Order ${order.reference}: ${order.ticketCount} ticket(s) for "${event.title}" on ${formatLagosDate(event.startAt)} (${venue}).`,
      `Paid ${order.paidAt ? formatLagosDate(order.paidAt) : 'n/a'}; tickets with unique QR codes were issued and emailed to ${order.buyer.email} immediately.`,
      scanned.length
        ? `${scanned.length} of ${tickets.length} ticket(s) were scanned at the entrance, first at ${formatLagosDate(scanned[0].usedAt)}.`
        : `No ticket was scanned at the entrance.`,
      `Refund policy shown at purchase: ${order.refundPolicy?.type ?? 'NO_REFUNDS'}.`,
      `Note: ${note}`,
    ].join(' ');
    await this.provider.submitDisputeEvidence(dispute.providerDisputeId, {
      customerEmail: order.buyer.email,
      customerName: order.buyer.name,
      customerPhone: order.buyer.phone ?? 'not provided',
      serviceDetails: details,
      deliveryDate: scanned[0]?.usedAt ?? order.paidAt ?? null,
    });
    const updated = await this.disputeModel
      .findByIdAndUpdate(dispute._id, { $set: { evidenceSubmitted: true, evidenceSubmittedAt: new Date(), evidenceSubmittedBy: new Types.ObjectId(admin.id), evidenceNote: note } }, { new: true })
      .exec();
    await this.audit.record({
      actorId: admin.id,
      actorType: ActorType.Admin,
      action: AuditAction.DisputeEvidenceSubmitted,
      targetType: 'Order',
      targetId: String(order._id),
      metadata: { disputeId: dispute.providerDisputeId, note },
    });
    return (await this.present([updated!]))[0];
  }

  /** Number of disputes waiting for Slotty's evidence (dashboard). */
  countAwaitingEvidence(): Promise<number> {
    return this.disputeModel.countDocuments({ status: 'AWAITING_MERCHANT_FEEDBACK', evidenceSubmitted: false });
  }

  private async applyLoss(dispute: DisputeDocument): Promise<void> {
    const amount = dispute.refundAmountMinor > 0 ? dispute.refundAmountMinor : dispute.transactionAmountMinor;
    await this.tx.run(async (session) => {
      const claimed = await this.disputeModel.findOneAndUpdate({ _id: dispute._id, lossApplied: false }, { $set: { lossApplied: true } }, { new: true, session }).exec();
      if (!claimed || !claimed.orderId) return;
      const order = await this.orderModel.findById(claimed.orderId).session(session).exec();
      const payment = await this.paymentModel.findOne({ reference: claimed.paymentReference }).session(session).exec();
      if (!order || !payment) return;
      // The buyer has their money back: the tickets must stop working.
      await this.ticketModel.updateMany({ orderId: order._id, status: TicketStatus.Valid }, { $set: { status: TicketStatus.Cancelled, cancelledAt: new Date() } }, { session });
      // Refunds are on the host: everything the buyer got back comes out of
      // their escrow (and, if already paid out, nets against future events).
      const hostShare = Math.max(0, Math.min(amount, order.totalMinor - order.refundedMinor));
      if (PAID_STATUSES.includes(order.status)) {
        const refunded = Math.min(order.totalMinor, order.refundedMinor + amount);
        await this.orderModel.updateOne(
          { _id: order._id },
          {
            $set: { refundedMinor: refunded, status: refunded >= order.totalMinor ? OrderStatus.Refunded : OrderStatus.PartiallyRefunded },
            $inc: { hostRefundedMinor: hostShare },
          },
          { session },
        );
      }
      await this.audit.record(
        {
          actorType: ActorType.System,
          action: AuditAction.DisputeLost,
          targetType: 'Order',
          targetId: String(order._id),
          metadata: { disputeId: claimed.providerDisputeId, amountMinor: amount, hostShareMinor: hostShare },
        },
        session,
      );
    });
    this.logger.warn({ msg: 'Dispute lost; buyer refunded by Paystack', disputeId: dispute.providerDisputeId, amountMinor: amount });
  }

  private async present(disputes: DisputeDocument[]): Promise<AdminDisputeDto[]> {
    const [orders, events] = await Promise.all([
      this.orderModel.find({ _id: { $in: disputes.map((d) => d.orderId).filter(Boolean) } }, { reference: 1 }).lean().exec(),
      this.eventModel.find({ _id: { $in: disputes.map((d) => d.eventId).filter(Boolean) } }, { title: 1 }).lean().exec(),
    ]);
    const refs = new Map(orders.map((o) => [String(o._id), o.reference]));
    const titles = new Map(events.map((e) => [String(e._id), e.title]));
    return disputes.map((d) => ({
      id: d.id,
      disputeReference: d.providerDisputeId,
      orderReference: d.orderId ? (refs.get(String(d.orderId)) ?? null) : null,
      paymentReference: d.paymentReference,
      eventTitle: d.eventId ? (titles.get(String(d.eventId)) ?? null) : null,
      buyerEmail: d.buyerEmail ?? null,
      amountMinor: d.transactionAmountMinor,
      refundAmountMinor: d.refundAmountMinor,
      currency: d.currency,
      reason: d.category ?? null,
      status: d.status,
      resolution: d.resolution ?? null,
      dueAt: d.dueAt ?? null,
      evidenceSubmitted: d.evidenceSubmitted,
      evidenceSubmittedAt: d.evidenceSubmittedAt ?? null,
      evidenceNote: d.evidenceNote ?? null,
      createdAt: d.providerCreatedAt,
    }));
  }
}

// ---- Controller -------------------------------------------------------------------

@ApiTags('Admin - Finance')
@Controller('admin/disputes')
export class AdminDisputesController {
  constructor(private readonly disputes: DisputesService) {}

  @AdminPermissions(Permission.DisputesManage)
  @Get()
  @ApiOperation({ summary: 'Paystack charge-backs (OPEN shows the soonest evidence deadline first)' })
  @ApiEnvelope(AdminDisputeDto, { paginated: true })
  list(@Query() query: AdminDisputeQueryDto): Promise<ApiResult<AdminDisputeDto[]>> {
    return this.disputes.list(query);
  }

  @AdminPermissions(Permission.DisputesManage)
  @Post('sync')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Pull disputes from Paystack (last 90 days)', description: 'Also runs automatically for the last 3 days every 10 minutes.' })
  @ApiEnvelope(DisputeSyncResultDto)
  async sync(): Promise<DisputeSyncResultDto> {
    return { synced: await this.disputes.sync(90, 20) };
  }

  @AdminPermissions(Permission.DisputesManage)
  @Get(':id')
  @ApiOperation({ summary: 'One dispute' })
  @ApiEnvelope(AdminDisputeDto)
  @ApiErrors(HttpStatus.NOT_FOUND)
  get(@Param('id', ParseObjectIdPipe) id: string): Promise<AdminDisputeDto> {
    return this.disputes.get(id);
  }

  @AdminPermissions(Permission.DisputesManage)
  @Post(':id/evidence')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Submit evidence to Paystack',
    description:
      'Builds the service details from Slotty records (tickets issued and emailed, gate check-ins, refund policy) and adds your note. ' +
      'Only while Paystack is awaiting merchant feedback. Audit-logged.',
  })
  @ApiEnvelope(AdminDisputeDto)
  @ApiErrors(HttpStatus.CONFLICT, HttpStatus.NOT_FOUND, HttpStatus.UNPROCESSABLE_ENTITY)
  evidence(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: DisputeEvidenceDto): Promise<AdminDisputeDto> {
    return this.disputes.submitEvidence(id, user, dto.note);
  }
}

@Global()
@Module({ controllers: [AdminDisputesController], providers: [DisputesService], exports: [DisputesService] })
export class DisputesModule {}
