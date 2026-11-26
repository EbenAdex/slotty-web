"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Landmark,
  ArrowUpRight,
  Loader2,
  CheckCircle2,
  ArrowLeft,
  Wallet,
  ShieldCheck,
} from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api-client";
import { formatNairaFromMinor } from "@/types/api";

interface BankItem {
  code: string;
  name: string;
}

interface HostProfileDto {
  displayName?: string;
  legalName?: string;
  verificationStatus?: string;
  bankAccount?: {
    bankCode?: string;
    bankName?: string;
    accountNumber?: string;
    accountName?: string;
  } | null;
}

interface PayoutBalanceDto {
  availableMinor?: number;
  pendingMinor?: number;
  totalEarnedMinor?: number;
}

interface PayoutItemDto {
  id: string;
  reference?: string;
  amountMinor: number;
  status: string;
  createdAt?: string;
  bankName?: string;
  accountNumber?: string;
}

export default function HostSettlementsPage() {
  const [banks, setBanks] = useState<BankItem[]>([]);
  const [hostProfile, setHostProfile] = useState<HostProfileDto | null>(null);
  const [balance, setBalance] = useState<PayoutBalanceDto>({});
  const [payouts, setPayouts] = useState<PayoutItemDto[]>([]);
  const [loading, setLoading] = useState(true);

  const [bankCode, setBankCode] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [savingBank, setSavingBank] = useState(false);
  const [bankMsg, setBankMsg] = useState<string | null>(null);
  const [bankErr, setBankErr] = useState<string | null>(null);

  const [amountNaira, setAmountNaira] = useState("");
  const [requestingPayout, setRequestingPayout] = useState(false);
  const [payoutMsg, setPayoutMsg] = useState<string | null>(null);
  const [payoutErr, setPayoutErr] = useState<string | null>(null);

  const loadSettlementData = useCallback(async () => {
    setLoading(true);
    try {
      const [banksRes, hostRes, balanceRes, payoutsRes] = await Promise.all([
        apiRequest<BankItem[] | { banks?: BankItem[]; items?: BankItem[] }>(
          "/api/v1/hosts/banks"
        ).catch(() => []),
        apiRequest<HostProfileDto>("/api/v1/hosts/me").catch(() => null),
        apiRequest<PayoutBalanceDto>("/api/v1/host/payouts/balance").catch(() => ({})),
        apiRequest<PayoutItemDto[] | { items?: PayoutItemDto[] }>("/api/v1/host/payouts").catch(
          () => []
        ),
      ]);

      const rawBankList = Array.isArray(banksRes)
        ? banksRes
        : banksRes?.banks || banksRes?.items || [];

      const uniqueBanks = Array.from(
  new Map(
    (Array.isArray(banksRes) ? banksRes : [])
      .filter((b) => b?.code && b?.name)
      .map((b) => [b.code.trim(), { code: b.code.trim(), name: b.name.trim() }])
  ).values()
);
setBanks(uniqueBanks);

      setHostProfile(hostRes);
      if (hostRes?.bankAccount?.bankCode) setBankCode(hostRes.bankAccount.bankCode);
      if (hostRes?.bankAccount?.accountNumber) setAccountNumber(hostRes.bankAccount.accountNumber);

      setBalance(balanceRes || {});
      const payoutList = Array.isArray(payoutsRes) ? payoutsRes : payoutsRes?.items || [];
      setPayouts(payoutList);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettlementData();
  }, [loadSettlementData]);

  const handleSaveBankAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setBankErr(null);
    setBankMsg(null);

    if (!bankCode || accountNumber.trim().length !== 10) {
      setBankErr("Select a Nigerian bank and enter a valid 10-digit NUBAN account number.");
      return;
    }

    setSavingBank(true);
    try {
      await apiRequest("/api/v1/hosts/me/bank-account", {
        method: "POST",
        body: {
          bankCode,
          accountNumber: accountNumber.trim(),
        },
      });
      setBankMsg("NIBSS settlement bank account saved and verified.");
      await loadSettlementData();
    } catch (err) {
      setBankErr(err instanceof ApiError ? err.message : "Could not save bank account details.");
    } finally {
      setSavingBank(false);
    }
  };

  const handleRequestPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    setPayoutErr(null);
    setPayoutMsg(null);

    const naira = Number(amountNaira);
    if (!Number.isFinite(naira) || naira <= 0) {
      setPayoutErr("Enter a valid payout amount in Naira (₦).");
      return;
    }

    const amountMinor = Math.round(naira * 100);
    setRequestingPayout(true);
    try {
      await apiRequest("/api/v1/host/payouts", {
        method: "POST",
        body: { amountMinor },
      });
      setAmountNaira("");
      setPayoutMsg(`Payout request for ${formatNairaFromMinor(amountMinor)} submitted.`);
      await loadSettlementData();
    } catch (err) {
      setPayoutErr(err instanceof ApiError ? err.message : "Payout request failed.");
    } finally {
      setRequestingPayout(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#070707] text-white py-10 px-4">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2 text-xs font-mono text-white/60 hover:text-[#9ee04a] mb-2"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back to Host Dashboard</span>
            </Link>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              NIBSS Payouts &amp; Bank Settlements
            </h1>
          </div>
        </div>

        {loading ? (
          <div className="py-16 flex items-center justify-center gap-2 text-xs font-mono text-white/60">
            <Loader2 className="h-5 w-5 animate-spin text-[#9ee04a]" />
            <span>Loading NIBSS settlement ledger...</span>
          </div>
        ) : (
          <>
            {/* Balance Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-2xl border border-[#9ee04a]/40 bg-[#0f0f0f] p-5 space-y-1">
                <p className="text-xs font-mono uppercase text-[#9ee04a]">Available to Withdraw</p>
                <p className="text-2xl font-black font-mono">
                  {formatNairaFromMinor(balance.availableMinor || 0)}
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-5 space-y-1">
                <p className="text-xs font-mono uppercase text-white/50">Pending Settlement</p>
                <p className="text-2xl font-black font-mono">
                  {formatNairaFromMinor(balance.pendingMinor || 0)}
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-5 space-y-1">
                <p className="text-xs font-mono uppercase text-white/50">Total Net Revenue</p>
                <p className="text-2xl font-black font-mono">
                  {formatNairaFromMinor(balance.totalEarnedMinor || 0)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Bank Account Form */}
              <form
                onSubmit={handleSaveBankAccount}
                className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-6 space-y-4"
              >
                <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase text-[#9ee04a]">
                  <Landmark className="h-4 w-4" />
                  <span>Settlement Bank Account (NUBAN)</span>
                </div>

                {hostProfile?.legalName && (
                  <p className="text-xs text-white/60">
                    Account name must match your verified legal name:{" "}
                    <strong className="text-white">{hostProfile.legalName}</strong>
                  </p>
                )}

                {bankErr && (
                  <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-mono text-rose-300">
                    {bankErr}
                  </div>
                )}
                {bankMsg && (
                  <div className="rounded-xl border border-[#9ee04a]/40 bg-[#9ee04a]/10 p-3 text-xs font-mono text-[#9ee04a] flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>{bankMsg}</span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-mono text-white/75 mb-1">Bank</label>
                  <select
                    required
                    value={bankCode}
                    onChange={(e) => setBankCode(e.target.value)}
                    className="w-full rounded-xl border border-white/15 bg-[#161616] px-3.5 py-2.5 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                  >
                    <option value="">Select Nigerian Bank</option>
                    {banks.map((b, idx) => (
                      <option key={`${b.code}-${idx}`} value={b.code}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-mono text-white/75 mb-1">
                    10-Digit Account Number (NUBAN)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={10}
                    required
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ""))}
                    placeholder="0123456789"
                    className="w-full rounded-xl border border-white/15 bg-[#161616] px-3.5 py-2.5 text-sm font-mono text-white focus:border-[#9ee04a] focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingBank}
                  className="w-full rounded-xl bg-white/10 hover:bg-[#9ee04a] hover:text-black disabled:opacity-50 py-3 text-xs font-mono font-extrabold uppercase tracking-wider text-white transition-colors flex items-center justify-center gap-2"
                >
                  {savingBank ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="h-4 w-4" />
                  )}
                  <span>{savingBank ? "Verifying Account..." : "Save Settlement Account"}</span>
                </button>
              </form>

              {/* Payout Request Form */}
              <form
                onSubmit={handleRequestPayout}
                className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-6 space-y-4"
              >
                <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase text-[#9ee04a]">
                  <Wallet className="h-4 w-4" />
                  <span>Request NIBSS Transfer</span>
                </div>

                <p className="text-xs text-white/60">
                  Withdraw cleared ticket revenue directly to your verified NUBAN bank account.
                </p>

                {payoutErr && (
                  <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-mono text-rose-300">
                    {payoutErr}
                  </div>
                )}
                {payoutMsg && (
                  <div className="rounded-xl border border-[#9ee04a]/40 bg-[#9ee04a]/10 p-3 text-xs font-mono text-[#9ee04a]">
                    {payoutMsg}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-mono text-white/75 mb-1">
                    Amount in Naira (₦)
                  </label>
                  <input
                    type="number"
                    min={100}
                    step="0.01"
                    required
                    value={amountNaira}
                    onChange={(e) => setAmountNaira(e.target.value)}
                    placeholder="25000"
                    className="w-full rounded-xl border border-white/15 bg-[#161616] px-3.5 py-2.5 text-sm font-mono text-white focus:border-[#9ee04a] focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={requestingPayout || (balance.availableMinor || 0) <= 0}
                  className="w-full rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] disabled:opacity-50 py-3 text-xs font-mono font-extrabold uppercase tracking-wider text-black transition-colors flex items-center justify-center gap-2"
                >
                  {requestingPayout ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ArrowUpRight className="h-4 w-4" />
                  )}
                  <span>{requestingPayout ? "Submitting..." : "Request Payout"}</span>
                </button>
              </form>
            </div>

            {/* Payout History */}
            <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-6 space-y-4">
              <h2 className="text-base font-extrabold">Payout History</h2>
              {payouts.length === 0 ? (
                <p className="text-xs font-mono text-white/50">No payout requests submitted yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {payouts.map((p) => (
                    <div
                      key={p.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-xs font-mono"
                    >
                      <div>
                        <p className="font-bold text-white">
                          {formatNairaFromMinor(p.amountMinor)}
                        </p>
                        <p className="text-white/50">
                          {p.reference || p.id}{" "}
                          {p.createdAt
                            ? `• ${new Date(p.createdAt).toLocaleDateString("en-NG")}`
                            : ""}
                        </p>
                      </div>
                      <span className="rounded-lg bg-[#9ee04a]/15 border border-[#9ee04a]/40 px-2.5 py-1 text-[11px] font-bold uppercase text-[#9ee04a]">
                        {p.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}