"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Wallet,
  Check,
  X,
  Loader2,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api-client";
import {
  getAdminHostPayoutBalance,
  decideAdminPayout,
} from "@/lib/slotty-admin-api";
import { formatNairaFromMinor } from "@/types/api";

interface AdminPayoutItem {
  id: string;
  hostId?: string;
  hostName?: string;
  amountMinor: number;
  status: string;
  bankName?: string;
  accountNumber?: string;
  createdAt?: string;
}

function toPayoutList(res: unknown): AdminPayoutItem[] {
  if (Array.isArray(res)) return res as AdminPayoutItem[];
  if (res && typeof res === "object") {
    const obj = res as Record<string, unknown>;
    if (Array.isArray(obj.items)) return obj.items as AdminPayoutItem[];
    if (Array.isArray(obj.payouts)) return obj.payouts as AdminPayoutItem[];
  }
  return [];
}

export default function AdminPayoutsPage() {
  const [payouts, setPayouts] = useState<AdminPayoutItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [bannerErr, setBannerErr] = useState<string | null>(null);
  const [hostBalanceInfo, setHostBalanceInfo] = useState<{
    hostId: string;
    data: Record<string, unknown>;
  } | null>(null);

  const loadPayouts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<unknown>("/api/v1/admin/payouts");
      setPayouts(toPayoutList(res));
    } catch (err) {
      setBannerErr(err instanceof ApiError ? err.message : "Failed to load payouts.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPayouts();
  }, [loadPayouts]);

  const handleInspectBalance = async (hostId: string) => {
    setBannerErr(null);
    setBusyKey(`bal-${hostId}`);
    try {
      const data = await getAdminHostPayoutBalance(hostId);
      setHostBalanceInfo({
        hostId,
        data: (data as Record<string, unknown>) || {},
      });
    } catch (err) {
      setBannerErr(err instanceof ApiError ? err.message : "Could not load host balance.");
    } finally {
      setBusyKey(null);
    }
  };

  const handleDecision = async (payoutId: string, approve: boolean) => {
    setBannerErr(null);
    setBusyKey(`dec-${payoutId}`);
    try {
      await decideAdminPayout(payoutId, {
        decision: approve ? "APPROVE" : "REJECT",
      });
      setBannerMsg(
        approve
          ? "Payout approved and bank transfer triggered."
          : "Payout request rejected."
      );
      await loadPayouts();
    } catch (err) {
      setBannerErr(err instanceof ApiError ? err.message : "Payout decision failed.");
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6 text-white">
      <div>
        <p className="text-xs font-mono uppercase tracking-wider text-[#9ee04a]">
          Escrow & Bank Settlements
        </p>
        <h1 className="text-2xl font-black tracking-tight mt-0.5">Host Payouts</h1>
      </div>

      {bannerErr && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs font-mono text-rose-300 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{bannerErr}</span>
        </div>
      )}
      {bannerMsg && (
        <div className="rounded-xl border border-[#9ee04a]/40 bg-[#9ee04a]/10 p-3.5 text-xs font-mono text-[#9ee04a] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{bannerMsg}</span>
        </div>
      )}

      {hostBalanceInfo && (
        <div className="rounded-2xl border border-[#9ee04a]/40 bg-[#0f0f0f] p-4 flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
          <div>
            <p className="text-[#9ee04a] font-bold">
              Host Escrow Balance ({hostBalanceInfo.hostId})
            </p>
            <p className="text-white/80 mt-1">
              Available:{" "}
              <strong>
                {formatNairaFromMinor(
                  Number(hostBalanceInfo.data.availableMinor || 0)
                )}
              </strong>{" "}
              • Held / Pending:{" "}
              <strong>
                {formatNairaFromMinor(
                  Number(
                    hostBalanceInfo.data.pendingMinor ??
                      hostBalanceInfo.data.heldMinor ??
                      0
                  )
                )}
              </strong>
            </p>
          </div>
          <button
            type="button"
            onClick={() => setHostBalanceInfo(null)}
            className="rounded-lg border border-white/15 px-3 py-1.5 uppercase text-white/70"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] overflow-hidden">
        {loading ? (
          <div className="py-14 flex items-center justify-center gap-2 text-xs font-mono text-white/60">
            <Loader2 className="h-5 w-5 animate-spin text-[#9ee04a]" />
            <span>Loading payout queue...</span>
          </div>
        ) : payouts.length === 0 ? (
          <p className="py-10 text-center text-xs font-mono text-white/55">
            No payout requests recorded yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="border-b border-white/10 bg-[#141414] text-white/55 uppercase">
                <tr>
                  <th className="py-3 px-4">Host</th>
                  <th className="py-3 px-4">Amount</th>
                  <th className="py-3 px-4">Destination</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {payouts.map((p) => {
                  const st = (p.status || "").toUpperCase();
                  return (
                    <tr key={p.id}>
                      <td className="py-3.5 px-4 font-bold text-white">
                        {p.hostName || p.hostId || p.id}
                      </td>
                      <td className="py-3.5 px-4 text-[#9ee04a] font-bold">
                        {formatNairaFromMinor(p.amountMinor || 0)}
                      </td>
                      <td className="py-3.5 px-4 text-white/70">
                        {[p.bankName, p.accountNumber].filter(Boolean).join(" • ") || "—"}
                      </td>
                      <td className="py-3.5 px-4 uppercase">{st}</td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          {p.hostId && (
                            <button
                              type="button"
                              disabled={busyKey === `bal-${p.hostId}`}
                              onClick={() => handleInspectBalance(p.hostId!)}
                              className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-bold uppercase text-white"
                            >
                              <Wallet className="h-3.5 w-3.5 text-[#9ee04a]" />
                              <span>Balance</span>
                            </button>
                          )}

                          {st === "PENDING" && (
                            <>
                              <button
                                type="button"
                                disabled={busyKey === `dec-${p.id}`}
                                onClick={() => handleDecision(p.id, true)}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#9ee04a] px-2.5 py-1.5 text-[11px] font-extrabold uppercase text-black"
                              >
                                <Check className="h-3.5 w-3.5" />
                                <span>Approve</span>
                              </button>
                              <button
                                type="button"
                                disabled={busyKey === `dec-${p.id}`}
                                onClick={() => handleDecision(p.id, false)}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-bold uppercase text-rose-300"
                              >
                                <X className="h-3.5 w-3.5" />
                                <span>Reject</span>
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}