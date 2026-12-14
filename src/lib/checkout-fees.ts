export type FeeBearer = "HOST" | "BUYER";

export interface FeeRule {
  /** Slotty's commission on paid tickets in basis points (500 = 5%). */
  percentBps: number;
  flatMinorPerPaidTicket: number;
  flatMinorPerFreeTicket: number;
  buyerPaysProcessingFee: boolean;
  feeBearer: FeeBearer;
}

export interface OrderLineForFees {
  unitPriceMinor: number;
  quantity: number;
}

export interface FeeBreakdown {
  subtotalMinor: number;
  feeMinor: number;
  processingFeeMinor: number;
  totalMinor: number;
  hostNetMinor: number;
  feeBearer: FeeBearer;
}

export interface CheckoutFeeBreakdown {
  label: string;
  subtotalMinor: number;
  serviceFeeMinor: number;
  slottyFeeMinor: number;
  processingFeeMinor: number;
  feeBearer: FeeBearer;
  hostNetMinor: number;
  totalMinor: number;
}

export const DEFAULT_FEE_RULE: FeeRule = {
  percentBps: 500, // 5% host commission
  flatMinorPerPaidTicket: 0,
  flatMinorPerFreeTicket: 0,
  buyerPaysProcessingFee: true,
  feeBearer: "HOST",
};

/** Paystack local card fee estimate: 1.5% + ₦100 (₦100 waived under ₦2,500), capped at ₦2,000. */
export function estimatePaystackFeeMinor(amountMinor: number): number {
  if (!Number.isFinite(amountMinor) || amountMinor <= 0) return 0;
  const percent = Math.round((amountMinor * 150) / 10_000);
  const flat = amountMinor >= 250_000 ? 10_000 : 0;
  return Math.min(percent + flat, 200_000);
}

/** Gross-up fee added on top of `amountMinor` so `amountMinor` remains after Paystack's cut. */
export function grossUpPaystackFeeMinor(amountMinor: number): number {
  if (!Number.isFinite(amountMinor) || amountMinor <= 0) return 0;
  let total = Math.ceil(((amountMinor + 10_000) * 10_000) / 9_850);
  if (Math.ceil((amountMinor * 10_000) / 9_850) < 250_000) {
    total = Math.ceil((amountMinor * 10_000) / 9_850);
  }
  total = Math.min(total, amountMinor + 200_000);
  while (total - estimatePaystackFeeMinor(total) < amountMinor) total += 1;
  while (total - 1 - estimatePaystackFeeMinor(total - 1) >= amountMinor) total -= 1;
  return total - amountMinor;
}

export function calculateOrderFees(
  lines: OrderLineForFees[],
  rule: FeeRule = DEFAULT_FEE_RULE
): FeeBreakdown {
  let subtotalMinor = 0;
  let paidSubtotal = 0;
  let paidTickets = 0;
  let freeTickets = 0;

  for (const line of lines) {
    const qty = Math.max(0, Math.round(line.quantity));
    const price = Math.max(0, Math.round(line.unitPriceMinor));
    const lineTotal = price * qty;
    subtotalMinor += lineTotal;
    if (price > 0) {
      paidSubtotal += lineTotal;
      paidTickets += qty;
    } else {
      freeTickets += qty;
    }
  }

  const percentagePart = Math.round((paidSubtotal * rule.percentBps) / 10_000);
  const feeMinor =
    (paidTickets > 0 ? percentagePart + rule.flatMinorPerPaidTicket * paidTickets : 0) +
    rule.flatMinorPerFreeTicket * freeTickets;

  const beforeProcessing =
    rule.feeBearer === "BUYER" ? subtotalMinor + feeMinor : subtotalMinor;
  const processingFeeMinor = rule.buyerPaysProcessingFee
    ? grossUpPaystackFeeMinor(beforeProcessing)
    : 0;
  const hostNetMinor =
    rule.feeBearer === "BUYER" ? subtotalMinor : Math.max(0, subtotalMinor - feeMinor);

  return {
    subtotalMinor,
    feeMinor,
    processingFeeMinor,
    totalMinor: beforeProcessing + processingFeeMinor,
    hostNetMinor,
    feeBearer: rule.feeBearer,
  };
}

export function calculateServiceFee(
  subtotalMinor: number,
  paidTicketCount = 1,
  ruleOverride?: Partial<FeeRule>
): CheckoutFeeBreakdown {
  const rule: FeeRule = { ...DEFAULT_FEE_RULE, ...ruleOverride };
  if (!Number.isFinite(subtotalMinor) || subtotalMinor <= 0 || paidTicketCount <= 0) {
    return {
      label: "Processing Fee",
      subtotalMinor: 0,
      serviceFeeMinor: 0,
      slottyFeeMinor: 0,
      processingFeeMinor: 0,
      feeBearer: rule.feeBearer,
      hostNetMinor: 0,
      totalMinor: 0,
    };
  }

  const unitPriceMinor = Math.floor(subtotalMinor / paidTicketCount);
  const remainder = subtotalMinor - unitPriceMinor * paidTicketCount;
  const lines: OrderLineForFees[] =
    remainder > 0 && paidTicketCount > 1
      ? [
          { unitPriceMinor, quantity: paidTicketCount - 1 },
          { unitPriceMinor: unitPriceMinor + remainder, quantity: 1 },
        ]
      : [{ unitPriceMinor: subtotalMinor, quantity: 1 }];

  const breakdown = calculateOrderFees(lines, rule);
  const buyerFacingFeeMinor = breakdown.totalMinor - breakdown.subtotalMinor;

  return {
    label: rule.feeBearer === "HOST" ? "Processing Fee" : "Service & Processing Fee",
    subtotalMinor: breakdown.subtotalMinor,
    serviceFeeMinor: buyerFacingFeeMinor,
    slottyFeeMinor: breakdown.feeMinor,
    processingFeeMinor: breakdown.processingFeeMinor,
    feeBearer: breakdown.feeBearer,
    hostNetMinor: breakdown.hostNetMinor,
    totalMinor: breakdown.totalMinor,
  };
}