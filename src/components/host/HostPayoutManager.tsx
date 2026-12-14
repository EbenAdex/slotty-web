"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Landmark,
  ArrowUpRight,
  CheckCircle2,
  ShieldCheck,
  Download,
  Loader2,
  RefreshCw,
  AlertCircle,
  Clock,
  Lock,
  RotateCcw,
} from "lucide-react";
import { BankDetails, PayoutRecord } from "@/lib/payoutsStore";
import {
  confirmHostRefund,
  EventEscrowItemDto,
  getHostPayoutBalance,
  getHostPayoutHistory,
  getHostRefunds,
  getMyHostProfile,
  getNigerianBanks,
  HostPayoutBalanceDto,
  HostPayoutItemDto,
  HostProfileDto,
  HostRefundItemDto,
  linkHostBankAccount,
  NigerianBankDto,
  requestHostPayout,
} from "@/lib/slotty-host-events";
import { formatCurrency, formatDate } from "@/lib/utils";

interface HostPayoutManagerProps {
  bankDetails?: BankDetails;
  summary?: {
    totalGross: number;
    totalFees: number;
    totalNet: number;
    totalSettled: number;
    availableBalance: number;
  };
  initialPayouts?: PayoutRecord[];
}

const FALLBACK_BANKS: NigerianBankDto[] = [
  { name: "Access Bank", code: "044" },
  { name: "First Bank of Nigeria", code: "011" },
  { name: "Guaranty Trust Bank", code: "058" },
  { name: "Kuda Bank", code: "50211" },
  { name: "Moniepoint MFB", code: "50515" },
  { name: "United Bank For Africa", code: "033" },
  { name: "Zenith Bank", code: "057" },
];

function unwrapItems<T>(res: T[] | { items?: T[] } | null | undefined): T[] {
  if (!res) return [];
  return Array.isArray(res) ? res : res.items || [];
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === "object" && "message" in err && typeof err.message === "string") {
    return err.message;
  }
  return fallback;
}

export function HostPayoutManager({
  bankDetails,
  summary,
  initialPayouts = [],
}: HostPayoutManagerProps) {
  const [profile, setProfile] = useState<HostProfileDto | null>(null);
  const [banks, setBanks] = useState<NigerianBankDto[]>(FALLBACK_BANKS);
  const [balance, setBalance] = useState<HostPayoutBalanceDto | null>(null);
  const [livePayouts, setLivePayouts] = useState<HostPayoutItemDto[] | null>(null);
  const [refunds, setRefunds] = useState<HostRefundItemDto[]>([]);

  const [selectedBankCode, setSelectedBankCode] = useState<string>(
    bankDetails?.bankCode || "058"
  );
  const [accountNumber, setAccountNumber] = useState<string>(
    bankDetails?.accountNumber || ""
  );
  const [withdrawNaira, setWithdrawNaira] = useState<string>("");
  const [refundNotes, setRefundNotes] = useState<Record<string, string>>({});

  const [isLoading, setIsLoading] = useState(true);
  const [isVerifyingBank, setIsVerifyingBank] = useState(false);
  const [isRequestingPayout, setIsRequestingPayout] = useState(false);
  const [confirmingRefundId, setConfirmingRefundId] = useState<string | null>(null);

  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [warningMsg, setWarningMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadFinanceData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [profileRes, banksRes, balanceRes, payoutsRes, refundsRes] =
        await Promise.allSettled([
          getMyHostProfile(),
          getNigerianBanks(),
          getHostPayoutBalance(),
          getHostPayoutHistory({ limit: 50 }),
          getHostRefunds({ limit: 30 }),
        ]);

      if (banksRes.status === "fulfilled" && banksRes.value.length > 0) {
        setBanks(banksRes.value);
      }

      if (profileRes.status === "fulfilled") {
        const p = profileRes.value;
        setProfile(p);
        if (p.bankDetails?.bankName && banksRes.status === "fulfilled") {
          const match = banksRes.value.find(
            (b) => b.name.toLowerCase() === p.bankDetails!.bankName.toLowerCase()
          );
          if (match) setSelectedBankCode(match.code);
        }
      }

      if (balanceRes.status === "fulfilled") {
        const bal = balanceRes.value;
        setBalance(bal);
        const maxMinor =
          bal.availableMinor > 0
            ? bal.availableMinor
            : bal.earlyAvailableMinor > 0
            ? bal.earlyAvailableMinor
            : 0;
        setWithdrawNaira(maxMinor > 0 ? String(Math.floor(maxMinor / 100)) : "");
      }

      if (payoutsRes.status === "fulfilled") {
        setLivePayouts(unwrapItems(payoutsRes.value));
      }

      if (refundsRes.status === "fulfilled") {
        setRefunds(unwrapItems(refundsRes.value));
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFinanceData();
  }, [loadFinanceData]);

  const availableNaira = balance
    ? balance.availableMinor / 100
    : summary?.availableBalance ?? 0;
  const earlyAvailableNaira = balance ? balance.earlyAvailableMinor / 100 : 0;
  const pendingEscrowNaira = balance ? balance.pendingReleaseMinor / 100 : 0;
  const paidOutNaira = balance ? balance.paidOutMinor / 100 : summary?.totalSettled ?? 0;
  const totalEarnedNaira = balance ? balance.totalEarnedMinor / 100 : summary?.totalNet ?? 0;
  const inFlightNaira = balance ? balance.inFlightPayoutsMinor / 100 : 0;
  const owedNaira = balance ? balance.owedMinor / 100 : 0;

  const hasLinkedBank = Boolean(
    profile?.recipientCode || profile?.bankDetails?.accountNumberLast4 || bankDetails?.isVerified
  );
  const linkedBankName =
    profile?.bankDetails?.bankName || bankDetails?.bankName || "Not linked";
  const linkedAccountLast4 =
    profile?.bankDetails?.accountNumberLast4 ||
    (bankDetails?.accountNumber ? bankDetails.accountNumber.slice(-4) : "");
  const linkedAccountName =
    profile?.bankDetails?.accountName ||
    profile?.accountName ||
    bankDetails?.accountName ||
    "";

  const handleBankVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMsg(null);
    setWarningMsg(null);
    setErrorMsg(null);

    const cleanedNuban = accountNumber.replace(/\D/g, "");
    if (cleanedNuban.length !== 10) {
      setErrorMsg("Enter a valid 10-digit NUBAN account number.");
      return;
    }

    setIsVerifyingBank(true);
    try {
      const result = await linkHostBankAccount({
        bankCode: selectedBankCode,
        accountNumber: cleanedNuban,
      });

      if (result.status === "LINKED") {
        setSuccessMsg(
          `Bank account verified and linked: ${result.accountName} (${result.bankName} ••••${result.accountNumberLast4}).`
        );
      } else {
        setSuccessMsg(
          `Bank change submitted for ${result.accountName} (${result.bankName} ••••${result.accountNumberLast4}). Pending super-admin approval.`
        );
      }

      if (!result.nameMatches) {
        setWarningMsg(
          "Resolved bank account name does not closely match your legal, display, or organisation name—an admin may review this before payout."
        );
      }

      setAccountNumber("");
      await loadFinanceData();
    } catch (err) {
      setErrorMsg(
        getErrorMessage(err, "Unable to verify bank account with Paystack. Check the bank and NUBAN.")
      );
    } finally {
      setIsVerifyingBank(false);
    }
  };

  const handlePayoutRequest = async () => {
    setSuccessMsg(null);
    setWarningMsg(null);
    setErrorMsg(null);

    const parsedNaira = Number(withdrawNaira);
    if (!Number.isFinite(parsedNaira) || parsedNaira <= 0) {
      setErrorMsg("Enter a valid payout amount in Naira.");
      return;
    }

    const amountMinor = Math.round(parsedNaira * 100);
    setIsRequestingPayout(true);
    try {
      const created = await requestHostPayout(amountMinor);
      setSuccessMsg(
        `Payout request ${created.reference} (${formatCurrency(
          created.amountMinor / 100
        )}) submitted to ${created.bankName} ••••${created.accountNumberLast4}.`
      );
      await loadFinanceData();
    } catch (err) {
      setErrorMsg(
        getErrorMessage(
          err,
          "Payout request failed. Ensure your bank account is linked and the amount meets the minimum threshold."
        )
      );
    } finally {
      setIsRequestingPayout(false);
    }
  };

  const handleConfirmRefund = async (refundId: string) => {
    setSuccessMsg(null);
    setErrorMsg(null);
    setConfirmingRefundId(refundId);
    try {
      const note = refundNotes[refundId];
      const updated = await confirmHostRefund(refundId, note);
      setRefunds((prev) => prev.map((r) => (r.id === refundId ? updated : r)));
      setSuccessMsg(
        `Refund for order ${updated.orderReference} confirmed (${updated.status}).`
      );
      await loadFinanceData();
    } catch (err) {
      setErrorMsg(getErrorMessage(err, "Could not confirm refund request."));
    } finally {
      setConfirmingRefundId(null);
    }
  };

  const exportPayoutsCSV = () => {
    const rowsData =
      livePayouts !== null
        ? livePayouts.map((p) => ({
            reference: p.reference,
            label: p.isEarly ? "Early Escrow Payout" : "Event Escrow Payout",
            amountNaira: p.amountMinor / 100,
            status: p.status,
            bank: `${p.bankName} (****${p.accountNumberLast4})`,
            date: formatDate(p.requestedAt),
          }))
        : initialPayouts.map((p) => ({
            reference: p.reference,
            label: p.eventTitle,
            amountNaira: p.netPayout,
            status: p.status,
            bank: p.bankAccount,
            date: formatDate(p.initiatedAt),
          }));

    const headers = [
      "Reference,Description,Net Payout (NGN),Status,Bank Account,Date Requested",
    ];
    const rows = rowsData.map(
      (r) =>
        `"${r.reference}","${r.label}",${r.amountNaira},"${r.status}","${r.bank}","${r.date}"`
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

  const maxWithdrawableNaira =
    availableNaira > 0
      ? availableNaira
      : profile?.earlyPayoutEnabled && earlyAvailableNaira > 0
      ? earlyAvailableNaira
      : 0;

  return (
    <div className="space-y-8">
      {/* Status Banners */}
      {successMsg && (
        <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-2xl text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 flex-shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {warningMsg && (
        <div className="p-4 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-2xl text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 text-amber-600 flex-shrink-0" />
          <span>{warningMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-2xl text-xs text-rose-800 dark:text-rose-200 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 text-rose-600 flex-shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {owedNaira > 0 && (
        <div className="p-4 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-2xl text-xs text-rose-800 dark:text-rose-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-rose-600 flex-shrink-0" />
            <span>
              Outstanding refund/dispute recovery balance:{" "}
              <strong>{formatCurrency(owedNaira)}</strong>. New ticket sales route to
              escrow until repaid.
            </span>
          </div>
        </div>
      )}

      {/* Balance & Escrow Overview Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-slate-900 text-white p-6 rounded-3xl shadow-xl space-y-3 relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400">
              Available for Payout
            </span>
            <span className="bg-emerald-500/20 text-emerald-400 text-[10px] font-bold px-2.5 py-0.5 rounded-full border border-emerald-500/30">
              {maxWithdrawableNaira > 0 ? "Released Escrow" : "Awaiting Release"}
            </span>
          </div>

          <div>
            <p className="text-3xl font-black text-white">
              {formatCurrency(availableNaira)}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              Net of 5% Slotty commission
              {profile?.earlyPayoutEnabled && earlyAvailableNaira > 0
                ? ` • Early available: ${formatCurrency(earlyAvailableNaira)}`
                : ""}
            </p>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <input
              type="number"
              min={1}
              step="any"
              placeholder="Amount (NGN)"
              value={withdrawNaira}
              onChange={(e) => setWithdrawNaira(e.target.value)}
              disabled={maxWithdrawableNaira <= 0 || !hasLinkedBank}
              className="w-32 px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50"
            />
            <button
              type="button"
              onClick={handlePayoutRequest}
              disabled={
                isRequestingPayout || maxWithdrawableNaira <= 0 || !hasLinkedBank
              }
              className="flex-1 flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2.5 px-3 rounded-xl text-xs transition-colors disabled:opacity-50"
            >
              {isRequestingPayout ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  <ArrowUpRight className="h-4 w-4" />
                  <span>Request Payout</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Held in Event Escrow
            </span>
            <Lock className="h-4 w-4 text-amber-500" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 dark:text-white">
            {formatCurrency(pendingEscrowNaira)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Releases {balance?.holdHoursAfterEventEnd ?? 24}h after event ends
            {inFlightNaira > 0
              ? ` • ${formatCurrency(inFlightNaira)} payout in progress`
              : ""}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Total Net Earned / Settled
            </span>
            {profile?.instantSettlement && (
              <span className="bg-indigo-100 text-indigo-800 text-[10px] font-bold px-2 py-0.5 rounded-full">
                Instant Split Active
              </span>
            )}
          </div>
          <p className="text-2xl font-extrabold text-emerald-600">
            {formatCurrency(totalEarnedNaira)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Paid out: {formatCurrency(paidOutNaira)}
            {balance && balance.directSettledMinor > 0
              ? ` • Direct settled: ${formatCurrency(balance.directSettledMinor / 100)}`
              : ""}
          </p>
        </div>
      </div>

      {/* Per-Event Escrow Schedule */}
      {balance && balance.events.length > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
          <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white text-base">
                Event Escrow Breakdown
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Live net ticket allocations held per event after 5% commission and refunds.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadFinanceData()}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {balance.events.map((ev: EventEscrowItemDto) => (
              <div
                key={ev.eventId}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-slate-900 dark:text-white">
                      {ev.title}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                        ev.state === "RELEASED"
                          ? "bg-emerald-100 text-emerald-800"
                          : ev.state === "FROZEN"
                          ? "bg-rose-100 text-rose-800"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {ev.state}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    <span>
                      {ev.releasesAt
                        ? `Release date: ${formatDate(ev.releasesAt)}`
                        : "Escrow frozen pending review"}
                    </span>
                  </p>
                </div>

                <div className="text-right space-y-0.5">
                  <p className="font-extrabold text-slate-900 dark:text-white text-sm">
                    {formatCurrency(ev.escrowBalanceMinor / 100)}
                  </p>
                  {ev.pendingRefundsMinor > 0 && (
                    <p className="text-[10px] text-amber-600">
                      Pending refunds: {formatCurrency(ev.pendingRefundsMinor / 100)}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Linked Bank Account Settings */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-6 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-2">
            <Landmark className="h-5 w-5 text-emerald-600" />
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white text-base">
                Settlement Bank Account
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Required before publishing paid events. Account name must match your host profile.
              </p>
            </div>
          </div>
          {hasLinkedBank ? (
            <span className="inline-flex items-center gap-1 bg-emerald-100 text-emerald-800 text-[10px] font-bold px-3 py-1 rounded-full">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Paystack Recipient Linked</span>
            </span>
          ) : (
            <span className="bg-amber-100 text-amber-800 text-[10px] font-bold px-3 py-1 rounded-full">
              Required for Paid Events
            </span>
          )}
        </div>

        {hasLinkedBank && (
          <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 text-xs flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 text-slate-700 dark:text-slate-300">
            <div>
              <span className="text-slate-500 dark:text-slate-400">Active Payout Account: </span>
              <strong className="font-bold text-slate-900 dark:text-white">
                {linkedBankName} {linkedAccountLast4 ? `(••••${linkedAccountLast4})` : ""}
              </strong>
            </div>
            {linkedAccountName && (
              <div>
                <span className="text-slate-500 dark:text-slate-400">Account Name: </span>
                <strong className="font-bold text-slate-900 dark:text-white">
                  {linkedAccountName}
                </strong>
              </div>
            )}
          </div>
        )}

        <form onSubmit={handleBankVerification} className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Bank Name
            </label>
            <select
              value={selectedBankCode}
              onChange={(e) => setSelectedBankCode(e.target.value)}
              className="w-full px-4 py-2.5 bg-white dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              {banks.map((b, idx) => (
                <option key={`${b.code}-${idx}`} value={b.code}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              NUBAN Account Number (10 Digits)
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={10}
              placeholder="0123456789"
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ""))}
              className="w-full px-4 py-2.5 bg-white dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              required
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={isVerifyingBank}
              className="w-full flex items-center justify-center gap-2 bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 text-white font-bold py-2.5 px-4 rounded-xl text-xs transition-colors disabled:opacity-50"
            >
              {isVerifyingBank ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>{hasLinkedBank ? "Request Bank Change" : "Verify & Link Bank"}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Buyer Refund Requests (Host In-App Confirmation) */}
      {refunds.length > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
          <div className="p-5 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <RotateCcw className="h-4 w-4 text-amber-600" />
              <h3 className="font-bold text-slate-900 dark:text-white text-base">
                Buyer Refund Requests
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Confirming a buyer refund deducts from your event escrow and auto-approves when covered.
            </p>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {refunds.map((rf) => (
              <div
                key={rf.id}
                className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-bold text-slate-900 dark:text-white">
                      {rf.orderReference}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                        rf.status === "PROCESSED" || rf.status === "APPROVED"
                          ? "bg-emerald-100 text-emerald-800"
                          : rf.status === "REJECTED" || rf.status === "FAILED"
                          ? "bg-rose-100 text-rose-800"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {rf.status}
                    </span>
                    {rf.hostVerified && (
                      <span className="bg-blue-100 text-blue-800 text-[10px] font-bold px-2 py-0.5 rounded-full">
                        Host Confirmed
                      </span>
                    )}
                  </div>
                  <p className="font-semibold text-slate-800 dark:text-slate-200">
                    {rf.eventTitle || "Event"} • {rf.ticketIds.length} ticket(s)
                  </p>
                  <p className="text-slate-600 dark:text-slate-400">Reason: {rf.reason}</p>
                  <p className="text-[11px] text-slate-500">
                    Buyer refund: <strong>{formatCurrency(rf.amountMinor / 100)}</strong> •
                    Escrow deduction:{" "}
                    <strong>{formatCurrency(rf.hostDeductionMinor / 100)}</strong>
                  </p>
                </div>

                {rf.status === "REQUESTED" && !rf.hostVerified && (
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <input
                      type="text"
                      placeholder="Optional confirmation note..."
                      value={refundNotes[rf.id] || ""}
                      onChange={(e) =>
                        setRefundNotes((prev) => ({ ...prev, [rf.id]: e.target.value }))
                      }
                      className="px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => void handleConfirmRefund(rf.id)}
                      disabled={confirmingRefundId === rf.id}
                      className="inline-flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-4 py-2 rounded-xl text-xs transition-colors disabled:opacity-50"
                    >
                      {confirmingRefundId === rf.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Confirm Refund</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Payout History Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-slate-900 dark:text-white text-base">
              Settlement History
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Record of all escrow payout requests and Paystack transfers.
            </p>
          </div>

          <button
            type="button"
            onClick={exportPayoutsCSV}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 px-3.5 py-2 rounded-xl border border-emerald-200 dark:border-emerald-800 transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export Statement (.CSV)</span>
          </button>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {livePayouts !== null ? (
            livePayouts.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No payout requests yet. Once an event ends and its escrow hold clears, you
                can withdraw your released balance above.
              </div>
            ) : (
              livePayouts.map((payout) => (
                <div
                  key={payout.id}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-colors text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        {payout.reference}
                      </span>
                      <span
                        className={`font-bold text-[10px] px-2.5 py-0.5 rounded-full ${
                          payout.status === "PAID"
                            ? "bg-emerald-100 text-emerald-800"
                            : payout.status === "REJECTED" || payout.status === "FAILED"
                            ? "bg-rose-100 text-rose-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {payout.status}
                      </span>
                      {payout.isEarly && (
                        <span className="bg-indigo-100 text-indigo-800 text-[10px] font-bold px-2 py-0.5 rounded-full">
                          Early Payout
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {formatDate(payout.requestedAt)} • {payout.bankName} (••••
                      {payout.accountNumberLast4}) — {payout.accountName}
                    </p>
                    {(payout.decisionNote || payout.failureReason) && (
                      <p className="text-[11px] text-rose-600">
                        {payout.failureReason || payout.decisionNote}
                      </p>
                    )}
                  </div>

                  <div className="text-right space-y-0.5">
                    <p className="font-extrabold text-slate-900 dark:text-white text-sm">
                      {formatCurrency(payout.amountMinor / 100)}
                    </p>
                    {payout.paidAt && (
                      <p className="text-[10px] text-emerald-600">
                        Paid {formatDate(payout.paidAt)}
                      </p>
                    )}
                  </div>
                </div>
              ))
            )
          ) : (
            initialPayouts.map((payout) => (
              <div
                key={payout.id}
                className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/50 transition-colors text-xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-slate-900">
                      {payout.reference}
                    </span>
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
                  <p className="font-extrabold text-slate-900 text-sm">
                    {formatCurrency(payout.netPayout)}
                  </p>
                  <p className="text-[10px] text-slate-400">
                    Gross: {formatCurrency(payout.grossAmount)} | Fee:{" "}
                    {formatCurrency(payout.platformFee)}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}