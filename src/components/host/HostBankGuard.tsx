"use client";

import { useState, useEffect } from "react";
import { Landmark, CheckCircle2, Loader2, ShieldCheck } from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api-client";

interface BankItem {
  code: string;
  name: string;
}

interface HostMeResponse {
  displayName?: string;
  legalName?: string;
  bankAccount?: {
    bankCode?: string;
    bankName?: string;
    accountNumber?: string;
    accountName?: string;
  } | null;
}

interface HostBankGuardProps {
  onBankReady?: (ready: boolean) => void;
}

export function HostBankGuard({ onBankReady }: HostBankGuardProps) {
  const [loading, setLoading] = useState(true);
  const [banks, setBanks] = useState<BankItem[]>([]);
  const [host, setHost] = useState<HostMeResponse | null>(null);

  const [bankCode, setBankCode] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest<HostMeResponse>("/api/v1/hosts/me").catch(() => null),
      apiRequest<BankItem[] | { banks?: BankItem[]; items?: BankItem[] }>(
        "/api/v1/hosts/banks"
      ).catch(() => []),
    ])
      .then(([hostRes, banksRes]) => {
        if (!active) return;
        setHost(hostRes);

        const rawList = Array.isArray(banksRes)
          ? banksRes
          : banksRes?.banks || banksRes?.items || [];

        const uniqueBanks = Array.from(
          new Map(
            rawList
              .filter((b): b is BankItem => Boolean(b?.code && b?.name))
              .map((b) => [b.code.trim(), { code: b.code.trim(), name: b.name.trim() }])
          ).values()
        );
        setBanks(uniqueBanks);

        if (hostRes?.bankAccount?.bankCode && hostRes?.bankAccount?.accountNumber) {
          setBankCode(hostRes.bankAccount.bankCode);
          setAccountNumber(hostRes.bankAccount.accountNumber);
          onBankReady?.(true);
        } else {
          onBankReady?.(false);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [onBankReady]);

  const handleSaveBank = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSavedMsg(null);

    if (!bankCode || accountNumber.length !== 10) {
      setErrorMsg("Select your bank and enter a valid 10-digit NUBAN account number.");
      return;
    }

    setSaving(true);
    try {
      await apiRequest("/api/v1/hosts/me/bank-account", {
        method: "POST",
        body: { bankCode, accountNumber },
      });
      const updated = await apiRequest<HostMeResponse>("/api/v1/hosts/me").catch(() => null);
      if (updated) setHost(updated);
      setSavedMsg("Direct settlement bank account linked. Ticket sales settle straight to this account.");
      onBankReady?.(true);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Failed to verify bank account.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-5 flex items-center gap-2 text-xs font-mono text-white/60">
        <Loader2 className="h-4 w-4 animate-spin text-[#9ee04a]" />
        <span>Checking direct payout bank configuration...</span>
      </div>
    );
  }

  const hasBank = Boolean(host?.bankAccount?.accountNumber);

  return (
    <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-6 space-y-4 text-white">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 text-xs font-mono font-bold uppercase text-[#9ee04a]">
          <Landmark className="h-4 w-4" />
          <span>Direct Settlement Bank Account (Required for Paid Events)</span>
        </div>
        {hasBank && (
          <span className="inline-flex items-center gap-1 rounded-full border border-[#9ee04a]/40 bg-[#9ee04a]/15 px-3 py-1 text-[11px] font-mono font-bold text-[#9ee04a]">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>SPLIT SETTLEMENT ACTIVE</span>
          </span>
        )}
      </div>

      <p className="text-xs text-white/70 leading-relaxed">
        Slotty does not hold your ticket revenue. Ticket face value is routed directly to your
        bank account upon checkout via Paystack Split.
      </p>

      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-mono text-rose-300">
          {errorMsg}
        </div>
      )}
      {savedMsg && (
        <div className="rounded-xl border border-[#9ee04a]/40 bg-[#9ee04a]/10 p-3 text-xs font-mono text-[#9ee04a]">
          {savedMsg}
        </div>
      )}

      <form onSubmit={handleSaveBank} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <select
          required
          value={bankCode}
          onChange={(e) => setBankCode(e.target.value)}
          className="rounded-xl border border-white/15 bg-[#161616] px-3.5 py-2.5 text-xs font-mono text-white focus:border-[#9ee04a] focus:outline-none"
        >
          <option value="">Select Bank</option>
          {banks.map((b, idx) => (
            <option key={`${b.code}-${idx}`} value={b.code}>
              {b.name}
            </option>
          ))}
        </select>

        <input
          type="text"
          inputMode="numeric"
          maxLength={10}
          required
          value={accountNumber}
          onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ""))}
          placeholder="10-digit NUBAN"
          className="rounded-xl border border-white/15 bg-[#161616] px-3.5 py-2.5 text-xs font-mono text-white focus:border-[#9ee04a] focus:outline-none"
        />

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] disabled:opacity-50 px-4 py-2.5 text-xs font-mono font-extrabold uppercase text-black transition-colors"
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <ShieldCheck className="h-4 w-4" />
          )}
          <span>{saving ? "Linking..." : hasBank ? "Update Bank" : "Link Bank Account"}</span>
        </button>
      </form>
    </div>
  );
}