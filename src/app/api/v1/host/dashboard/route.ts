import { NextResponse } from "next/server";
import { MOCK_EVENTS } from "@/lib/eventsStore";

export async function GET() {
  const activeEvents = MOCK_EVENTS.filter((e) => e.status === "PUBLISHED");
  const totalGross = activeEvents.reduce((acc, evt) => acc + (evt.grossSales || 0), 0);
  const totalSold = activeEvents.reduce((acc, evt) => acc + (evt.totalSold ?? evt.ticketsSold ?? 0), 0);

  return NextResponse.json({
    success: true,
    data: {
      activeEventsCount: activeEvents.length,
      totalTicketsSold: totalSold,
      totalGrossRevenue: totalGross,
      events: activeEvents,
    },
  });
}