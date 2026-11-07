"use client";

import { useEffect, useState } from "react";
import { Landmark, Loader2 } from "lucide-react";
import { HostPayoutManager } from "@/components/host/HostPayoutManager";
import { BankDetails, PayoutRecord } from "@/lib/payoutsStore";

interface PayoutData {
  bankDetails: BankDetails;
  summary: {
    totalGross: number;
    totalFees: number;
    totalNet: number;
    totalSettled: number;
    availableBalance: number;
  };
  payouts: PayoutRecord[];
}

export default function PayoutsPage() {
  const [data, setData] = useState<PayoutData | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetch("/api/v1/host/payouts")
      .then((res) => res.json())
      .then((res) => {
        if (res.success) setData(res.data);
      })
      .finally(() => setIsLoading(false));
  }, []);

  if (isLoading) {
    return (
      <div className="py-20 text-center space-y-3">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-600 mx-auto" />
        <p className="text-xs text-slate-500">Loading settlement balances & linked bank account...</p>
      </div>
    );
  }

  if (!data) {
    return <div className="py-12 text-center text-xs text-rose-600">Failed to load host payouts data.</div>;
  }

  return (
    <div className="max-w-5xl mx-auto space-y-8 py-6 pb-12">
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <Landmark className="h-6 w-6 text-emerald-600" />
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Payouts & Financial Settlements
          </h1>
        </div>
        <p className="text-xs sm:text-sm text-slate-600">
          Manage linked NUBAN bank accounts, track fee deductions (0.5% + ₦50), and request instant withdrawals.
        </p>
      </div>

      <HostPayoutManager
        bankDetails={data.bankDetails}
        summary={data.summary}
        initialPayouts={data.payouts}
      />
    </div>
  );
}