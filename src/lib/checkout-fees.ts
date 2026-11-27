export interface CheckoutFeeBreakdown {
  label: string;
  subtotalMinor: number;
  serviceFeeMinor: number;
  totalMinor: number;
}

const SERVICE_FEE_BPS = 250; // 2.5% (250 basis points)
const FLAT_MINOR_PER_PAID_TICKET = 10_000; // ₦100 per paid ticket in kobo

export function calculateServiceFee(
  subtotalMinor: number,
  paidTicketCount = 1
): CheckoutFeeBreakdown {
  if (!Number.isFinite(subtotalMinor) || subtotalMinor <= 0 || paidTicketCount <= 0) {
    return {
      label: "Service Fee",
      subtotalMinor: 0,
      serviceFeeMinor: 0,
      totalMinor: 0,
    };
  }

  const percentagePart = Math.round((subtotalMinor * SERVICE_FEE_BPS) / 10_000);
  const serviceFeeMinor = percentagePart + FLAT_MINOR_PER_PAID_TICKET * paidTicketCount;

  return {
    label: "Service Fee",
    subtotalMinor,
    serviceFeeMinor,
    totalMinor: subtotalMinor + serviceFeeMinor,
  };
}