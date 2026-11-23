"use client";

import { useState } from "react";
import { Building2, CheckCircle2, ArrowUpRight, ShieldCheck } from "lucide-react";

const NIGERIAN_BANKS = [
  "Access Bank Plc",
  "Guaranty Trust Bank (GTBank)",
  "Zenith Bank Plc",
  "United Bank for Africa (UBA)",
  "First Bank of Nigeria",
  "Kuda Microfinance Bank",
  "Paystack-Titan Trust",
];

export default function NibssSettlementsPage() {
  const [bankName, setBankName] = useState(NIGERIAN_BANKS[1]);
  const [nuban, setNuban] = useState("0123456789");
  const [accountName, setAccountName] = useState("SLOTTY LIVE EVENTS NIGERIA LTD");
  const [verified, setVerified] = useState(true);
  const [payoutRequested, setPayoutRequested] = useState(false);

  const handleVerify = (e: React.FormEvent) => {
    e.preventDefault();
    if (nuban.length === 10) {
      setVerified(true);
      setAccountName("SLOTTY LIVE EVENTS NIGERIA LTD");
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 py-10 px-4">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="border-b border-slate-200 pb-5">
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">
            NIBSS Payout &amp; Settlement Manager
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Enter your existing 10-digit Nigerian bank account (NUBAN) to withdraw cleared ticket revenue. Platform fee: 0.5% + ₦50 per paid ticket (₦0 for free events).
          </p>
        </div>

        {/* Balance Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-6">
            <p className="text-xs font-mono uppercase text-slate-500">Available for NIBSS Payout</p>
            <p className="text-3xl font-black text-emerald-600 mt-2">₦10,535,750</p>
            <p className="text-xs text-slate-500 mt-1">Net after 0.5% + ₦50 fee</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-6">
            <p className="text-xs font-mono uppercase text-slate-500">Pending Gate Escrow</p>
            <p className="text-3xl font-black text-slate-900 mt-2">₦1,700,650</p>
            <p className="text-xs text-slate-500 mt-1">Releases 24h after event end</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-6">
            <p className="text-xs font-mono uppercase text-slate-500">Total Settled (YTD)</p>
            <p className="text-3xl font-black text-slate-900 mt-2">₦7,134,000</p>
            <p className="text-xs text-slate-500 mt-1">100% NIBSS NIP Instant Success</p>
          </div>
        </div>

        {/* NUBAN Account Verification Form */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Building2 className="h-5 w-5 text-emerald-600" />
              <span>Host Nigerian Bank Account (10-Digit NUBAN)</span>
            </h2>
            {verified && (
              <span className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>NIBSS VERIFIED</span>
              </span>
            )}
          </div>

          <form onSubmit={handleVerify} className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-mono font-bold text-slate-700 mb-1.5">Commercial Bank</label>
              <select
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm text-slate-900"
              >
                {NIGERIAN_BANKS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-mono font-bold text-slate-700 mb-1.5">
                10-Digit Bank Account (NUBAN)
              </label>
              <input
                type="text"
                maxLength={10}
                value={nuban}
                onChange={(e) => {
                  setNuban(e.target.value.replace(/\D/g, ""));
                  setVerified(false);
                }}
                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-mono text-slate-900"
              />
            </div>

            <div className="flex items-end">
              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-mono font-bold uppercase"
              >
                Verify Account Name
              </button>
            </div>
          </form>

          {verified && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs font-mono text-slate-500">Resolved Account Name</p>
                <p className="text-sm font-extrabold text-slate-900">{accountName}</p>
              </div>
              {payoutRequested ? (
                <div className="inline-flex items-center gap-2 text-xs font-mono font-bold text-emerald-700 bg-emerald-100 px-4 py-2.5 rounded-xl">
                  <ShieldCheck className="h-4 w-4" />
                  <span>NIBSS NIP Payout Dispatched!</span>
                </div>
              ) : (
                <button
                  onClick={() => setPayoutRequested(true)}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-mono font-bold uppercase"
                >
                  <span>Initiate Instant Settlement</span>
                  <ArrowUpRight className="h-4 w-4" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}