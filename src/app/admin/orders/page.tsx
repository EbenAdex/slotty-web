"use client";

import { useCallback, useEffect, useState } from "react";
import {
  RotateCcw,
  Check,
  X,
  Loader2,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api-client";
import { getAdminTransactions, retryAdminRefund } from "@/lib/slotty-admin-api";
import { formatNairaFromMinor } from "@/types/api";

interface AdminTransactionItem {
  id?: string;
  reference: string;
  providerReference?: string;
  paystackReference?: string;
  status: string;
  amountMinor?: number;
  totalMinor?: number;
  buyerEmail?: string;
  createdAt?: string;
}

interface AdminRefundItem {
  id: string;
  orderReference: string;
  status: string;
  amountMinor?: number;
  reason?: string;
}

function toList<T>(res: unknown): T[] {
  if (Array.isArray(res)) return res as T[];
  if (res && typeof res === "object") {
    const obj = res as Record<string, unknown>;
    if (Array.isArray(obj.items)) return obj.items as T[];
    if (Array.isArray(obj.transactions)) return obj.transactions as T[];
    if (Array.isArray(obj.refunds)) return obj.refunds as T[];
  }
  return [];
}

export default function AdminOrdersAndRefundsPage() {
  const [transactions, setTransactions] = useState<AdminTransactionItem[]>([]);
  const [refunds, setRefunds] = useState<AdminRefundItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [bannerErr, setBannerErr] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [txRes, rfRes] = await Promise.all([
        getAdminTransactions().catch(() => []),
        apiRequest<unknown>("/api/v1/admin/refunds").catch(() => []),
      ]);
      setTransactions(toList<AdminTransactionItem>(txRes));
      setRefunds(toList<AdminRefundItem>(rfRes));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRefundDecision = async (refundId: string, approve: boolean) => {
    setBannerErr(null);
    setBusyKey(`rf-${refundId}`);
    try {
      await apiRequest(`/api/v1/admin/refunds/${encodeURIComponent(refundId)}/decision`, {
        method: "POST",
        body: { decision: approve ? "APPROVE" : "REJECT", approved: approve },
      });
      setBannerMsg(approve ? "Refund approved." : "Refund rejected.");
      await loadData();
    } catch (err) {
      setBannerErr(err instanceof ApiError ? err.message : "Refund decision failed.");
    } finally {
      setBusyKey(null);
    }
  };

  const handleRetryRefund = async (refundId: string) => {
    setBannerErr(null);
    setBusyKey(`retry-${refundId}`);
    try {
      await retryAdminRefund(refundId);
      setBannerMsg("Failed refund re-queued with Paystack.");
      await loadData();
    } catch (err) {
      setBannerErr(err instanceof ApiError ? err.message : "Refund retry failed.");
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-8 text-white">
      <div>
        <p className="text-xs font-mono uppercase tracking-wider text-[#9ee04a]">
          Ledger & Dispute Operations
        </p>
        <h1 className="text-2xl font-black tracking-tight mt-0.5">
          Transactions & Refunds
        </h1>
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

      {loading ? (
        <div className="py-14 flex items-center justify-center gap-2 text-xs font-mono text-white/60">
          <Loader2 className="h-5 w-5 animate-spin text-[#9ee04a]" />
          <span>Loading payment ledger...</span>
        </div>
      ) : (
        <>
          {/* Refund Queue */}
          <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 space-y-4">
            <h2 className="text-base font-extrabold">
              Refund Queue ({refunds.length})
            </h2>
            {refunds.length === 0 ? (
              <p className="text-xs font-mono text-white/50">No refund requests.</p>
            ) : (
              <div className="space-y-2.5">
                {refunds.map((rf) => {
                  const st = (rf.status || "").toUpperCase();
                  return (
                    <div
                      key={rf.id}
                      className="rounded-xl border border-white/10 bg-[#161616] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs font-mono"
                    >
                      <div>
                        <p className="font-bold text-white">
                          Order {rf.orderReference} •{" "}
                          <span className="text-[#9ee04a]">
                            {formatNairaFromMinor(rf.amountMinor || 0)}
                          </span>
                        </p>
                        {rf.reason && (
                          <p className="text-[11px] text-white/60">{rf.reason}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="rounded bg-white/5 px-2 py-1 text-[10px] font-bold uppercase text-[#9ee04a]">
                          {st}
                        </span>

                        {st === "PENDING" && (
                          <>
                            <button
                              type="button"
                              disabled={busyKey === `rf-${rf.id}`}
                              onClick={() => handleRefundDecision(rf.id, true)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#9ee04a] px-2.5 py-1.5 text-[11px] font-extrabold uppercase text-black"
                            >
                              <Check className="h-3.5 w-3.5" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              disabled={busyKey === `rf-${rf.id}`}
                              onClick={() => handleRefundDecision(rf.id, false)}
                              className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] font-bold uppercase text-white/75"
                            >
                              <X className="h-3.5 w-3.5" />
                              <span>Reject</span>
                            </button>
                          </>
                        )}

                        {st === "FAILED" && (
                          <button
                            type="button"
                            disabled={busyKey === `retry-${rf.id}`}
                            onClick={() => handleRetryRefund(rf.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-bold uppercase text-amber-300"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>Retry Provider</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Payment Transactions */}
          <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] overflow-hidden">
            <div className="p-5 border-b border-white/10">
              <h2 className="text-base font-extrabold">
                All Payment Transactions ({transactions.length})
              </h2>
            </div>
            {transactions.length === 0 ? (
              <p className="py-8 text-center text-xs font-mono text-white/50">
                No payment transactions recorded yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="border-b border-white/10 bg-[#141414] text-white/55 uppercase">
                    <tr>
                      <th className="py-3 px-4">Order Ref</th>
                      <th className="py-3 px-4">Provider Ref</th>
                      <th className="py-3 px-4">Buyer</th>
                      <th className="py-3 px-4">Amount</th>
                      <th className="py-3 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {transactions.map((tx, idx) => (
                      <tr key={tx.id || tx.reference || idx}>
                        <td className="py-3 px-4 font-bold text-white">{tx.reference}</td>
                        <td className="py-3 px-4 text-white/65">
                          {tx.providerReference || tx.paystackReference || "—"}
                        </td>
                        <td className="py-3 px-4 text-white/75">
                          {tx.buyerEmail || "—"}
                        </td>
                        <td className="py-3 px-4 text-[#9ee04a] font-bold">
                          {formatNairaFromMinor(tx.amountMinor ?? tx.totalMinor ?? 0)}
                        </td>
                        <td className="py-3 px-4 uppercase">{tx.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}