import { Body, Controller, Get, Global, Headers, HttpCode, HttpStatus, Injectable, Module, Param, Post, Query } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { FilterQuery, Model, Types } from 'mongoose';
import { ApiEnvelope, ApiErrors } from '../../common/decorators/api-envelope.decorator';
import { Authenticated, CurrentUser, MaybeCurrentUser, OptionalAuth, Public } from '../../common/decorators/auth.decorators';
import { ApiResult, PaginationMeta } from '../../common/dto/api-response';
import { buildPaginationMeta } from '../../common/dto/pagination.dto';
import { OrderStatus } from '../../common/enums';
import { AppException, ErrorCode } from '../../common/exceptions/app.exception';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { Event } from '../events/schemas/event.schema';
import { AdminOrdersController, AdminOrdersService } from './admin-orders';
import { CheckoutService } from './checkout.service';
import { CheckoutDto, CheckoutResponseDto, MyOrdersQueryDto, OrderResponseDto, OrderStatusDto, PaymentInstructionsDto } from './dto/order.dto';
import { OrderExpiryService } from './order-expiry.service';
import { OrderFulfillmentService } from './order-fulfillment.service';
import { OrderNotificationsService } from './order-notifications.service';
import { toOrderResponse } from './order.presenter';
import { Order, OrderDocument } from './schemas/order.schema';

const REFERENCE_RE = /^SLT-[2-9A-HJ-NP-Z]{10}$/;

@Injectable()
export class OrdersService {
  constructor(
    @InjectModel(Order.name) private readonly orderModel: Model<Order>,
    @InjectModel(Event.name) private readonly eventModel: Model<Event>,
  ) {}

  async getByReference(reference: string): Promise<OrderDocument> {
    if (!REFERENCE_RE.test(reference)) throw AppException.notFound('Order');
    const order = await this.orderModel.findOne({ reference }).exec();
    if (!order) throw AppException.notFound('Order');
    return order;
  }

  async getMine(userId: string, reference: string): Promise<OrderDocument> {
    const order = await this.getByReference(reference);
    if (String(order.userId) !== userId) throw AppException.notFound('Order');
    return order;
  }

  async listMine(userId: string, query: MyOrdersQueryDto): Promise<{ items: OrderResponseDto[]; meta: PaginationMeta }> {
    const filter: FilterQuery<Order> = { userId: new Types.ObjectId(userId), ...(query.status ? { status: query.status } : {}) };
    const [orders, total] = await Promise.all([
      this.orderModel.find(filter).sort({ createdAt: query.order === 'asc' ? 1 : -1 }).skip(query.skip).limit(query.limit).exec(),
      this.orderModel.countDocuments(filter),
    ]);
    return { items: await this.present(orders), meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  async present(orders: OrderDocument[]): Promise<OrderResponseDto[]> {
    const events = await this.eventModel.find({ _id: { $in: orders.map((o) => o.eventId) } }, { title: 1 }).lean().exec();
    const titles = new Map(events.map((e) => [String(e._id), e.title]));
    return orders.map((o) => toOrderResponse(o, titles.get(String(o.eventId))));
  }

  async eventTitle(order: OrderDocument): Promise<string | undefined> {
    return (await this.eventModel.findById(order.eventId, { title: 1 }).lean().exec())?.title;
  }
}

@ApiTags('Checkout & Orders')
@Controller()
export class OrdersController {
  constructor(
    private readonly checkout: CheckoutService,
    private readonly orders: OrdersService,
    private readonly fulfillment: OrderFulfillmentService,
    private readonly expiry: OrderExpiryService,
  ) {}

  @OptionalAuth()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('checkout')
  @ApiOperation({
    summary: 'Start checkout (guests welcome)',
    description:
      'Reserves tickets for the checkout hold time (admin setting, default 10 minutes; see order.expiresAt) and returns Paystack payment instructions. ' +
      'Free orders are confirmed immediately. ' +
      'Prices and fees are computed on the server. Send an Idempotency-Key header so retries never create duplicate orders. ' +
      "The buyer pays the ticket price plus Slotty's 3.5% service fee. The payment settles to Slotty; the host allocation " +
      "(ticket price - Paystack's fee) is held in escrow for the event and paid out after it ends.",
  })
  @ApiHeader({ name: 'Idempotency-Key', required: false, description: '8-100 chars; reuse the same key when retrying the same checkout' })
  @ApiEnvelope(CheckoutResponseDto, { status: HttpStatus.CREATED })
  @ApiErrors(HttpStatus.BAD_REQUEST, HttpStatus.CONFLICT, HttpStatus.UNPROCESSABLE_ENTITY, HttpStatus.TOO_MANY_REQUESTS)
  async startCheckout(
    @Body() dto: CheckoutDto,
    @MaybeCurrentUser() user: AuthUser | undefined,
    @Headers('idempotency-key') idempotencyKey?: string,
  ): Promise<ApiResult<CheckoutResponseDto>> {
    const result = await this.checkout.checkout(dto, user, idempotencyKey);
    const holdMinutes = result.order.expiresAt ? Math.max(1, Math.round((new Date(result.order.expiresAt).getTime() - Date.now()) / 60_000)) : 0;
    return new ApiResult(result, result.payment ? `Tickets reserved for ${holdMinutes} minutes. Complete payment to confirm.` : 'Registration confirmed');
  }

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Get('orders/:reference/status')
  @ApiOperation({
    summary: 'Order status (for the payment return page)',
    description:
      'Poll this from /checkout/complete. While the order is still PENDING, AWAITING_PAYMENT or EXPIRED, the server verifies the ' +
      'payment directly with Paystack (GET /transaction/verify/:reference) as a fallback to the webhook, and issues tickets ' +
      '(and the QR email) if it was paid. Returns no personal data.',
  })
  @ApiEnvelope(OrderStatusDto)
  @ApiErrors(HttpStatus.NOT_FOUND)
  async status(@Param('reference') reference: string): Promise<OrderStatusDto> {
    let order = await this.orders.getByReference(reference);
    // Webhook fallback: verify with Paystack directly while the order is still unpaid.
    if ((await this.fulfillment.verifyUnpaidOrder(order)) !== null) {
      order = await this.orders.getByReference(reference);
    }
    return { reference: order.reference, status: order.status, ticketCount: order.ticketCount, expiresAt: order.expiresAt, eventTitle: await this.orders.eventTitle(order) };
  }

  @Authenticated()
  @Get('orders')
  @ApiOperation({ summary: 'My order history' })
  @ApiEnvelope(OrderResponseDto, { paginated: true })
  async list(@CurrentUser() user: AuthUser, @Query() query: MyOrdersQueryDto): Promise<ApiResult<OrderResponseDto[]>> {
    const { items, meta } = await this.orders.listMine(user.id, query);
    return ApiResult.paginated(items, meta);
  }

  @Authenticated()
  @Get('orders/:reference')
  @ApiOperation({ summary: 'Order receipt' })
  @ApiEnvelope(OrderResponseDto)
  @ApiErrors(HttpStatus.NOT_FOUND)
  async get(@CurrentUser() user: AuthUser, @Param('reference') reference: string): Promise<OrderResponseDto> {
    const order = await this.orders.getMine(user.id, reference);
    return toOrderResponse(order, await this.orders.eventTitle(order));
  }

  @OptionalAuth()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('orders/:reference/pay')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get payment instructions again for an unpaid order' })
  @ApiEnvelope(PaymentInstructionsDto)
  @ApiErrors(HttpStatus.NOT_FOUND, HttpStatus.UNPROCESSABLE_ENTITY)
  async pay(@Param('reference') reference: string, @MaybeCurrentUser() user: AuthUser | undefined): Promise<PaymentInstructionsDto> {
    const order = await this.orders.getByReference(reference);
    // Guests hold the unguessable reference; signed-in users may only resume their own orders.
    if (user && String(order.userId) !== user.id) throw AppException.notFound('Order');
    return this.checkout.resumePayment(order);
  }

  @Authenticated()
  @Post('orders/:reference/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel an unpaid order and release its tickets' })
  @ApiEnvelope(null)
  @ApiErrors(HttpStatus.NOT_FOUND, HttpStatus.UNPROCESSABLE_ENTITY)
  async cancel(@CurrentUser() user: AuthUser, @Param('reference') reference: string): Promise<ApiResult<null>> {
    const order = await this.orders.getMine(user.id, reference);
    if (order.status !== OrderStatus.AwaitingPayment) throw AppException.unprocessable(ErrorCode.OrderNotPayable, 'Only unpaid orders can be cancelled');
    await this.expiry.cancelByBuyer(order._id);
    return new ApiResult(null, 'Order cancelled');
  }
}

@Global()
@Module({
  controllers: [OrdersController, AdminOrdersController],
  providers: [OrdersService, AdminOrdersService, CheckoutService, OrderFulfillmentService, OrderExpiryService, OrderNotificationsService],
  exports: [OrdersService, OrderFulfillmentService, OrderExpiryService, OrderNotificationsService],
})
export class OrdersModule {}
