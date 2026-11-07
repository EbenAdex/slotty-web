export type OrgRole = "OWNER" | "ADMIN" | "EVENT_MANAGER" | "GATE_SCANNER" | "FINANCE";

export interface OrgMember {
  id: string;
  userId: string;
  email: string;
  fullName: string;
  role: OrgRole;
  joinedAt: string;
}

export interface PendingInvite {
  id: string;
  email: string;
  role: OrgRole;
  invitedBy: string;
  invitedAt: string;
  token: string;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  logoUrl?: string;
  members: OrgMember[];
  invites: PendingInvite[];
  createdAt: string;
}

const INITIAL_ORG: Organization = {
  id: "org-slotty-live",
  name: "Slotty Live Events",
  slug: "slotty-live-events",
  logoUrl: "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=400&q=80",
  createdAt: "2026-01-01T00:00:00Z",
  members: [
    {
      id: "mem-01",
      userId: "usr-001",
      email: "user@slotty.africa",
      fullName: "Slotty Promoter",
      role: "OWNER",
      joinedAt: "2026-01-01T00:00:00Z",
    },
    {
      id: "mem-02",
      userId: "usr-002",
      email: "tobi@slotty.africa",
      fullName: "Tobi Adebayo",
      role: "ADMIN",
      joinedAt: "2026-01-10T10:00:00Z",
    },
    {
      id: "mem-03",
      userId: "usr-003",
      email: "gate.staff@slotty.africa",
      fullName: "Gate Officer Chidi",
      role: "GATE_SCANNER",
      joinedAt: "2026-02-01T08:30:00Z",
    },
  ],
  invites: [
    {
      id: "inv-101",
      email: "finance@slotty.africa",
      role: "FINANCE",
      invitedBy: "user@slotty.africa",
      invitedAt: new Date(Date.now() - 86400000 * 2).toISOString(),
      token: "inv_tok_99812",
    },
  ],
};

declare global {
  var __SLOTTY_ACTIVE_ORG__: Organization | undefined;
}

if (!globalThis.__SLOTTY_ACTIVE_ORG__) {
  globalThis.__SLOTTY_ACTIVE_ORG__ = INITIAL_ORG;
}

export const MOCK_ORG = globalThis.__SLOTTY_ACTIVE_ORG__;