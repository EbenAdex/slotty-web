import { NextResponse } from "next/server";
import { MOCK_EVENTS } from "@/lib/eventsStore";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const event = MOCK_EVENTS.find((e) => e.slug === slug);

  if (!event) {
    return NextResponse.json(
      { success: false, message: "Event not found" },
      { status: 404 }
    );
  }

  return NextResponse.json({ success: true, data: event });
}