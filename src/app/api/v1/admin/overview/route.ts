import { NextResponse } from "next/server";
import { MOCK_ADMIN_USERS, getPlatformMetrics } from "@/lib/adminStore";

export async function GET() {
  const metrics = getPlatformMetrics();

  return NextResponse.json({
    success: true,
    data: {
      metrics,
      users: MOCK_ADMIN_USERS,
    },
  });
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const { userId, action } = body;

    const user = MOCK_ADMIN_USERS.find((u) => u.id === userId);
    if (!user) {
      return NextResponse.json({ success: false, message: "User account not found." }, { status: 404 });
    }

    if (action === "TOGGLE_SUSPEND") {
      user.isSuspended = !user.isSuspended;
      return NextResponse.json({
        success: true,
        message: `Account ${user.email} status updated to ${user.isSuspended ? "SUSPENDED" : "ACTIVE"}.`,
        data: user,
      });
    }

    if (action === "APPROVE_VIBE_CHECK") {
      user.vibeCheckStatus = "APPROVED";
      user.isKycVerified = true;
      return NextResponse.json({
        success: true,
        message: `Vibe Check approved! ${user.email} is now verified to publish events.`,
        data: user,
      });
    }

    if (action === "REJECT_VIBE_CHECK") {
      user.vibeCheckStatus = "REJECTED";
      user.isKycVerified = false;
      return NextResponse.json({
        success: true,
        message: `Vibe Check rejected for ${user.email}.`,
        data: user,
      });
    }

    return NextResponse.json({ success: false, message: "Invalid admin action." }, { status: 400 });
  } catch {
    return NextResponse.json({ success: false, message: "Failed to execute admin action." }, { status: 500 });
  }
}