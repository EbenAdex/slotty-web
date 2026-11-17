import { FeeBearer } from '../enums';

/**
 * All money is held as integer minor units (kobo for NGN). Floating point is
 * never used for amounts. Percentages are basis points (1 bps = 0.01%).
 */
export const DEFAULT_CURRENCY = 'NGN';

export interface FeeRule {
  percentBps: number;
  flatMinorPerPaidTicket: number;
  /** Flat fee charged per free ticket. 0 means free events are free. */
  flatMinorPerFreeTicket: number;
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

  if (feeBearer === FeeBearer.Buyer) {
    return { subtotalMinor, feeMinor, totalMinor: subtotalMinor + feeMinor, hostNetMinor: subtotalMinor, feeBearer };
  }
  // Host absorbs the fee. The host can never go negative on an order: a free
  // ticket fee on a host-absorbed free event is still owed and is netted
  // against future earnings via the balance calculation.
  return { subtotalMinor, feeMinor, totalMinor: subtotalMinor, hostNetMinor: subtotalMinor - feeMinor, feeBearer };
}

export function formatNaira(minor: number): string {
  return `₦${(minor / 100).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
