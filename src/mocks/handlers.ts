// src/mocks/handlers.ts

import { http, HttpResponse } from "msw";
import { Event, User, DigitalTicket } from "@/types";

export const MOCK_EVENTS: Event[] = [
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

export const MOCK_TICKETS: DigitalTicket[] = [
  {
    id: "tkt-001",
    orderReference: "SLT-8X2A9P",
    eventId: "evt-001",
    eventTitle: "Detty December Wave: Lagos Live",
    eventBanner: "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=1200&q=80",
    tierName: "VIP Access Pass",
    attendeeName: "Slotty Attendee",
    attendeeEmail: "user@slotty.africa",
    qrCodeData: "SLOTTY_TICKET_VERIFY_SLT-8X2A9P_tkt-001_SIG_99A2",
    startDate: "2026-12-20T18:00:00Z",
    venue: "Eko Convention Centre, Victoria Island, Lagos",
    status: "VALID",
    purchasedAt: new Date().toISOString(),
  },
  {
    id: "tkt-002",
    orderReference: "SLT-3M7K1Q",
    eventId: "evt-002",
    eventTitle: "TechX Summit West Africa",
    eventBanner: "https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=1200&q=80",
    tierName: "General Admission",
    attendeeName: "Slotty Attendee",
    attendeeEmail: "user@slotty.africa",
    qrCodeData: "SLOTTY_TICKET_VERIFY_SLT-3M7K1Q_tkt-002_SIG_44F1",
    startDate: "2026-11-15T09:00:00Z",
    venue: "Landmark Event Centre, Victoria Island, Lagos",
    status: "VALID",
    purchasedAt: new Date().toISOString(),
  },
];

export const handlers = [
  http.get("/api/v1/events", ({ request }) => {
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

  http.get("/api/v1/events/:slug", ({ params }) => {
    const { slug } = params;
    const event = MOCK_EVENTS.find((e) => e.slug === slug);

    if (!event) {
      return new HttpResponse(JSON.stringify({ success: false, message: "Event not found" }), {
        status: 404,
      });
    }

    return HttpResponse.json({ success: true, data: event });
  }),

  http.post("/api/v1/auth/request-otp", async ({ request }) => {
    const body = (await request.json()) as { identifier: string };

    if (!body.identifier) {
      return new HttpResponse(
        JSON.stringify({ success: false, message: "Email or phone number is required." }),
        { status: 400 }
      );
    }

    return HttpResponse.json({
      success: true,
      message: "OTP sent successfully. Use code 123456 for testing.",
    });
  }),

  http.post("/api/v1/auth/verify-otp", async ({ request }) => {
    const body = (await request.json()) as { identifier: string; code: string };

    if (body.code !== "123456") {
      return new HttpResponse(
        JSON.stringify({ success: false, message: "Invalid or expired verification code." }),
        { status: 400 }
      );
    }

    const mockUser: User = {
      id: "usr-" + Math.random().toString(36).substring(2, 9),
      email: body.identifier.includes("@") ? body.identifier : "user@slotty.africa",
      fullName: "Slotty Attendee",
      phoneNumber: !body.identifier.includes("@") ? body.identifier : "+2348012345678",
      role: "ATTENDEE",
      createdAt: new Date().toISOString(),
    };

    return HttpResponse.json({
      success: true,
      data: {
        user: mockUser,
        token: "mock-jwt-token-" + Date.now(),
      },
    });
  }),

  http.get("/api/v1/tickets", () => {
    return HttpResponse.json({
      success: true,
      data: MOCK_TICKETS,
    });
  }),
];