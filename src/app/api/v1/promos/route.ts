import { NextResponse } from "next/server";
import { MOCK_PROMOS, PromoCode, DiscountType } from "@/lib/promosStore";

export async function GET() {
  return NextResponse.json({
    success: true,
    data: MOCK_PROMOS,
  });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { action, code, orderAmount, eventId } = body;

    // Checkout Promo Code Verification
    if (action === "VERIFY") {
      if (!code) {
        return NextResponse.json(
          { success: false, message: "Please enter a promotional code." },
          { status: 400 }
        );
      }

      const cleanCode = String(code).trim().toUpperCase();
      const promo = MOCK_PROMOS.find((p) => p.code === cleanCode && p.isActive);

      if (!promo) {
        return NextResponse.json(
          { success: false, message: "Invalid or expired promotional code." },
          { status: 404 }
        );
      }

      if (eventId && promo.eventId !== eventId) {
        return NextResponse.json(
          { success: false, message: `Code "${cleanCode}" is not applicable to this event.` },
          { status: 400 }
        );
      }

      if (promo.usedCount >= promo.maxUses) {
        return NextResponse.json(
          { success: false, message: "This promotional code limit has been fully claimed." },
          { status: 400 }
        );
      }

      if (new Date(promo.expiresAt) < new Date()) {
        return NextResponse.json(
          { success: false, message: "This promotional discount code has expired." },
          { status: 400 }
        );
      }

      const baseAmount = Number(orderAmount) || 0;
      if (baseAmount < promo.minOrderAmount) {
        return NextResponse.json(
          {
            success: false,
            message: `Minimum order total of ₦${promo.minOrderAmount.toLocaleString()} required for code "${cleanCode}".`,
          },
          { status: 400 }
        );
      }

      // Calculate discount value
      let discountAmount = 0;
      if (promo.discountType === "PERCENTAGE") {
        discountAmount = Math.round((baseAmount * promo.discountValue) / 100);
      } else {
        discountAmount = Math.min(baseAmount, promo.discountValue);
      }

      return NextResponse.json({
        success: true,
        message: `Promo code "${cleanCode}" applied! Saved ₦${discountAmount.toLocaleString()}.`,
        data: {
          code: promo.code,
          discountType: promo.discountType,
          discountValue: promo.discountValue,
          discountAmount,
        },
      });
    }

    // Host Creation of New Promo / Flash Sale Code
    const { eventTitle, discountType, discountValue, maxUses, minOrderAmount, expiresAt } = body;

    if (!code || !discountValue) {
      return NextResponse.json(
        { success: false, message: "Promo code and discount value are required." },
        { status: 400 }
      );
    }

    const uppercaseCode = String(code).trim().toUpperCase();
    const existing = MOCK_PROMOS.find((p) => p.code === uppercaseCode);
    if (existing) {
      return NextResponse.json(
        { success: false, message: `Promo code "${uppercaseCode}" already exists.` },
        { status: 400 }
      );
    }

    const newPromo: PromoCode = {
      id: "prm-" + Math.random().toString(36).substring(2, 7),
      code: uppercaseCode,
      eventId: eventId || "evt-001",
      eventTitle: eventTitle || "Detty December Wave: Lagos Live",
      discountType: (discountType as DiscountType) || "PERCENTAGE",
      discountValue: Number(discountValue),
      maxUses: Number(maxUses) || 100,
      usedCount: 0,
      minOrderAmount: Number(minOrderAmount) || 0,
      expiresAt: expiresAt || new Date(Date.now() + 86400000 * 30).toISOString(),
      isActive: true,
      createdAt: new Date().toISOString(),
    };

    MOCK_PROMOS.unshift(newPromo);

    return NextResponse.json({
      success: true,
      message: `Promo code "${newPromo.code}" created successfully.`,
      data: newPromo,
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to process promo code operation." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const { promoId, isActive } = body;

    const promo = MOCK_PROMOS.find((p) => p.id === promoId);
    if (!promo) {
      return NextResponse.json({ success: false, message: "Promo code not found." }, { status: 404 });
    }

    promo.isActive = Boolean(isActive);

    return NextResponse.json({
      success: true,
      message: `Promo code "${promo.code}" ${promo.isActive ? "activated" : "deactivated"}.`,
      data: promo,
    });
  } catch {
    return NextResponse.json({ success: false, message: "Failed to update promo status." }, { status: 400 });
  }
}