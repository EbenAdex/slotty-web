import { describeRefundPolicy } from '../events/refund-policy.util';
import { OrderResponseDto } from './dto/order.dto';
import { OrderDocument } from './schemas/order.schema';

export function toOrderResponse(order: OrderDocument, eventTitle?: string): OrderResponseDto {
  return {
    reference: order.reference,
    status: order.status,
    eventId: String(order.eventId),
    eventTitle,
    items: order.items.map((i) => ({
      ticketTypeId: String(i.ticketTypeId),
      name: i.name,
      unitPriceMinor: i.unitPriceMinor,
      quantity: i.quantity,
      lineTotalMinor: i.unitPriceMinor * i.quantity,
    })),
    buyerName: order.buyer.name,
    buyerEmail: order.buyer.email,
    subtotalMinor: order.subtotalMinor,
    feeMinor: order.feeMinor,
    totalMinor: order.totalMinor,
    ticketSubtotalMinor: order.subtotalMinor,
    slottyFeeMinor: order.feeMinor,
    processingFeeMinor: order.processingFeeMinor ?? 0,
    grossChargedMinor: order.totalMinor,
    feeBearer: order.feeBearer,
    directorDiscount:
      order.directorCode && order.standardFeeMinor != null
        ? { code: order.directorCode, originalFeeMinor: order.standardFeeMinor, discountedFeeMinor: order.feeMinor, savingsMinor: Math.max(0, order.standardFeeMinor - order.feeMinor) }
        : null,
    currency: order.currency,
    ticketCount: order.ticketCount,
    refundedMinor: order.refundedMinor,
    expiresAt: order.expiresAt,
    paidAt: order.paidAt,
    failureReason: order.failureReason,
    refundPolicy: describeRefundPolicy(order.refundPolicy),
    createdAt: order.createdAt,
  };
}
