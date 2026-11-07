export interface Workspace {
  id: string;
  name: string;
  slug: string;
  tagline: string;
  logoUrl: string;
  eventsCount: number;
  totalRevenue: number;
  isDefault: boolean;
  createdAt: string;
}

const INITIAL_WORKSPACES: Workspace[] = [
  {
    id: "ws-001",
    name: "Slotty Live Events",
    slug: "slotty-live",
    tagline: "Primary Flagship Concert & Entertainment Brand",
    logoUrl: "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=400&q=80",
    eventsCount: 4,
    totalRevenue: 42000000,
    isDefault: true,
    createdAt: "2026-01-01T00:00:00Z",
  },
  {
    id: "ws-002",
    name: "Lagos Beach Music Fest",
    slug: "lagos-beach-fest",
    tagline: "Outdoor Beach Parties & Seasonal Festivals",
    logoUrl: "https://images.unsplash.com/photo-1492684223066-81342ee5ff30?w=400&q=80",
    eventsCount: 2,
    totalRevenue: 15500000,
    isDefault: false,
    createdAt: "2026-02-10T12:00:00Z",
  },
  {
    id: "ws-003",
    name: "Naija Tech Founders Hub",
    slug: "tech-founders-hub",
    tagline: "Corporate Seminars, Hackathons & Keynote Summits",
    logoUrl: "https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=400&q=80",
    eventsCount: 1,
    totalRevenue: 7500000,
    isDefault: false,
    createdAt: "2026-03-01T09:00:00Z",
  },
];

declare global {
  var __SLOTTY_WORKSPACES__: Workspace[] | undefined;
  var __SLOTTY_ACTIVE_WORKSPACE_ID__: string | undefined;
}

if (!globalThis.__SLOTTY_WORKSPACES__) {
  globalThis.__SLOTTY_WORKSPACES__ = INITIAL_WORKSPACES;
}

if (!globalThis.__SLOTTY_ACTIVE_WORKSPACE_ID__) {
  globalThis.__SLOTTY_ACTIVE_WORKSPACE_ID__ = "ws-001";
}

export const MOCK_WORKSPACES = globalThis.__SLOTTY_WORKSPACES__;

export function getActiveWorkspace(): Workspace {
  const activeId = globalThis.__SLOTTY_ACTIVE_WORKSPACE_ID__ || "ws-001";
  return MOCK_WORKSPACES.find((w) => w.id === activeId) || MOCK_WORKSPACES[0];
}

export function setActiveWorkspaceId(id: string): Workspace {
  const target = MOCK_WORKSPACES.find((w) => w.id === id);
  if (target) {
    globalThis.__SLOTTY_ACTIVE_WORKSPACE_ID__ = id;
    return target;
  }
  return MOCK_WORKSPACES[0];
}