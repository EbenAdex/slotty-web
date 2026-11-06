import { NextResponse } from "next/server";
import { MOCK_EXPANSIONS } from "@/lib/expansionsStore";
import { MOCK_EVENTS } from "@/lib/eventsStore";

export async function GET() {
  return NextResponse.json({
    success: true,
    data: MOCK_EXPANSIONS,
  });
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const { requestId, action } = body as { requestId: string; action: "APPROVE" | "REJECT" };

    const req = MOCK_EXPANSIONS.find((r) => r.id === requestId);
    if (!req) {
      return NextResponse.json(
        { success: false, message: "Expansion request not found." },
        { status: 404 }
      );
    }

    if (action === "APPROVE") {
      req.status = "APPROVED";
      req.reviewedAt = new Date().toISOString();

      // Update hard capacity limit on live event record
      const event = MOCK_EVENTS.find((e) => e.id === req.eventId);
      if (event) {
        event.totalCapacity = req.proposedTotal;
      }
    } else {
      req.status = "REJECTED";
      req.reviewedAt = new Date().toISOString();
    }

    return NextResponse.json({
      success: true,
      message: `Request ${action.toLowerCase()}d successfully.`,
      data: req,
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to process expansion decision." },
      { status: 400 }
    );
  }
}