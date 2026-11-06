import { NextResponse } from "next/server";
import { MOCK_TICKETS } from "@/lib/ticketsStore";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { code, eventId } = body;

    if (!code) {
      return NextResponse.json(
        { success: false, code: "MISSING_CODE", message: "Scan or enter a valid ticket code." },
        { status: 400 }
      );
    }

    const cleanCode = String(code).trim();

    // Match by QR code payload, ticket ID, or order reference
    const ticket = MOCK_TICKETS.find(
      (t) =>
        t.qrCodeData === cleanCode ||
        t.id.toLowerCase() === cleanCode.toLowerCase() ||
        t.orderReference.toLowerCase() === cleanCode.toLowerCase()
    );

    if (!ticket) {
      return NextResponse.json(
        {
          success: false,
          code: "INVALID_TICKET",
          message: "Ticket not found. Fraud alert or invalid pass.",
        },
        { status: 404 }
      );
    }

    // Verify ticket belongs to selected gate event if specified
    if (eventId && ticket.eventId !== eventId) {
      return NextResponse.json(
        {
          success: false,
          code: "WRONG_EVENT",
          message: `Ticket is for "${ticket.eventTitle}", not this gate.`,
          ticket,
        },
        { status: 400 }
      );
    }

    // Anti-Passback duplicate scan check
    if (ticket.status === "USED") {
      return NextResponse.json(
        {
          success: false,
          code: "ALREADY_USED",
          message: `ALREADY SCANNED! Checked in at ${
            ticket.checkedInAt ? new Date(ticket.checkedInAt).toLocaleTimeString() : "earlier"
          }`,
          ticket,
        },
        { status: 409 }
      );
    }

    // Update ticket state to USED
    ticket.status = "USED";
    ticket.checkedInAt = new Date().toISOString();
    ticket.checkedInBy = "Gate Staff #1";

    const totalEventTickets = MOCK_TICKETS.filter((t) => t.eventId === ticket.eventId);
    const checkedInCount = totalEventTickets.filter((t) => t.status === "USED").length;

    return NextResponse.json({
      success: true,
      code: "CHECKIN_SUCCESS",
      message: "ENTRY GRANTED",
      ticket,
      stats: {
        checkedIn: checkedInCount,
        total: totalEventTickets.length,
      },
    });
  } catch {
    return NextResponse.json(
      { success: false, code: "SERVER_ERROR", message: "Failed to process ticket verification." },
      { status: 500 }
    );
  }
}