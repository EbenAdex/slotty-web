import { NextResponse } from "next/server";
import {
  MOCK_WORKSPACES,
  getActiveWorkspace,
  setActiveWorkspaceId,
  Workspace,
} from "@/lib/workspacesStore";

export async function GET() {
  const activeWorkspace = getActiveWorkspace();

  return NextResponse.json({
    success: true,
    data: {
      activeWorkspace,
      workspaces: MOCK_WORKSPACES,
    },
  });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { name, tagline, logoUrl } = body;

    if (!name || !name.trim()) {
      return NextResponse.json(
        { success: false, message: "Workspace name is required." },
        { status: 400 }
      );
    }

    const slug = name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");

    const newWorkspace: Workspace = {
      id: "ws-" + Math.random().toString(36).substring(2, 7),
      name: name.trim(),
      slug,
      tagline: tagline?.trim() || "Event Organizer Sub-Account",
      logoUrl: logoUrl || "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=400&q=80",
      eventsCount: 0,
      totalRevenue: 0,
      isDefault: false,
      createdAt: new Date().toISOString(),
    };

    MOCK_WORKSPACES.push(newWorkspace);

    // Switch to newly created workspace automatically
    setActiveWorkspaceId(newWorkspace.id);

    return NextResponse.json({
      success: true,
      message: `Created and switched to workspace "${newWorkspace.name}".`,
      data: newWorkspace,
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to create new sub-account workspace." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const { workspaceId } = body;

    if (!workspaceId) {
      return NextResponse.json(
        { success: false, message: "Target workspace ID is required." },
        { status: 400 }
      );
    }

    const switched = setActiveWorkspaceId(workspaceId);

    return NextResponse.json({
      success: true,
      message: `Active workspace switched to "${switched.name}".`,
      data: switched,
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to switch active workspace." },
      { status: 400 }
    );
  }
}