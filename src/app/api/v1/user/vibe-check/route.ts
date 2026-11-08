import { NextResponse } from "next/server";
import { MOCK_ADMIN_USERS, RegisteredUser } from "@/lib/adminStore";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const email = searchParams.get("email");

  if (!email) {
    return NextResponse.json({ success: false, message: "Email parameter required." }, { status: 400 });
  }

  const user = MOCK_ADMIN_USERS.find((u) => u.email.toLowerCase() === email.toLowerCase());

  return NextResponse.json({
    success: true,
    data: {
      vibeCheckStatus: user ? user.vibeCheckStatus : "UNSUBMITTED",
      isKycVerified: user ? user.isKycVerified : false,
      vibeCheckSubmittedAt: user ? user.vibeCheckSubmittedAt : undefined,
    },
  });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { email, brandName, socialHandle, phone } = body;

    if (!brandName || !socialHandle || !phone) {
      return NextResponse.json(
        { success: false, message: "Brand name, social handle, and phone number are required." },
        { status: 400 }
      );
    }

    const targetEmail = email || "user@slotty.africa";
    let user = MOCK_ADMIN_USERS.find((u) => u.email.toLowerCase() === targetEmail.toLowerCase());

    if (!user) {
      // Auto-provision registered user in admin directory upon first Vibe Check submission
      user = {
        id: "usr-" + Math.random().toString(36).substring(2, 7),
        email: targetEmail,
        fullName: brandName || targetEmail.split("@")[0],
        role: "USER",
        vibeCheckStatus: "PENDING_REVIEW",
        isKycVerified: false,
        isSuspended: false,
        eventsCreated: 0,
        ticketsPurchased: 0,
        totalSpent: 0,
        registeredAt: new Date().toISOString(),
        vibeCheckSubmittedAt: new Date().toISOString(),
        ndpaUserCounterId: 1000 + MOCK_ADMIN_USERS.length + 1,
      };
      MOCK_ADMIN_USERS.push(user);
    } else {
      if (user.vibeCheckStatus === "APPROVED") {
        return NextResponse.json(
          { success: false, message: "Account is already Vibe Check approved for event hosting." },
          { status: 400 }
        );
      }
      user.vibeCheckStatus = "PENDING_REVIEW";
      user.vibeCheckSubmittedAt = new Date().toISOString();
    }

    return NextResponse.json({
      success: true,
      message: "Vibe Check application submitted! Our team will review your host profile within 2 hours.",
      data: {
        vibeCheckStatus: user.vibeCheckStatus,
        vibeCheckSubmittedAt: user.vibeCheckSubmittedAt,
      },
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to submit Vibe Check application." },
      { status: 500 }
    );
  }
}