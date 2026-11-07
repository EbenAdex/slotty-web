import { NextResponse } from "next/server";
import { MOCK_PAYOUTS, getBankDetails, updateBankDetails, PayoutRecord } from "@/lib/payoutsStore";
import { MOCK_EVENTS } from "@/lib/eventsStore";

export async function GET() {
  const bankDetails = getBankDetails();
  const payouts = MOCK_PAYOUTS;

  // Calculate gross sales and net earnings
  let totalGross = 0;
  let totalFees = 0;

  MOCK_EVENTS.forEach((evt) => {
    evt.ticketTiers.forEach((tier) => {
      const gross = tier.soldCount * tier.price;
      const fee = gross > 0 ? Math.round(gross * 0.005 + 50 * tier.soldCount) : 0;
      totalGross += gross;
      totalFees += fee;
    });
  });

  const totalNet = totalGross - totalFees;
  const totalSettled = payouts
    .filter((p) => p.status === "PAID")
    .reduce((acc, p) => acc + p.netPayout, 0);

  const pendingSettlement = totalNet - totalSettled;

  return NextResponse.json({
    success: true,
    data: {
      bankDetails,
      summary: {
        totalGross,
        totalFees,
        totalNet,
        totalSettled,
        availableBalance: Math.max(0, pendingSettlement),
      },
      payouts,
    },
  });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { action, accountNumber, bankName, bankCode } = body;

    // Simulate NIBSS / Paystack Bank Account Lookup Verification
    if (action === "VERIFY_BANK") {
      if (!accountNumber || accountNumber.length !== 10) {
        return NextResponse.json(
          { success: false, message: "NUBAN account number must be exactly 10 digits." },
          { status: 400 }
        );
      }

      const verifiedDetails = {
        bankName: bankName || "Guaranty Trust Bank",
        bankCode: bankCode || "058",
        accountNumber,
        accountName: "SLOTTY AFRICA PROMOTIONS LTD",
        isVerified: true,
      };

      updateBankDetails(verifiedDetails);

      return NextResponse.json({
        success: true,
        message: "Bank account verified successfully via NIBSS lookup.",
        data: verifiedDetails,
      });
    }

    // Process Manual Payout Withdrawal Request
    if (action === "REQUEST_PAYOUT") {
      const bank = getBankDetails();
      if (!bank.isVerified) {
        return NextResponse.json(
          { success: false, message: "Please verify host bank account before requesting payout." },
          { status: 400 }
        );
      }

      const newPayout: PayoutRecord = {
        id: "pay-" + Math.random().toString(36).substring(2, 7),
        reference: "SLT-PAY-" + Math.floor(100000 + Math.random() * 900000),
        eventId: "evt-001",
        eventTitle: "Detty December Wave: Lagos Live",
        grossAmount: 500000,
        platformFee: 2550, // 0.5% + ₦50
        netPayout: 497450,
        status: "PROCESSING",
        bankAccount: `${bank.bankName} (****${bank.accountNumber.slice(-4)})`,
        initiatedAt: new Date().toISOString(),
      };

      MOCK_PAYOUTS.unshift(newPayout);

      return NextResponse.json({
        success: true,
        message: "Payout withdrawal request submitted. Settlement will land in your account within 1 hour.",
        data: newPayout,
      });
    }

    return NextResponse.json({ success: false, message: "Invalid payout action." }, { status: 400 });
  } catch {
    return NextResponse.json(
      { success: false, message: "Failed to process financial payout transaction." },
      { status: 500 }
    );
  }
}