import { NextResponse } from "next/server";
import { CreateEventInput } from "@/lib/validators/event";
import { MOCK_EVENTS } from "@/lib/eventsStore";
import { Event } from "@/types";

export async function POST(request: Request) {
  try {
    const body: CreateEventInput = await request.json();

    const slug = body.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)+/g, "");

    const eventId = "evt-" + Math.random().toString(36).substring(2, 9);
    const totalCapacity = body.ticketTiers.reduce((acc, t) => acc + t.capacity, 0);

    const createdEvent: Event = {
      id: eventId,
      title: body.title,
      slug,
      description: body.description,
      category: body.category,
      bannerUrl: body.bannerUrl || "https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=1200&q=80",
      startDate: body.startDate,
      endDate: body.endDate,
      venue: body.venue,
      city: body.city,
      isVirtual: body.isVirtual,
      hostId: "usr-host-me",
      hostName: "Slotty Verified Host",
      hostVerified: true,
      totalCapacity,
      totalSold: 0,
      status: "PUBLISHED",
      ticketTiers: body.ticketTiers.map((tier, idx) => ({
        id: `tier-${eventId}-${idx + 1}`,
        eventId,
        name: tier.name,
        price: tier.price,
        capacity: tier.capacity,
        soldCount: 0,
        maxPerOrder: tier.maxPerOrder,
        status: "AVAILABLE" as const,
      })),
    };

    // Store directly in shared global memory
    MOCK_EVENTS.unshift(createdEvent);

    return NextResponse.json({
      success: true,
      message: "Event published successfully!",
      data: createdEvent,
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Invalid event submission data." },
      { status: 400 }
    );
  }
}