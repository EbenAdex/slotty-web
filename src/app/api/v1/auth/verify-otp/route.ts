import { NextResponse } from "next/server";

export async function POST(request: Request) {
  try {
    const body = await request.json();

    if (body.code !== "123456") {
      return NextResponse.json(
        { success: false, message: "Invalid or expired verification code." },
        { status: 400 }
      );
    }

    const mockUser = {
      id: "usr-" + Math.random().toString(36).substring(2, 9),
      email: body.identifier.includes("@") ? body.identifier : "user@slotty.africa",
      fullName: "Slotty Attendee",
      phoneNumber: !body.identifier.includes("@") ? body.identifier : "+2348012345678",
      role: "ATTENDEE",
      createdAt: new Date().toISOString(),
    };

    return NextResponse.json({
      success: true,
      data: {
        user: mockUser,
        token: "mock-jwt-token-" + Date.now(),
      },
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Verification failed." },
      { status: 400 }
    );
  }
}