"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Wallet,
  Check,
  X,
  Loader2,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
} from "lucide-react";
import { ApiError } from "@/lib/api-client";
import {
  decideAdminPayout,
  getAdminHostPayoutBalance,
  getAdminPayouts,
} from "@/lib/slotty-admin-api";
import { formatNairaFromMinor } from "@/types/api";

interface AdminPayoutItem {
  id: string;
  reference?: string;
  hostId: string;
  hostName?: string;
  amountMinor: number;
  currency?: string;
  status: string;
  isEarly?: boolean;
  bankName?: string;
  accountNumberLast4?: string;
  accountNumber?: string;
  accountName?: string;
  requestedAt?: string;
  createdAt?: string;
  paidAt?: string | null;
  decisionNote?: string | null;
  failureReason?: string | null;
}

interface HostBalanceBreakdown {
  currency?: string;
  totalEarnedMinor?: number;
  releasedMinor?: number;
  pendingReleaseMinor?: number;
  pendingRefundsMinor?: number;
  paidOutMinor?: number;
  inFlightPayoutsMinor?: number;
  availableMinor?: number;
  earlyAvailableMinor?: number;
  directSettledMinor?: number;
  directDebtMinor?: number;
  owedMinor?: number;
  holdHoursAfterEventEnd?: number;
  events?: Array<{
    eventId: string;
    title: string;
    endAt: string;
    eventStatus: string;
    escrowBalanceMinor: number;
    pendingRefundsMinor: number;
    releasesAt: string | null;
    state: string;
  }>;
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

function getErrMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) return err.message;
  if (err && typeof err === "object" && "message" in err && typeof err.message === "string") {
    return err.message;
  }
  return fallback;
}

export default function AdminPayoutsPage() {
  const [payouts, setPayouts] = useState<AdminPayoutItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [decisionNotes, setDecisionNotes] = useState<Record<string, string>>({});

  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [bannerErr, setBannerErr] = useState<string | null>(null);
  const [hostBalanceInfo, setHostBalanceInfo] = useState<{
    hostId: string;
    data: HostBalanceBreakdown;
  } | null>(null);

  const loadPayouts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getAdminPayouts({
        status: statusFilter || undefined,
        limit: 50,
      });
      setPayouts(toPayoutList(res));
    } catch (err) {
      setBannerErr(getErrMessage(err, "Failed to load payouts."));
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void loadPayouts();
  }, [loadPayouts]);

  const handleInspectBalance = async (hostId: string) => {
    setBannerErr(null);
    setBusyKey(`bal-${hostId}`);
    try {
      const data = await getAdminHostPayoutBalance(hostId);
      setHostBalanceInfo({
        hostId,
        data: (data as HostBalanceBreakdown) || {},
      });
    } catch (err) {
      setBannerErr(getErrMessage(err, "Could not load host balance."));
    } finally {
      setBusyKey(null);
    }
  };

  const handleDecision = async (payoutId: string, approve: boolean) => {
    setBannerErr(null);
    setBannerMsg(null);
    setBusyKey(`dec-${payoutId}`);
    try {
      const note = (decisionNotes[payoutId] || "").trim();
      await decideAdminPayout(payoutId, {
        decision: approve ? "APPROVE" : "REJECT",
        note: note || undefined,
      });
      setBannerMsg(
        approve
          ? "Payout approved and Paystack transfer initiated."
          : "Payout request rejected; funds remain in host balance."
      );
      await loadPayouts();
    } catch (err) {
      setBannerErr(getErrMessage(err, "Payout decision failed."));
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6 text-white">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-wider text-[#9ee04a]">
            Escrow & Bank Settlements
          </p>
          <h1 className="text-2xl font-black tracking-tight mt-0.5">Host Payouts</h1>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#161616] border border-white/15 text-xs font-mono text-white"
          >
            <option value="">All Statuses</option>
            <option value="PENDING">PENDING</option>
            <option value="PROCESSING">PROCESSING</option>
            <option value="PAID">PAID</option>
            <option value="FAILED">FAILED</option>
            <option value="REJECTED">REJECTED</option>
          </select>

          <button
            type="button"
            onClick={() => void loadPayouts()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#141414] px-3.5 py-2 text-xs font-mono font-bold text-white/80 hover:text-white"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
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

      {/* Live Host Escrow Balance Drawer */}
      {hostBalanceInfo && (
        <div className="rounded-2xl border border-[#9ee04a]/40 bg-[#0f0f0f] p-5 space-y-4 text-xs font-mono">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[#9ee04a] font-bold">
                Host Escrow Ledger ({hostBalanceInfo.hostId})
              </p>
              <p className="text-white/80 mt-1">
                Available:{" "}
                <strong className="text-[#9ee04a]">
                  {formatNairaFromMinor(hostBalanceInfo.data.availableMinor ?? 0)}
                </strong>{" "}
                • Early Eligible:{" "}
                <strong>
                  {formatNairaFromMinor(hostBalanceInfo.data.earlyAvailableMinor ?? 0)}
                </strong>{" "}
                • Held in Escrow:{" "}
                <strong>
                  {formatNairaFromMinor(hostBalanceInfo.data.pendingReleaseMinor ?? 0)}
                </strong>{" "}
                • Paid Out:{" "}
                <strong>
                  {formatNairaFromMinor(hostBalanceInfo.data.paidOutMinor ?? 0)}
                </strong>
                {(hostBalanceInfo.data.owedMinor ?? 0) > 0 && (
                  <>
                    {" "}
                    •{" "}
                    <span className="text-rose-400 font-bold">
                      Host Debt: {formatNairaFromMinor(hostBalanceInfo.data.owedMinor ?? 0)}
                    </span>
                  </>
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setHostBalanceInfo(null)}
              className="rounded-lg border border-white/15 px-3 py-1.5 uppercase text-white/70 hover:text-white"
            >
              Dismiss
            </button>
          </div>

          {Array.isArray(hostBalanceInfo.data.events) &&
            hostBalanceInfo.data.events.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-2 border-t border-white/10">
                {hostBalanceInfo.data.events.map((ev) => (
                  <div
                    key={ev.eventId}
                    className="rounded-xl border border-white/10 bg-[#161616] p-3 flex items-center justify-between gap-2"
                  >
                    <div>
                      <p className="font-bold text-white">{ev.title}</p>
                      <p className="text-[11px] text-white/55">
                        State: {ev.state}
                        {ev.releasesAt
                          ? ` • Releases ${new Date(ev.releasesAt).toLocaleDateString()}`
                          : ""}
                      </p>
                    </div>
                    <p className="font-bold text-[#9ee04a]">
                      {formatNairaFromMinor(ev.escrowBalanceMinor)}
                    </p>
                  </div>
                ))}
              </div>
            )}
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
            No payout requests match this filter.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="border-b border-white/10 bg-[#141414] text-white/55 uppercase">
                <tr>
                  <th className="py-3 px-4">Reference / Host</th>
                  <th className="py-3 px-4">Amount</th>
                  <th className="py-3 px-4">Destination Recipient</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {payouts.map((p) => {
                  const st = (p.status || "").toUpperCase();
                  const isPending = st === "PENDING" || st === "REQUESTED";
                  const last4 = p.accountNumberLast4 || p.accountNumber?.slice(-4);
                  return (
                    <tr key={p.id}>
                      <td className="py-3.5 px-4 align-top space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-white">
                            {p.reference || p.id}
                          </span>
                          {p.isEarly && (
                            <span className="rounded bg-indigo-500/20 px-2 py-0.5 text-[10px] font-bold text-indigo-300">
                              EARLY
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-white/60">
                          Host: {p.hostName || p.hostId}
                        </p>
                        {(p.requestedAt || p.createdAt) && (
                          <p className="text-[10px] text-white/45">
                            {new Date(p.requestedAt || p.createdAt!).toLocaleString()}
                          </p>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-top text-[#9ee04a] font-bold">
                        {formatNairaFromMinor(p.amountMinor || 0)}
                      </td>

                      <td className="py-3.5 px-4 align-top space-y-0.5">
                        <p className="text-white/85">
                          {[p.bankName, last4 ? `••••${last4}` : null]
                            .filter(Boolean)
                            .join(" ") || "—"}
                        </p>
                        {p.accountName && (
                          <p className="text-[11px] text-white/55">{p.accountName}</p>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-top space-y-1">
                        <span
                          className={`inline-block rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                            st === "PAID"
                              ? "bg-[#9ee04a]/15 text-[#9ee04a]"
                              : st === "FAILED" || st === "REJECTED"
                              ? "bg-rose-500/20 text-rose-300"
                              : "bg-amber-500/20 text-amber-300"
                          }`}
                        >
                          {st}
                        </span>
                        {(p.failureReason || p.decisionNote) && (
                          <p className="text-[11px] text-rose-300 max-w-xs">
                            {p.failureReason || p.decisionNote}
                          </p>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <div className="flex flex-col items-end gap-2">
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            {p.hostId && (
                              <button
                                type="button"
                                disabled={busyKey === `bal-${p.hostId}`}
                                onClick={() => void handleInspectBalance(p.hostId)}
                                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-bold uppercase text-white hover:bg-white/10"
                              >
                                <Wallet className="h-3.5 w-3.5 text-[#9ee04a]" />
                                <span>Escrow</span>
                              </button>
                            )}

                            {isPending && (
                              <>
                                <button
                                  type="button"
                                  disabled={busyKey === `dec-${p.id}`}
                                  onClick={() => void handleDecision(p.id, true)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-[#9ee04a] px-2.5 py-1.5 text-[11px] font-extrabold uppercase text-black disabled:opacity-50"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  <span>Approve</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={busyKey === `dec-${p.id}`}
                                  onClick={() => void handleDecision(p.id, false)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-bold uppercase text-rose-300 disabled:opacity-50"
                                >
                                  <X className="h-3.5 w-3.5" />
                                  <span>Reject</span>
                                </button>
                              </>
                            )}
                          </div>

                          {isPending && (
                            <input
                              type="text"
                              placeholder="Optional decision note..."
                              value={decisionNotes[p.id] || ""}
                              onChange={(e) =>
                                setDecisionNotes((prev) => ({
                                  ...prev,
                                  [p.id]: e.target.value,
                                }))
                              }
                              className="w-48 px-2.5 py-1 rounded-lg bg-black border border-white/15 text-[11px] text-white placeholder:text-white/35"
                            />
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