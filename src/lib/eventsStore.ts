import { Event } from "@/types";

const INITIAL_EVENTS: Event[] = [
  {
    id: "evt-001",
    title: "Detty December Wave: Lagos Live",
    slug: "detty-december-wave-lagos-live",
    description: "The ultimate end-of-year concert featuring top Afrobeat artists, live band performances, and non-stop energy.",
    category: "Music",
    bannerUrl: "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=1200&q=80",
    startDate: "2026-12-20T18:00:00Z",
    endDate: "2026-12-21T04:00:00Z",
    venue: "Eko Convention Centre, Victoria Island, Lagos",
    city: "Lagos",
    isVirtual: false,
    hostId: "host-001",
    hostName: "Slotty Live Events",
    hostVerified: true,
    totalCapacity: 5000,
    totalSold: 3450,
    status: "PUBLISHED",
    ticketTiers: [
      {
        id: "tier-1",
        eventId: "evt-001",
        name: "Early Bird General",
        price: 5000,
        capacity: 1000,
        soldCount: 1000,
        maxPerOrder: 5,
        status: "SOLD_OUT",
      },
      {
        id: "tier-2",
        eventId: "evt-001",
        name: "General Admission",
        price: 10000,
        capacity: 3000,
        soldCount: 2200,
        maxPerOrder: 5,
        status: "AVAILABLE",
      },
      {
        id: "tier-3",
        eventId: "evt-001",
        name: "VIP Access Pass",
        price: 35000,
        capacity: 1000,
        soldCount: 250,
        maxPerOrder: 4,
        status: "AVAILABLE",
      },
    ],
  },
  {
    id: "evt-002",
    title: "TechX Summit West Africa",
    slug: "techx-summit-west-africa",
    description: "West Africa's largest gathering of tech founders, product engineers, and venture investors.",
    category: "Tech",
    bannerUrl: "https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=1200&q=80",
    startDate: "2026-11-15T09:00:00Z",
    endDate: "2026-11-15T17:00:00Z",
    venue: "Landmark Event Centre, Victoria Island, Lagos",
    city: "Lagos",
    isVirtual: false,
    hostId: "host-002",
    hostName: "TechX Global",
    hostVerified: true,
    totalCapacity: 1500,
    totalSold: 1200,
    status: "PUBLISHED",
    ticketTiers: [
      {
        id: "tier-4",
        eventId: "evt-002",
        name: "Attendee Regular",
        price: 0,
        capacity: 1000,
        soldCount: 900,
        maxPerOrder: 2,
        status: "AVAILABLE",
      },
      {
        id: "tier-5",
        eventId: "evt-002",
        name: "Executive Pass",
        price: 25000,
        capacity: 500,
        soldCount: 300,
        maxPerOrder: 2,
        status: "AVAILABLE",
      },
    ],
  },
];

declare global {
  var __SLOTTY_EVENTS__: Event[] | undefined;
}

if (!globalThis.__SLOTTY_EVENTS__) {
  globalThis.__SLOTTY_EVENTS__ = INITIAL_EVENTS;
}

export const MOCK_EVENTS = globalThis.__SLOTTY_EVENTS__;