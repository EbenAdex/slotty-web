export interface CapacityRequest {
  id: string;
  eventId: string;
  eventTitle: string;
  hostName: string;
  currentCapacity: number;
  requestedIncrease: number;
  proposedTotal: number;
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  submittedAt: string;
  reviewedAt?: string;
}

const INITIAL_REQUESTS: CapacityRequest[] = [
  {
    id: "req-101",
    eventId: "evt-001",
    eventTitle: "Detty December Wave: Lagos Live",
    hostName: "Slotty Live Events",
    currentCapacity: 5000,
    requestedIncrease: 500,
    proposedTotal: 5500,
    reason: "High demand from ticket waitlist. Eko Hotel Grand Ballroom expansion approved by safety marshal.",
    status: "PENDING",
    submittedAt: new Date(Date.now() - 3600000 * 4).toISOString(),
  },
  {
    id: "req-102",
    eventId: "evt-002",
    eventTitle: "TechX Summit West Africa",
    hostName: "TechX Global",
    currentCapacity: 1500,
    requestedIncrease: 250,
    proposedTotal: 1750,
    reason: "Added overflow hall B at Landmark Centre with extra seating.",
    status: "PENDING",
    submittedAt: new Date(Date.now() - 3600000 * 12).toISOString(),
  },
];

declare global {
  var __SLOTTY_EXPANSIONS__: CapacityRequest[] | undefined;
}

if (!globalThis.__SLOTTY_EXPANSIONS__) {
  globalThis.__SLOTTY_EXPANSIONS__ = INITIAL_REQUESTS;
}

export const MOCK_EXPANSIONS = globalThis.__SLOTTY_EXPANSIONS__;