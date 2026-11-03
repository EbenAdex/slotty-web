import { http, HttpResponse } from "msw";
import { Event } from "@/types";

export const MOCK_EVENTS: Event[] = [
  {
    id: "evt-001",
    hostId: "host-101",
    hostName: "Gbedu Nights Entertainment",
    hostVerified: true,
    title: "Detty December Wave: Lagos Live",
    slug: "detty-december-wave-lagos-live",
    description: "The premier end-of-year concert featuring top Afrobeat artists, food courts, and live DJ sets.",
    category: "Music",
    bannerUrl: "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=1200&q=80",
    startDate: "2026-12-20T18:00:00Z",
    endDate: "2026-12-21T03:00:00Z",
    venue: "Eko Convention Centre, Victoria Island",
    city: "Lagos",
    isVirtual: false,
    status: "PUBLISHED",
    totalCapacity: 500,
    totalSold: 340,
    ticketTiers: [
      {
        id: "tier-1",
        eventId: "evt-001",
        name: "Early Bird Regular",
        price: 5000,
        capacity: 100,
        soldCount: 100,
        maxPerOrder: 5,
        status: "SOLD_OUT",
      },
      {
        id: "tier-2",
        eventId: "evt-001",
        name: "General Admission",
        price: 10000,
        capacity: 300,
        soldCount: 220,
        maxPerOrder: 10,
        status: "AVAILABLE",
      },
      {
        id: "tier-3",
        eventId: "evt-001",
        name: "VIP Access",
        price: 35000,
        capacity: 100,
        soldCount: 20,
        maxPerOrder: 5,
        status: "AVAILABLE",
      },
    ],
  },
];

export const handlers = [
  http.get("*/api/v1/events", ({ request }) => {
    const url = new URL(request.url);
    const search = url.searchParams.get("search")?.toLowerCase();
    const category = url.searchParams.get("category");

    let filtered = [...MOCK_EVENTS];

    if (search) {
      filtered = filtered.filter(
        (e) => e.title.toLowerCase().includes(search) || e.venue.toLowerCase().includes(search)
      );
    }
    if (category && category !== "All") {
      filtered = filtered.filter((e) => e.category === category);
    }

    return HttpResponse.json({ success: true, data: filtered });
  }),

  http.get("*/api/v1/events/:slug", ({ params }) => {
    const { slug } = params;
    const event = MOCK_EVENTS.find((e) => e.slug === slug);

    if (!event) {
      return new HttpResponse(JSON.stringify({ success: false, message: "Event not found" }), {
        status: 404,
      });
    }

    return HttpResponse.json({ success: true, data: event });
  }),
];