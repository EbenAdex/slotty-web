import { RefundPolicyType } from '../../common/enums';
import { formatLagosDate } from '../notifications/templates';
import { OrderResponseDto } from './dto/order.dto';
import { OrderDocument } from './schemas/order.schema';

export function toOrderResponse(order: OrderDocument, eventTitle?: string): OrderResponseDto {
  const policy = order.refundPolicy ?? { type: RefundPolicyType.NoRefunds };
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
    feeBearer: order.feeBearer,
    currency: order.currency,
    ticketCount: order.ticketCount,
    refundedMinor: order.refundedMinor,
    expiresAt: order.expiresAt,
    paidAt: order.paidAt,
    failureReason: order.failureReason,
    settlementMode: order.settlementMode ?? null,
    refundPolicy: {
      type: policy.type,
      refundDeadline: policy.refundDeadline ?? null,
      summary:
        policy.type === RefundPolicyType.NoRefunds
          ? 'No refunds'
          : policy.type === RefundPolicyType.FullRefund
            ? 'Full refunds until the event starts'
            : `Refunds available until ${formatLagosDate(policy.refundDeadline)}`,
    },
    createdAt: order.createdAt,
  };
}
