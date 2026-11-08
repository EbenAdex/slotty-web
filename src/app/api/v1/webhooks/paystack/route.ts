import { NextResponse } from "next/server";
import crypto from "crypto";
import { MOCK_WEBHOOK_LOGS, PaystackWebhookLog } from "@/lib/webhooksStore";
import { MOCK_TICKETS } from "@/lib/ticketsStore";
import { MOCK_PAYOUTS } from "@/lib/payoutsStore";

export async function POST(request: Request) {
  try {
    const bodyText = await request.text();
    const paystackSignature = request.headers.get("x-paystack-signature");
    const paystackSecret = process.env.PAYSTACK_SECRET_KEY || "sk_test_slotty_mock_key_9981";

    // Validate Paystack HMAC SHA512 signature in production
    if (process.env.NODE_ENV === "production" && paystackSignature) {
      const hash = crypto.createHmac("sha512", paystackSecret).update(bodyText).digest("hex");
      if (hash !== paystackSignature) {
        return NextResponse.json({ success: false, message: "Invalid Paystack signature" }, { status: 401 });
      }
    }

    const payload = JSON.parse(bodyText);
    const { event, data } = payload;

    const newLog: PaystackWebhookLog = {
      id: "wh-log-" + Math.random().toString(36).substring(2, 7),
      event,
      reference: data?.reference || "REF-" + Date.now(),
      amount: data?.amount ? data.amount / 100 : 0, // Paystack amounts are in kobo
      payload: data || {},
      receivedAt: new Date().toISOString(),
      status: "PROCESSED",
    };

    // 1. Process Ticket Purchase Webhook (`charge.success`)
    if (event === "charge.success") {
      const orderRef = data?.reference;
      const ticket = MOCK_TICKETS.find((t) => t.orderReference === orderRef);
      if (ticket) {
        ticket.status = "VALID";
      }
    }

    // 2. Process Host Payout Settlement Webhook (`transfer.success`)
    if (event === "transfer.success") {
      const payoutRef = data?.reference;
      const payout = MOCK_PAYOUTS.find((p) => p.reference === payoutRef);
      if (payout) {
        payout.status = "PAID";
        payout.completedAt = new Date().toISOString();
      }
    }

    MOCK_WEBHOOK_LOGS.unshift(newLog);

    return NextResponse.json({
      success: true,
      message: `Webhook event "${event}" processed successfully.`,
      logId: newLog.id,
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to process Paystack webhook payload." },
      { status: 400 }
    );
  }
}

export async function GET() {
  return NextResponse.json({
    success: true,
    data: MOCK_WEBHOOK_LOGS,
  });
}