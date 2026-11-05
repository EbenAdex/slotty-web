import { NextResponse } from "next/server";
import { MOCK_EVENTS } from "@/lib/eventsStore";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const search = searchParams.get("search")?.toLowerCase();
  const category = searchParams.get("category");

  let filtered = [...MOCK_EVENTS];

  if (search) {
    filtered = filtered.filter(
      (e) => e.title.toLowerCase().includes(search) || e.venue.toLowerCase().includes(search)
    );
  }
  if (category && category !== "All") {
    filtered = filtered.filter((e) => e.category === category);
  }

  return NextResponse.json({ success: true, data: filtered });
}