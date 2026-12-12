import { Body, Controller, Get, HttpCode, HttpStatus, Injectable, Param, Post, Query } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { FilterQuery, Model, Types } from 'mongoose';
import { Permission } from '../../common/constants/permissions';
import { ApiEnvelope, ApiErrors } from '../../common/decorators/api-envelope.decorator';
import { AdminPermissions, CurrentUser } from '../../common/decorators/auth.decorators';
import { AdminNoteDto } from '../../common/dto/admin-note.dto';
import { ApiResult } from '../../common/dto/api-response';
import { buildPaginationMeta, PaginationQueryDto } from '../../common/dto/pagination.dto';
import { OrderStatus, PaymentStatus } from '../../common/enums';
import { AppException } from '../../common/exceptions/app.exception';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { normalizeEmail, normalizePhone } from '../../common/utils/identity.util';
import { AuditAction } from '../audit-logs/audit-actions';
import { AuditLogService } from '../audit-logs/audit-log.service';
import { ActorType } from '../audit-logs/schemas/audit-log.schema';
import { Event } from '../events/schemas/event.schema';
import { Payment } from '../payments/schemas/payment.schema';
import { Ticket } from '../tickets/schemas/ticket.schema';
import { FulfillmentOutcome, OrderFulfillmentService } from './order-fulfillment.service';
import { Order, OrderDocument } from './schemas/order.schema';

/** Charged at Paystack, but tickets not issued and no automatic refund under way. */
export const STUCK_NO_TICKET = 'STUCK_NO_TICKET';
const UNPAID_STATUSES = [OrderStatus.Pending, OrderStatus.AwaitingPayment, OrderStatus.Expired, OrderStatus.Failed];
/** Failure reasons where the automatic refund already handles the money. */
const AUTO_REFUND_REASONS = ['AMOUNT_MISMATCH', 'SOLD_OUT_AFTER_PAYMENT', 'EVENT_NOT_AVAILABLE'];
const STATUS_FILTERS = [STUCK_NO_TICKET, ...Object.values(OrderStatus)] as const;
type AdminOrderStatus = OrderStatus | typeof STUCK_NO_TICKET;

const stuckFilter = (): FilterQuery<Order> => ({
  providerPaidAt: { $type: 'date' },
  status: { $in: UNPAID_STATUSES },
  failureReason: { $nin: AUTO_REFUND_REASONS },
});

export class AdminOrderQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: STATUS_FILTERS, description: 'STUCK_NO_TICKET: Paystack reported the buyer as charged but no tickets were issued' })
  @IsOptional() @IsIn(STATUS_FILTERS)
  status?: AdminOrderStatus;

  @ApiPropertyOptional({
    description: 'Exact match on order reference (SLT-...), payment reference, buyer email or buyer phone. Partial matches are not supported (they cannot use indexes at scale).',
  })
  @IsOptional() @IsString() @MaxLength(120)
  search?: string;
}

export class AdminOrderDto {
  @ApiProperty() id!: string;
  @ApiProperty({ example: 'SLT-7K3M9QX2AB' }) orderReference!: string;
  @ApiPropertyOptional({ type: String, nullable: true }) paymentReference!: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) eventTitle!: string | null;
  @ApiProperty() buyerEmail!: string;
  @ApiPropertyOptional({ type: String, nullable: true, example: 'card', description: 'Paystack channel (card, bank, ussd, bank_transfer...). No card numbers are ever stored.' })
  channel!: string | null;
  @ApiProperty({ description: 'What the buyer paid (kobo)' }) amountMinor!: number;
  @ApiProperty({ description: 'Slotty service fee (kobo)' }) feeMinor!: number;
  @ApiProperty() ticketCount!: number;
  @ApiProperty({ description: 'Tickets actually issued for this order' }) ticketsIssued!: number;
  @ApiProperty({ enum: STATUS_FILTERS, description: 'Order status, or STUCK_NO_TICKET when charged without tickets' }) status!: AdminOrderStatus;
  @ApiProperty({ description: 'Ticket face value' }) ticketSubtotalMinor!: number;
  @ApiProperty({ description: 'Slotty fee / commission (non-refundable)' }) slottyFeeMinor!: number;
  @ApiProperty({ description: 'Processing fee the buyer paid on top to cover Paystack (estimate at checkout)' }) processingFeeMinor!: number;
  @ApiPropertyOptional({ type: Number, nullable: true, description: "Paystack's actual fee (null until paid). Covered by processingFeeMinor; any difference (e.g. international cards) comes out of the host allocation" }) paystackFeeMinor!: number | null;
  @ApiProperty({ description: 'What the buyer was charged' }) grossChargedMinor!: number;
  @ApiProperty({ description: 'Host allocation: grossCharged - slottyFee - paystackFee' }) hostNetAllocationMinor!: number;
  @ApiProperty({ enum: ['ESCROW', 'INSTANT'], description: 'ESCROW: held by Slotty until after the event. INSTANT: split at checkout and settled straight to the host' })
  settlementMode!: string;
  @ApiProperty({ description: 'INSTANT: amount Paystack settled straight to the host' }) directSettledMinor!: number;
  @ApiProperty({ description: 'Refunded to the buyer so far' }) refundedMinor!: number;
  @ApiPropertyOptional({ type: String, nullable: true }) failureReason!: string | null;
  @ApiPropertyOptional({ type: Date, nullable: true, description: 'When Paystack first reported the buyer as charged' }) providerPaidAt!: Date | null;
  @ApiProperty() createdAt!: Date;
}

export class ReconcileResultDto {
  @ApiProperty({ enum: ['FULFILLED', 'ALREADY_FULFILLED', 'NOT_PAID', 'AMOUNT_MISMATCH', 'UNFULFILLABLE_REFUNDED', 'UNKNOWN_REFERENCE', 'NO_PAYMENT_ATTEMPT'] })
  outcome!: FulfillmentOutcome | 'NO_PAYMENT_ATTEMPT';
  @ApiProperty({ type: AdminOrderDto }) order!: AdminOrderDto;
}

@Injectable()
export class AdminOrdersService {
  constructor(
    @InjectModel(Order.name) private readonly orderModel: Model<Order>,
    @InjectModel(Payment.name) private readonly paymentModel: Model<Payment>,
    @InjectModel(Event.name) private readonly eventModel: Model<Event>,
    @InjectModel(Ticket.name) private readonly ticketModel: Model<Ticket>,
    private readonly fulfillment: OrderFulfillmentService,
    private readonly audit: AuditLogService,
  ) {}

  async list(query: AdminOrderQueryDto): Promise<ApiResult<AdminOrderDto[]>> {
    const filter: FilterQuery<Order> = query.status === STUCK_NO_TICKET ? stuckFilter() : query.status ? { status: query.status } : {};
    if (query.search) Object.assign(filter, this.searchFilter(query.search.trim()));
    const [orders, total] = await Promise.all([
      this.orderModel.find(filter).sort({ createdAt: query.order === 'asc' ? 1 : -1 }).skip(query.skip).limit(query.limit).exec(),
      this.orderModel.countDocuments(filter),
    ]);
    return ApiResult.paginated(await this.present(orders), buildPaginationMeta(query.page, query.limit, total));
  }

  /**
   * Re-verifies every unconfirmed payment attempt of the order with Paystack
   * and issues the missing tickets if one was paid. Idempotent: running it on
   * a fulfilled order changes nothing.
   */
  async reconcile(orderId: string, admin: AuthUser, note: string): Promise<ReconcileResultDto> {
    const order = await this.orderModel.findById(orderId).exec();
    if (!order) throw AppException.notFound('Order');
    const attempts = await this.paymentModel
      .find({ orderId: order._id, status: { $in: [PaymentStatus.Initialized, PaymentStatus.Failed, PaymentStatus.Abandoned, PaymentStatus.Succeeded] } }, { reference: 1 })
      .sort({ createdAt: -1 })
      .limit(10)
      .lean()
      .exec();
    let outcome: ReconcileResultDto['outcome'] = 'NO_PAYMENT_ATTEMPT';
    for (const attempt of attempts) {
      outcome = await this.fulfillment.confirmPayment(attempt.reference, 'RECONCILIATION');
      if (outcome !== 'NOT_PAID' && outcome !== 'UNKNOWN_REFERENCE') break;
    }
    await this.audit.record({
      actorId: admin.id,
      actorType: ActorType.Admin,
      action: AuditAction.AdminOrderReconciled,
      targetType: 'Order',
      targetId: order.id,
      before: { status: order.status },
      metadata: { reference: order.reference, outcome, note },
    });
    const [fresh] = await this.present([(await this.orderModel.findById(order._id).exec())!]);
    return { outcome, order: fresh };
  }

  private searchFilter(term: string): FilterQuery<Order> {
    if (/^SLT-[2-9A-HJ-NP-Z]{10}(-\d+)?$/i.test(term)) {
      const upper = term.toUpperCase();
      return { $or: [{ reference: upper.replace(/-\d+$/, '') }, { paymentReference: upper }] };
    }
    if (term.includes('@')) return { 'buyer.email': normalizeEmail(term) };
    const phone = normalizePhone(term);
    if (phone) return { 'buyer.phone': phone };
    // Anything else: treat as a payment reference (exact).
    return { paymentReference: term };
  }

  private async present(orders: OrderDocument[]): Promise<AdminOrderDto[]> {
    if (orders.length === 0) return [];
    const ids = orders.map((o) => o._id);
    const [events, payments, issued] = await Promise.all([
      this.eventModel.find({ _id: { $in: orders.map((o) => o.eventId) } }, { title: 1 }).lean().exec(),
      this.paymentModel.find({ reference: { $in: orders.map((o) => o.paymentReference).filter(Boolean) } }, { reference: 1, channel: 1 }).lean().exec(),
      this.ticketModel.aggregate<{ _id: Types.ObjectId; n: number }>([{ $match: { orderId: { $in: ids } } }, { $group: { _id: '$orderId', n: { $sum: 1 } } }]).exec(),
    ]);
    const titles = new Map(events.map((e) => [String(e._id), e.title]));
    const channels = new Map(payments.map((p) => [p.reference, p.channel ?? null]));
    const issuedBy = new Map(issued.map((t) => [String(t._id), t.n]));
    return orders.map((o) => {
      const stuck = !!o.providerPaidAt && UNPAID_STATUSES.includes(o.status) && !AUTO_REFUND_REASONS.includes(o.failureReason ?? '');
      return {
        id: o.id,
        orderReference: o.reference,
        paymentReference: o.paymentReference ?? null,
        eventTitle: titles.get(String(o.eventId)) ?? null,
        buyerEmail: o.buyer.email,
        channel: o.paymentReference ? (channels.get(o.paymentReference) ?? null) : null,
        amountMinor: o.totalMinor,
        feeMinor: o.feeMinor,
        ticketCount: o.ticketCount,
        ticketsIssued: issuedBy.get(o.id as string) ?? 0,
        status: stuck ? STUCK_NO_TICKET : o.status,
        ticketSubtotalMinor: o.subtotalMinor,
        slottyFeeMinor: o.feeMinor,
        processingFeeMinor: o.processingFeeMinor ?? 0,
        paystackFeeMinor: o.paystackFeeMinor ?? null,
        grossChargedMinor: o.totalMinor,
        hostNetAllocationMinor: o.hostNetMinor,
        settlementMode: o.settlementMode ?? 'ESCROW',
        directSettledMinor: o.directSettledMinor ?? 0,
        refundedMinor: o.refundedMinor,
        failureReason: o.failureReason ?? null,
        providerPaidAt: o.providerPaidAt ?? null,
        createdAt: o.createdAt,
      };
    });
  }
}

@ApiTags('Admin - Finance')
@Controller('admin/orders')
export class AdminOrdersController {
  constructor(private readonly orders: AdminOrdersService) {}

  @AdminPermissions(Permission.OrdersManage)
  @Get()
  @ApiOperation({
    summary: 'Orders, with a filter for stuck payments (charged, no tickets)',
    description: 'Newest first. `search` is an exact match on order reference, payment reference, buyer email or phone.',
  })
  @ApiEnvelope(AdminOrderDto, { paginated: true })
  list(@Query() query: AdminOrderQueryDto): Promise<ApiResult<AdminOrderDto[]>> {
    return this.orders.list(query);
  }

  @AdminPermissions(Permission.OrdersManage)
  @Post(':orderId/reconcile')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Re-verify an order with Paystack and issue missing tickets',
    description:
      'Checks each payment attempt with Paystack. If one was paid, tickets are issued and the confirmation (QR) email is sent; ' +
      'if tickets can no longer be issued, an automatic refund is queued. Safe to repeat. Audit-logged with the note.',
  })
  @ApiEnvelope(ReconcileResultDto)
  @ApiErrors(HttpStatus.NOT_FOUND)
  reconcile(@CurrentUser() user: AuthUser, @Param('orderId', ParseObjectIdPipe) orderId: string, @Body() dto: AdminNoteDto): Promise<ReconcileResultDto> {
    return this.orders.reconcile(orderId, user, dto.note);
  }
}

