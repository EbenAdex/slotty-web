import { NextResponse } from "next/server";
import { MOCK_TICKETS } from "@/lib/ticketsStore";
import { calculateServiceFee } from "@/lib/constants/pricing";

let MOCK_USER_PROFILE = {
  id: "usr-attendee-01",
  fullName: "Slotty Attendee",
  email: "user@slotty.africa",
  phoneNumber: "+2348012345678",
  joinedAt: "2026-01-10T12:00:00Z",
  ndpaConsent: {
    marketingConsent: true,
    analyticsConsent: true,
    lastUpdated: new Date().toISOString(),
  },
};

export async function GET() {
  // Aggregate user tickets into orders
  const orders = MOCK_TICKETS.map((ticket) => {
    // Simulated ticket price base calculation for receipt display
    const unitPrice = ticket.tierName.includes("VIP") ? 35000 : ticket.tierName.includes("Executive") ? 25000 : 10000;
    const platformFee = calculateServiceFee(unitPrice, 1);
    const totalPrice = unitPrice + platformFee;

    return {
      orderReference: ticket.orderReference,
      eventId: ticket.eventId,
      eventTitle: ticket.eventTitle,
      eventBanner: ticket.eventBanner,
      tierName: ticket.tierName,
      unitPrice,
      platformFee,
      totalPrice,
      purchasedAt: ticket.purchasedAt,
      ticketId: ticket.id,
      qrCodeData: ticket.qrCodeData,
      venue: ticket.venue,
      startDate: ticket.startDate,
      status: ticket.status,
    };
  });

  return NextResponse.json({
    success: true,
    data: {
      profile: MOCK_USER_PROFILE,
      orders,
    },
  });
}

export async function PUT(request: Request) {
  try {
    const body = await request.json();
    const { fullName, phoneNumber, marketingConsent, analyticsConsent } = body;

    if (fullName) MOCK_USER_PROFILE.fullName = fullName;
    if (phoneNumber) MOCK_USER_PROFILE.phoneNumber = phoneNumber;

    MOCK_USER_PROFILE.ndpaConsent = {
      marketingConsent: marketingConsent ?? MOCK_USER_PROFILE.ndpaConsent.marketingConsent,
      analyticsConsent: analyticsConsent ?? MOCK_USER_PROFILE.ndpaConsent.analyticsConsent,
      lastUpdated: new Date().toISOString(),
    };

    return NextResponse.json({
      success: true,
      message: "Profile updated successfully",
      data: MOCK_USER_PROFILE,
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to update profile." },
      { status: 400 }
    );
  }
}