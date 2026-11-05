import { NextResponse } from "next/server";
import { calculateServiceFee } from "@/lib/constants/pricing";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { eventId, items, attendeeName, attendeeEmail, attendeePhone } = body;

    if (!eventId || !items || items.length === 0) {
      return NextResponse.json(
        { success: false, message: "Missing event ID or ticket items." },
        { status: 400 }
      );
    }

    const subtotal = items.reduce(
      (acc: number, item: { price: number; quantity: number }) =>
        acc + item.price * item.quantity,
      0
    );
    const totalTicketCount = items.reduce(
      (acc: number, item: { quantity: number }) => acc + item.quantity,
      0
    );
    const serviceFee = calculateServiceFee(subtotal, totalTicketCount);
    const totalAmount = subtotal + serviceFee;

    // Generate unique order reference and set 10-minute expiry
    const orderReference = "SLT-" + Math.random().toString(36).substring(2, 10).toUpperCase();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    return NextResponse.json({
      success: true,
      data: {
        reference: orderReference,
        eventId,
        attendeeName,
        attendeeEmail,
        attendeePhone,
        items,
        subtotal,
        serviceFee,
        totalAmount,
        expiresAt,
        status: "PENDING",
      },
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to reserve tickets." },
      { status: 500 }
    );
  }
}