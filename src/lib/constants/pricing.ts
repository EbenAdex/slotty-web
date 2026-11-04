// Slotty Pricing Rules: Free for free events, 3.5% + ₦100 fee for paid tickets
export const PLATFORM_FEE_PERCENTAGE = 0.035; // 3.5%
export const PLATFORM_FLAT_FEE = 100; // ₦100 per paid ticket

export function calculateServiceFee(subtotal: number, totalTicketCount: number): number {
  if (subtotal === 0 || totalTicketCount === 0) return 0;
  return Math.round(subtotal * PLATFORM_FEE_PERCENTAGE + totalTicketCount * PLATFORM_FLAT_FEE);
}