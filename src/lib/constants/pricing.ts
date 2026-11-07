// Slotty Pricing Rules: Free for free events, 3.5% + ₦100 fee for paid tickets
export const PLATFORM_FEE_PERCENTAGE = 0.005; // 0.5%
export const PLATFORM_FLAT_FEE = 50; // ₦50 per paid ticket

export function calculateServiceFee(amount: number, totalTicketCount: number): number {
  if (amount === 0 || totalTicketCount === 0) return 0;
  return Math.round(amount * PLATFORM_FEE_PERCENTAGE + totalTicketCount * PLATFORM_FLAT_FEE);
}