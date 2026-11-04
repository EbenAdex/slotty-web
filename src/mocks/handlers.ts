import { http, HttpResponse } from "msw";
import { Event, User } from "@/types";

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


  // Add to handlers array in src/mocks/handlers.ts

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

];