import { NextResponse } from "next/server";
import { MOCK_EVENTS, SlottyEvent } from "@/lib/eventsStore";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { title, category, description, bannerUrl, startDate, startTime, venueName, address, city, ticketTiers } = body;

    if (!title || !venueName) {
      return NextResponse.json(
        { success: false, message: "Event title and venue name are required." },
        { status: 400 }
      );
    }

    const totalCapacity = (ticketTiers || []).reduce((sum: number, tier: any) => sum + (Number(tier.quantity) || 0), 0);
    const venue = venueName.trim();

    const createdEvent: SlottyEvent = {
      id: "evt-" + Math.random().toString(36).substring(2, 7),
      title: title.trim(),
      slug: title.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
      category: category || "Concert & Festival",
      description: description || "",
      bannerUrl: bannerUrl || "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=800&q=80",
      startDate: startDate || "2026-12-20",
      startTime: startTime || "18:00",
      endDate: startDate || "2026-12-20",
      venueName: venue,
      venue: venue,
      address: address || "Victoria Island",
      city: city || "Lagos",
      status: "PUBLISHED",
      totalCapacity,
      ticketsSold: 0,
      totalSold: 0,
      grossSales: 0,
      hostId: "usr-current",
      hostName: "Slotty Verified Host",
      hostVerified: true,
      isVirtual: false,
      ticketTiers: (ticketTiers || []).map((t: any, idx: number) => ({
        id: `tier-new-${idx}`,
        name: t.name || "General Admission",
        price: Number(t.price) || 0,
        totalQuantity: Number(t.quantity) || 100,
        soldCount: 0,
        description: t.description || "",
      })),
      createdAt: new Date().toISOString(),
    };

    MOCK_EVENTS.unshift(createdEvent);

    return NextResponse.json({
      success: true,
      message: `Event "${createdEvent.title}" published successfully.`,
      data: createdEvent,
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to create event." },
      { status: 500 }
    );
  }
}