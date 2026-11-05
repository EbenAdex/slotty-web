import { NextResponse } from "next/server";
import { MOCK_EVENTS } from "@/lib/eventsStore";
import { calculateServiceFee } from "@/lib/constants/pricing";

export async function GET() {
  const events = MOCK_EVENTS;

  let totalRevenue = 0;
  let totalSold = 0;
  let totalCapacity = 0;

  events.forEach((evt) => {
    totalSold += evt.totalSold;
    totalCapacity += evt.totalCapacity;

    evt.ticketTiers.forEach((tier) => {
      totalRevenue += tier.soldCount * tier.price;
    });
  });

  const estimatedPlatformFees = calculateServiceFee(totalRevenue, totalSold);
  const netEarnings = totalRevenue - estimatedPlatformFees;
  const averageOccupancy = totalCapacity > 0 ? Math.round((totalSold / totalCapacity) * 100) : 0;

  return NextResponse.json({
    success: true,
    data: {
      metrics: {
        totalRevenue,
        netEarnings,
        totalSold,
        totalCapacity,
        averageOccupancy,
        activeEventsCount: events.length,
      },
      events,
    },
  });
}