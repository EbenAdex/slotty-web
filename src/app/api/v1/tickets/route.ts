import { NextResponse } from "next/server";
import { MOCK_TICKETS } from "@/mocks/handlers";

export async function GET() {
  return NextResponse.json({
    success: true,
    data: MOCK_TICKETS,
  });
}