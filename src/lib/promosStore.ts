export type DiscountType = "PERCENTAGE" | "FLAT";

export interface PromoCode {
  id: string;
  code: string;
  eventId: string;
  eventTitle: string;
  discountType: DiscountType;
  discountValue: number; // e.g., 15 for 15% or 2000 for ₦2,000 off
  maxUses: number;
  usedCount: number;
  minOrderAmount: number;
  expiresAt: string;
  isActive: boolean;
  createdAt: string;
}

const INITIAL_PROMOS: PromoCode[] = [
  {
    id: "prm-01",
    code: "DETTY15",
    eventId: "evt-001",
    eventTitle: "Detty December Wave: Lagos Live",
    discountType: "PERCENTAGE",
    discountValue: 15,
    maxUses: 100,
    usedCount: 42,
    minOrderAmount: 10000,
    expiresAt: "2026-12-25T23:59:59Z",
    isActive: true,
    createdAt: "2026-01-15T00:00:00Z",
  },
  {
    id: "prm-02",
    code: "EARLYBIRD2000",
    eventId: "evt-002",
    eventTitle: "TechX Summit West Africa",
    discountType: "FLAT",
    discountValue: 2000,
    maxUses: 50,
    usedCount: 50, // Exhausted
    minOrderAmount: 15000,
    expiresAt: "2026-11-01T00:00:00Z",
    isActive: false,
    createdAt: "2026-02-01T00:00:00Z",
  },
  {
    id: "prm-03",
    code: "SLOTTYVIP20",
    eventId: "evt-001",
    eventTitle: "Detty December Wave: Lagos Live",
    discountType: "PERCENTAGE",
    discountValue: 20,
    maxUses: 25,
    usedCount: 8,
    minOrderAmount: 30000,
    expiresAt: "2026-12-20T18:00:00Z",
    isActive: true,
    createdAt: "2026-02-15T00:00:00Z",
  },
];

declare global {
  var __SLOTTY_PROMOS__: PromoCode[] | undefined;
}

if (!globalThis.__SLOTTY_PROMOS__) {
  globalThis.__SLOTTY_PROMOS__ = INITIAL_PROMOS;
}

export const MOCK_PROMOS = globalThis.__SLOTTY_PROMOS__;