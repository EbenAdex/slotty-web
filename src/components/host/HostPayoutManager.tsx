"use client";

import { useState } from "react";
import { Landmark, ArrowUpRight, CheckCircle2, ShieldCheck, Download, Loader2, Building2, RefreshCw } from "lucide-react";
import { BankDetails, PayoutRecord } from "@/lib/payoutsStore";
import { formatCurrency, formatDate } from "@/lib/utils";

interface HostPayoutManagerProps {
  bankDetails: BankDetails;
  summary: {
    totalGross: number;
    totalFees: number;
    totalNet: number;
    totalSettled: number;
    availableBalance: number;
  };
  initialPayouts: PayoutRecord[];
}

const NIGERIAN_BANKS = [
  { name: "Guaranty Trust Bank (GTB)", code: "058" },
  { name: "Zenith Bank", code: "057" },
  { name: "Access Bank", code: "044" },
  { name: "First Bank of Nigeria", code: "011" },
  { name: "Kuda Microfinance Bank", code: "50211" },
  { name: "Moniepoint MFB", code: "50515" },
];

export function HostPayoutManager({ bankDetails, summary, initialPayouts }: HostPayoutManagerProps) {
  const [bank, setBank] = useState<BankDetails>(bankDetails);
  const [payouts, setPayouts] = useState<PayoutRecord[]>(initialPayouts);
  const [availableBalance, setAvailableBalance] = useState(summary.availableBalance);
  const [accountNumber, setAccountNumber] = useState(bankDetails.accountNumber);
  const [selectedBankName, setSelectedBankName] = useState(bankDetails.bankName);
  const [isVerifyingBank, setIsVerifyingBank] = useState(false);
  const [isRequestingPayout, setIsRequestingPayout] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleBankVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsVerifyingBank(true);
    setSuccessMsg(null);

    try {
      const selectedBankObj = NIGERIAN_BANKS.find((b) => b.name === selectedBankName);
      const res = await fetch("/api/v1/host/payouts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "VERIFY_BANK",
          accountNumber,
          bankName: selectedBankName,
          bankCode: selectedBankObj?.code || "058",
        }),
      });

      const data = await res.json();
      if (data.success) {
        setBank(data.data);
        setSuccessMsg("Bank details verified & linked to NIBSS automated settlement!");
      }
    } finally {
      setIsVerifyingBank(false);
    }
  };

  const handlePayoutRequest = async () => {
    setIsRequestingPayout(true);
    setSuccessMsg(null);

    try {
      const res = await fetch("/api/v1/host/payouts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "REQUEST_PAYOUT" }),
      });

      const data = await res.json();
      if (data.success) {
        setPayouts((prev) => [data.data, ...prev]);
        setAvailableBalance((prev) => Math.max(0, prev - data.data.netPayout));
        setSuccessMsg("Payout initiated successfully! Funds dispatched to linked bank account.");
      }
    } finally {
      setIsRequestingPayout(false);
    }
  };

  const exportPayoutsCSV = () => {
    const headers = ["Reference,Event Title,Gross Amount (NGN),Platform Fee (0.5% + N50),Net Payout (NGN),Status,Bank Account,Date Initiated"];
    const rows = payouts.map(
      (p) =>
        `"${p.reference}","${p.eventTitle}",${p.grossAmount},${p.platformFee},${p.netPayout},"${p.status}","${p.bankAccount}","${formatDate(p.initiatedAt)}"`
    );

    const csvContent = "data:text/csv;charset=utf-8," + [headers, ...rows].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Slotty-Host-Payout-Statement-${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-8">
      {/* Top Banner Status */}
      {successMsg && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 flex-shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Balance & Revenue Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-slate-900 text-white p-6 rounded-3xl shadow-xl space-y-3 relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400">Available Balance</span>
            <span className="bg-emerald-500/20 text-emerald-400 text-[10px] font-bold px-2.5 py-0.5 rounded-full border border-emerald-500/30">
              Ready for Payout
            </span>
          </div>
          <div>
            <p className="text-3xl font-black text-white">{formatCurrency(availableBalance)}</p>
            <p className="text-[11px] text-slate-400 mt-1">Platform fee auto-deducted (0.5% + ₦50)</p>
          </div>

          <button
            onClick={handlePayoutRequest}
            disabled={isRequestingPayout || availableBalance <= 0 || !bank.isVerified}
            className="w-full flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2.5 px-4 rounded-xl text-xs transition-colors disabled:opacity-50 mt-2"
          >
            {isRequestingPayout ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <>
                <ArrowUpRight className="h-4 w-4" />
                <span>Withdraw to Linked Bank</span>
              </>
            )}
          </button>
        </div>

        <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-2">
          <span className="text-xs font-semibold text-slate-500">Total Net Settled</span>
          <p className="text-2xl font-extrabold text-slate-900">{formatCurrency(summary.totalSettled)}</p>
          <p className="text-[11px] text-slate-500">Dispatched to host bank accounts</p>
        </div>

        <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-2">
          <span className="text-xs font-semibold text-slate-500">Platform Fees Deducted</span>
          <p className="text-2xl font-extrabold text-emerald-600">{formatCurrency(summary.totalFees)}</p>
          <p className="text-[11px] text-slate-500">Strict 0.5% + ₦50 transparent pricing</p>
        </div>
      </div>

      {/* Linked Bank Account Settings */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-6 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2">
            <Landmark className="h-5 w-5 text-emerald-600" />
            <h3 className="font-bold text-slate-900 text-base">Settlement Bank Account</h3>
          </div>
          {bank.isVerified ? (
            <span className="inline-flex items-center gap-1 bg-emerald-100 text-emerald-800 text-[10px] font-bold px-3 py-1 rounded-full">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>NIBSS Verified</span>
            </span>
          ) : (
            <span className="bg-amber-100 text-amber-800 text-[10px] font-bold px-3 py-1 rounded-full">
              Unverified
            </span>
          )}
        </div>

        <form onSubmit={handleBankVerification} className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">Bank Name</label>
            <select
              value={selectedBankName}
              onChange={(e) => setSelectedBankName(e.target.value)}
              className="w-full px-4 py-2.5 bg-white rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              {NIGERIAN_BANKS.map((b, idx) => (
            <option key={`${b.code}-${idx}`} value={b.name}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">NUBAN Account Number (10 Digits)</label>
            <input
              type="text"
              maxLength={10}
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              className="w-full px-4 py-2.5 bg-white rounded-xl border border-slate-200 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-emerald-600"
              required
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={isVerifyingBank}
              className="w-full flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 text-white font-bold py-2.5 px-4 rounded-xl text-xs transition-colors disabled:opacity-50"
            >
              {isVerifyingBank ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Verify Account</span>
                </>
              )}
            </button>
          </div>
        </form>

        {bank.isVerified && (
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs flex justify-between items-center text-slate-700">
            <span>Verified Account Holder Name:</span>
            <strong className="font-bold text-slate-900">{bank.accountName}</strong>
          </div>
        )}
      </div>

      {/* Payout History Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm space-y-0">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-slate-900 text-base">Settlement History</h3>
            <p className="text-xs text-slate-500">Record of all past automated disbursements and withdrawals.</p>
          </div>

          <button
            onClick={exportPayoutsCSV}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-3.5 py-2 rounded-xl border border-emerald-200 transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export Statement (.CSV)</span>
          </button>
        </div>

        <div className="divide-y divide-slate-100">
          {payouts.map((payout) => (
            <div key={payout.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/50 transition-colors text-xs">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-slate-900">{payout.reference}</span>
                  <span
                    className={`font-bold text-[10px] px-2.5 py-0.5 rounded-full ${
                      payout.status === "PAID"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {payout.status}
                  </span>
                </div>
                <p className="font-semibold text-slate-800">{payout.eventTitle}</p>
                <p className="text-[11px] text-slate-500">
                  {formatDate(payout.initiatedAt)} • Sent to {payout.bankAccount}
                </p>
              </div>

              <div className="text-right space-y-0.5">
                <p className="font-extrabold text-slate-900 text-sm">{formatCurrency(payout.netPayout)}</p>
                <p className="text-[10px] text-slate-400">
                  Gross: {formatCurrency(payout.grossAmount)} | Fee: {formatCurrency(payout.platformFee)}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}