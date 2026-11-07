import { NextResponse } from "next/server";
import { MOCK_ORG, OrgRole, PendingInvite } from "@/lib/orgsStore";

export async function GET() {
  return NextResponse.json({
    success: true,
    data: MOCK_ORG,
  });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { email, role } = body as { email: string; role: OrgRole };

    if (!email || !email.includes("@")) {
      return NextResponse.json(
        { success: false, message: "Valid staff email address is required." },
        { status: 400 }
      );
    }

    // Check for existing member or active invitation
    const existingMember = MOCK_ORG.members.find((m) => m.email.toLowerCase() === email.toLowerCase());
    if (existingMember) {
      return NextResponse.json(
        { success: false, message: "User is already an active member of this organization." },
        { status: 400 }
      );
    }

    const newInvite: PendingInvite = {
      id: "inv-" + Math.random().toString(36).substring(2, 7),
      email,
      role: role || "EVENT_MANAGER",
      invitedBy: "user@slotty.africa",
      invitedAt: new Date().toISOString(),
      token: "inv_tok_" + Math.random().toString(36).substring(2, 9),
    };

    MOCK_ORG.invites.unshift(newInvite);

    return NextResponse.json({
      success: true,
      message: `Invitation successfully sent to ${email} with role ${role}.`,
      data: newInvite,
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to issue team invitation." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const { memberId, newRole } = body as { memberId: string; newRole: OrgRole };

    const member = MOCK_ORG.members.find((m) => m.id === memberId);
    if (!member) {
      return NextResponse.json(
        { success: false, message: "Organization member not found." },
        { status: 404 }
      );
    }

    if (member.role === "OWNER") {
      return NextResponse.json(
        { success: false, message: "Primary Owner role cannot be modified." },
        { status: 400 }
      );
    }

    member.role = newRole;

    return NextResponse.json({
      success: true,
      message: `Role updated to ${newRole} for ${member.fullName}.`,
      data: member,
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to update member role." },
      { status: 400 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const memberId = searchParams.get("memberId");
    const inviteId = searchParams.get("inviteId");

    if (memberId) {
      const index = MOCK_ORG.members.findIndex((m) => m.id === memberId);
      if (index !== -1 && MOCK_ORG.members[index].role !== "OWNER") {
        MOCK_ORG.members.splice(index, 1);
        return NextResponse.json({ success: true, message: "Team member removed from organization." });
      }
    }

    if (inviteId) {
      const index = MOCK_ORG.invites.findIndex((i) => i.id === inviteId);
      if (index !== -1) {
        MOCK_ORG.invites.splice(index, 1);
        return NextResponse.json({ success: true, message: "Pending invitation revoked." });
      }
    }

    return NextResponse.json({ success: false, message: "Target record not found." }, { status: 400 });
  } catch {
    return NextResponse.json({ success: false, message: "Action failed." }, { status: 500 });
  }
}