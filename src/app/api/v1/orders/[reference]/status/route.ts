import { NextResponse } from "next/server";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ reference: string }> }
) {
  const { reference } = await params;

  // Mock status check - simulates fast webhook confirmation for test reference
  return NextResponse.json({
    success: true,
    data: {
      reference,
      status: "CONFIRMED",
      confirmedAt: new Date().toISOString(),
    },
  });
}