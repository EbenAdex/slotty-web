import { FeeBearer } from '../enums';

/**
 * All money is held as integer minor units (kobo for NGN). Floating point is
 * never used for amounts. Percentages are basis points (1 bps = 0.01%).
 */
export const DEFAULT_CURRENCY = 'NGN';

export interface FeeRule {
  /** Slotty's commission on paid tickets, in basis points (500 = 5%). */
  percentBps: number;
  flatMinorPerPaidTicket: number;
  /** Flat fee charged per free ticket. 0 means free events are free. */
  flatMinorPerFreeTicket: number;
  /**
   * If true, the buyer also pays Paystack's processing fee (added on top,
   * grossed up so that after Paystack's cut the order still covers ticket
   * prices and Slotty's fee). If false, it comes out of the host's share.
   */
  buyerPaysProcessingFee: boolean;
}

export interface OrderLineForFees {
  unitPriceMinor: number;
  quantity: number;
}

export interface FeeBreakdown {
  /** Sum of ticket prices. */
  subtotalMinor: number;
  /** Slotty's fee for the whole order. */
  feeMinor: number;
  /** Paystack's processing fee charged to the buyer (estimate at local card rates); 0 if the host absorbs it. */
  processingFeeMinor: number;
  /** What the buyer pays. */
  totalMinor: number;
  /** What the host earns before refunds. */
  hostNetMinor: number;
  feeBearer: FeeBearer;
}

/**
 * Computes the order total from trusted server-side prices.
 * Fee = round(subtotal of paid tickets * bps / 10000) + flat * paidTickets + freeFlat * freeTickets.
 * Rounding is half-up on the percentage part only, so totals are reproducible.
 */
export function calculateOrderFees(lines: OrderLineForFees[], rule: FeeRule, feeBearer: FeeBearer): FeeBreakdown {
  let subtotalMinor = 0;
  let paidSubtotal = 0;
  let paidTickets = 0;
  let freeTickets = 0;
  for (const line of lines) {
    if (!Number.isInteger(line.unitPriceMinor) || !Number.isInteger(line.quantity)) {
      throw new Error('Fee calculation requires integer minor units and quantities');
    }
    const lineTotal = line.unitPriceMinor * line.quantity;
    subtotalMinor += lineTotal;
    if (line.unitPriceMinor > 0) {
      paidSubtotal += lineTotal;
      paidTickets += line.quantity;
    } else {
      freeTickets += line.quantity;
    }
  }
  const percentagePart = Math.round((paidSubtotal * rule.percentBps) / 10_000);
  const feeMinor =
    (paidTickets > 0 ? percentagePart + rule.flatMinorPerPaidTicket * paidTickets : 0) +
    rule.flatMinorPerFreeTicket * freeTickets;

  const beforeProcessing = feeBearer === FeeBearer.Buyer ? subtotalMinor + feeMinor : subtotalMinor;
  const processingFeeMinor = rule.buyerPaysProcessingFee ? grossUpPaystackFeeMinor(beforeProcessing) : 0;
  // Before payment, hostNetMinor is the estimate: ticket prices less Slotty's
  // fee when the host bears it. At payment it is recomputed from the fee
  // Paystack actually charged.
  const hostNetMinor = feeBearer === FeeBearer.Buyer ? subtotalMinor : subtotalMinor - feeMinor;
  return { subtotalMinor, feeMinor, processingFeeMinor, totalMinor: beforeProcessing + processingFeeMinor, hostNetMinor, feeBearer };
}

/**
 * The processing fee to add on top of `amountMinor` so that, after Paystack
 * takes its local card fee from the grossed-up total, `amountMinor` remains:
 * the smallest T with T - fee(T) >= amount, where fee(T) is
 * 1.5% + ₦100 (₦100 waived under ₦2,500), capped at ₦2,000.
 */
export function grossUpPaystackFeeMinor(amountMinor: number): number {
  if (amountMinor <= 0) return 0;
  // Start from the closed form and step up past rounding edges.
  let total = Math.ceil(((amountMinor + 10_000) * 10_000) / 9_850);
  if (Math.ceil((amountMinor * 10_000) / 9_850) < 250_000) total = Math.ceil((amountMinor * 10_000) / 9_850);
  total = Math.min(total, amountMinor + 200_000);
  while (total - estimatePaystackFeeMinor(total) < amountMinor) total += 1;
  // Never charge more than needed (e.g. just under the ₦2,500 threshold).
  while (total - 1 - estimatePaystackFeeMinor(total - 1) >= amountMinor) total -= 1;
  return total - amountMinor;
}

/**
 * Fallback estimate of Paystack's local-card fee, used only when verification
 * does not report the actual fee: 1.5% + ₦100, with the ₦100 waived under
 * ₦2,500 and the total capped at ₦2,000. The real fee (data.fees) is always
 * preferred: it also covers international cards and other channels.
 */
export function estimatePaystackFeeMinor(amountMinor: number): number {
  if (amountMinor <= 0) return 0;
  const percent = Math.round((amountMinor * 150) / 10_000);
  const flat = amountMinor >= 250_000 ? 10_000 : 0;
  return Math.min(percent + flat, 200_000);
}

export function formatNaira(minor: number): string {
  return `₦${(minor / 100).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
