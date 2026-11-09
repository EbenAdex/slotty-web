import { http, HttpResponse } from "msw";
import { User, DigitalTicket } from "@/types";
import { MOCK_EVENTS } from "@/lib/eventsStore";

export { MOCK_EVENTS };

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
(e) => e.title.toLowerCase().includes(search) || (e.venue || e.venueName || "").toLowerCase().includes(search)      );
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