import { NextResponse } from "next/server";
import { getHostBranding, updateHostBranding } from "@/lib/brandingStore";

export async function GET() {
  return NextResponse.json({
    success: true,
    data: getHostBranding(),
  });
}

export async function PUT(request: Request) {
  try {
    const body = await request.json();
    const {
      subdomain,
      customDomain,
      primaryColor,
      secondaryColor,
      customLogoUrl,
      customReceiptHeader,
      customReceiptFooter,
      enableWhiteLabelReceipts,
      supportEmail,
    } = body;

    if (subdomain && !/^[a-z0-9-]+$/.test(subdomain)) {
      return NextResponse.json(
        { success: false, message: "Subdomain can only contain lowercase letters, numbers, and hyphens." },
        { status: 400 }
      );
    }

    const updated = updateHostBranding({
      subdomain: subdomain ? `${subdomain.replace(/\.slotty\.africa$/, "")}.slotty.africa` : undefined,
      customDomain: customDomain ? customDomain.trim() : undefined,
      primaryColor,
      secondaryColor,
      customLogoUrl,
      customReceiptHeader,
      customReceiptFooter,
      enableWhiteLabelReceipts: Boolean(enableWhiteLabelReceipts),
      supportEmail,
    });

    return NextResponse.json({
      success: true,
      message: "Custom branding and white-label settings updated successfully.",
      data: updated,
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to update branding settings." },
      { status: 500 }
    );
  }
}