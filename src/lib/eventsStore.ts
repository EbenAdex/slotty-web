export interface TicketTier {
  id: string;
  name: string;
  price: number;
  totalQuantity: number;
  soldCount: number;
  description?: string;
}

export interface SlottyEvent {
  id: string;
  title: string;
  slug: string;
  category: string;
  description: string;
  bannerUrl: string;
  startDate: string;
  startTime: string;
  endDate?: string;
  venueName: string;
  venue?: string; // Backwards-compatible alias for venueName
  address: string;
  city: string;
  status: "PUBLISHED" | "DRAFT" | "CANCELLED";
  totalCapacity: number;
  ticketsSold: number;
  totalSold?: number; // Backwards-compatible alias for ticketsSold
  grossSales: number;
  ticketTiers: TicketTier[];
  createdAt: string;
  hostId?: string;
  hostName?: string;
  hostVerified?: boolean;
}

export type Event = SlottyEvent;

export const MOCK_EVENTS: SlottyEvent[] = [
  {
    id: "evt-001",
    title: "Detty December Wave: Lagos Live",
    slug: "detty-december-wave-lagos",
    category: "Concert & Festival",
    description: "The ultimate end-of-year concert featuring top Afrobeats headliners, live DJ battles, and immersive light installations.",
    bannerUrl: "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=800&q=80",
    startDate: "2026-12-20",
    startTime: "18:00",
    endDate: "2026-12-21",
    venueName: "Eko Convention Centre",
    venue: "Eko Convention Centre",
    address: "Plot 1415 Victoria Island",
    city: "Lagos",
    status: "PUBLISHED",
    totalCapacity: 5000,
    ticketsSold: 3450,
    totalSold: 3450,
    grossSales: 43250000,
    hostId: "usr-001",
    hostName: "Lagos Rave Culture",
    hostVerified: true,
    ticketTiers: [
      {
        id: "tier-01",
        name: "Early Bird Pass",
        price: 5000,
        totalQuantity: 1000,
        soldCount: 1000,
        description: "Standard event access for early birds.",
      },
      {
        id: "tier-02",
        name: "General Admission",
        price: 10000,
        totalQuantity: 3000,
        soldCount: 2200,
        description: "Full event ground access.",
      },
      {
        id: "tier-03",
        name: "VIP Access Pass",
        price: 35000,
        totalQuantity: 1000,
        soldCount: 250,
        description: "Express priority queue entry + VIP elevated viewing deck access.",
      },
    ],
    createdAt: "2026-10-01T10:00:00Z",
  },
  {
    id: "evt-002",
    title: "Abuja Tech & Startup Conclave",
    slug: "abuja-tech-conclave-2026",
    category: "Tech & Business",
    description: "Pan-African technology showcase bringing founders, venture capitalists, and product engineers together.",
    bannerUrl: "https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=800&q=80",
    startDate: "2026-11-28",
    startTime: "09:00",
    endDate: "2026-11-29",
    venueName: "International Conference Centre",
    venue: "International Conference Centre",
    address: "Herbert Macaulay Way",
    city: "Abuja",
    status: "PUBLISHED",
    totalCapacity: 1500,
    ticketsSold: 890,
    totalSold: 890,
    grossSales: 17800000,
    hostId: "usr-002",
    hostName: "TechHub Africa",
    hostVerified: true,
    ticketTiers: [
      {
        id: "tier-04",
        name: "Delegate Pass",
        price: 20000,
        totalQuantity: 1200,
        soldCount: 750,
        description: "Access to all keynote stages and exhibition halls.",
      },
      {
        id: "tier-05",
        name: "Executive Investor Pass",
        price: 75000,
        totalQuantity: 300,
        soldCount: 140,
        description: "Includes VIP networking lunch and founder roundtable pitch sessions.",
      },
    ],
    createdAt: "2026-09-15T12:00:00Z",
  },
];