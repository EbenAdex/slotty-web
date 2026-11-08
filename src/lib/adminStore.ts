export type VibeCheckStatus = "UNSUBMITTED" | "PENDING_REVIEW" | "APPROVED" | "REJECTED";

export interface RegisteredUser {
  id: string;
  email: string;
  fullName: string;
  role: "USER" | "ADMIN";
  vibeCheckStatus: VibeCheckStatus;
  isKycVerified: boolean;
  isSuspended: boolean;
  eventsCreated: number;
  ticketsPurchased: number;
  totalSpent: number;
  registeredAt: string;
  vibeCheckSubmittedAt?: string;
  ndpaUserCounterId: number;
}

export interface PlatformMetrics {
  totalRegisteredUsers: number;
  ndpaAnonymousVisitorCount: number;
  totalGrossSales: number;
  totalSlottyRevenue: number;
  totalEventsPublished: number;
  pendingVibeChecksCount: number;
  pendingCapacityExpansions: number;
}

const INITIAL_USERS: RegisteredUser[] = [
  {
    id: "usr-001",
    email: "alex@example.com",
    fullName: "Alex Promoter",
    role: "USER",
    vibeCheckStatus: "APPROVED",
    isKycVerified: true,
    isSuspended: false,
    eventsCreated: 4,
    ticketsPurchased: 12,
    totalSpent: 145000,
    registeredAt: "2026-01-05T09:12:00Z",
    vibeCheckSubmittedAt: "2026-01-06T10:00:00Z",
    ndpaUserCounterId: 1001,
  },
  {
    id: "usr-002",
    email: "tobi@slotty.africa",
    fullName: "Tobi Adebayo",
    role: "USER",
    vibeCheckStatus: "PENDING_REVIEW", // Pending Vibe Check
    isKycVerified: false,
    isSuspended: false,
    eventsCreated: 1,
    ticketsPurchased: 4,
    totalSpent: 50000,
    registeredAt: "2026-01-10T14:30:00Z",
    vibeCheckSubmittedAt: "2026-03-01T08:15:00Z",
    ndpaUserCounterId: 1002,
  },
  {
    id: "usr-003",
    email: "chidi.attendee@gmail.com",
    fullName: "Chidi Okeke",
    role: "USER",
    vibeCheckStatus: "UNSUBMITTED",
    isKycVerified: false,
    isSuspended: false,
    eventsCreated: 0,
    ticketsPurchased: 2,
    totalSpent: 20000,
    registeredAt: "2026-02-01T11:20:00Z",
    ndpaUserCounterId: 1003,
  },
  {
    id: "usr-004",
    email: "emeka.promos@gmail.com",
    fullName: "Emeka Event Promos",
    role: "USER",
    vibeCheckStatus: "PENDING_REVIEW", // Pending Vibe Check
    isKycVerified: false,
    isSuspended: false,
    eventsCreated: 0,
    ticketsPurchased: 0,
    totalSpent: 0,
    registeredAt: "2026-03-02T10:00:00Z",
    vibeCheckSubmittedAt: "2026-03-02T11:30:00Z",
    ndpaUserCounterId: 1004,
  },
];

declare global {
  var __SLOTTY_ADMIN_USERS__: RegisteredUser[] | undefined;
  var __SLOTTY_VISITOR_COUNT__: number | undefined;
}

// Force re-initialization if old memory array doesn't have vibeCheckStatus set to PENDING_REVIEW
if (!globalThis.__SLOTTY_ADMIN_USERS__ || globalThis.__SLOTTY_ADMIN_USERS__[1]?.vibeCheckStatus !== "PENDING_REVIEW") {
  globalThis.__SLOTTY_ADMIN_USERS__ = INITIAL_USERS;
}

if (!globalThis.__SLOTTY_VISITOR_COUNT__) {
  globalThis.__SLOTTY_VISITOR_COUNT__ = 14820;
}

export const MOCK_ADMIN_USERS = globalThis.__SLOTTY_ADMIN_USERS__;

export function getPlatformMetrics(): PlatformMetrics {
  const users = globalThis.__SLOTTY_ADMIN_USERS__!;
  const visitorCount = globalThis.__SLOTTY_VISITOR_COUNT__!;
  const pendingVibeChecks = users.filter((u) => u.vibeCheckStatus === "PENDING_REVIEW").length;

  return {
    totalRegisteredUsers: users.length,
    ndpaAnonymousVisitorCount: visitorCount,
    totalGrossSales: 43250000,
    totalSlottyRevenue: 316250,
    totalEventsPublished: 6,
    pendingVibeChecksCount: pendingVibeChecks,
    pendingCapacityExpansions: 2,
  };
}