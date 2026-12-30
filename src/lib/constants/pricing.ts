// Slotty Pricing Rules: Free for free events, 5% commission for paid tickets
export const PLATFORM_FEE_PERCENTAGE = 0.05; // 5%
export const PLATFORM_FLAT_FEE = 0; // ₦0 per paid ticket

export function calculateServiceFee(amount: number, totalTicketCount: number): number {
  if (amount === 0 || totalTicketCount === 0) return 0;
  return Math.round(amount * PLATFORM_FEE_PERCENTAGE + totalTicketCount * PLATFORM_FLAT_FEE);
}