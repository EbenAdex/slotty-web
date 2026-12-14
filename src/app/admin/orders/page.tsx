"use client";

import { useCallback, useEffect, useState } from "react";
import {
  RotateCcw,
  Check,
  X,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Search,
  RefreshCw,
  ShieldAlert,
  FileText,
  Wrench,
} from "lucide-react";
import { ApiError } from "@/lib/api-client";
import {
  decideAdminRefund,
  getAdminDisputes,
  getAdminOrders,
  getAdminRefunds,
  reconcileAdminOrder,
  retryAdminRefund,
  submitAdminDisputeEvidence,
  syncAdminDisputes,
} from "@/lib/slotty-admin-api";
import { formatNairaFromMinor } from "@/types/api";

interface AdminOrderItem {
  id: string;
  orderReference: string;
  paymentReference: string | null;
  eventTitle: string | null;
  buyerEmail: string;
  channel: string | null;
  amountMinor: number;
  feeMinor: number;
  ticketCount: number;
  ticketsIssued: number;
  status: string;
  ticketSubtotalMinor: number;
  slottyFeeMinor: number;
  processingFeeMinor: number;
  paystackFeeMinor: number | null;
  grossChargedMinor: number;
  hostNetAllocationMinor: number;
  settlementMode: "ESCROW" | "INSTANT" | string;
  directSettledMinor: number;
  refundedMinor: number;
  failureReason: string | null;
  providerPaidAt: string | null;
  createdAt: string;
}

interface AdminRefundItem {
  id: string;
  orderReference: string;
  eventId: string;
  eventTitle?: string;
  ticketIds: string[];
  amountMinor: number;
  hostDeductionMinor: number;
  hostVerified: boolean;
  hostVerificationNote: string | null;
  currency: string;
  reason: string;
  status: string;
  initiator: string;
  decisionNote?: string | null;
  failureReason?: string | null;
  processedAt?: string | null;
  requiresSecondApproval: boolean;
  createdAt: string;
}

interface AdminDisputeItem {
  id: string;
  disputeReference: string;
  orderReference: string | null;
  paymentReference: string;
  eventTitle: string | null;
  buyerEmail: string | null;
  amountMinor: number;
  refundAmountMinor: number;
  currency: string;
  reason: string | null;
  status: string;
  resolution: string | null;
  dueAt: string | null;
  evidenceSubmitted: boolean;
  evidenceSubmittedAt: string | null;
  evidenceNote: string | null;
  createdAt: string;
}

function toList<T>(res: unknown): T[] {
  if (Array.isArray(res)) return res as T[];
  if (res && typeof res === "object") {
    const obj = res as Record<string, unknown>;
    if (Array.isArray(obj.items)) return obj.items as T[];
    if (Array.isArray(obj.data)) return obj.data as T[];
    if (Array.isArray(obj.orders)) return obj.orders as T[];
    if (Array.isArray(obj.refunds)) return obj.refunds as T[];
    if (Array.isArray(obj.disputes)) return obj.disputes as T[];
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

export default function AdminOrdersAndRefundsPage() {
  const [activeTab, setActiveTab] = useState<"ORDERS" | "REFUNDS" | "DISPUTES">("ORDERS");

  const [orders, setOrders] = useState<AdminOrderItem[]>([]);
  const [refunds, setRefunds] = useState<AdminRefundItem[]>([]);
  const [disputes, setDisputes] = useState<AdminDisputeItem[]>([]);

  const [orderStatusFilter, setOrderStatusFilter] = useState<string>("");
  const [orderSearch, setOrderSearch] = useState<string>("");
  const [refundStatusFilter, setRefundStatusFilter] = useState<string>("");
  const [disputeStatusFilter, setDisputeStatusFilter] = useState<string>("OPEN");

  const [reconcileNotes, setReconcileNotes] = useState<Record<string, string>>({});
  const [reconcilingOrderId, setReconcilingOrderId] = useState<string | null>(null);

  const [refundDrafts, setRefundDrafts] = useState<
    Record<
      string,
      {
        note: string;
        hostVerified: boolean;
        hostVerificationNote: string;
        coverShortfall: boolean;
      }
    >
  >({});

  const [evidenceNotes, setEvidenceNotes] = useState<Record<string, string>>({});

  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [bannerErr, setBannerErr] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [ordRes, rfRes, dispRes] = await Promise.all([
        getAdminOrders({
          status: orderStatusFilter || undefined,
          search: orderSearch.trim() || undefined,
          limit: 50,
        }).catch(() => []),
        getAdminRefunds({
          status: refundStatusFilter || undefined,
          limit: 50,
        }).catch(() => []),
        getAdminDisputes({
          status: disputeStatusFilter || undefined,
          limit: 50,
        }).catch(() => []),
      ]);
      setOrders(toList<AdminOrderItem>(ordRes));
      setRefunds(toList<AdminRefundItem>(rfRes));
      setDisputes(toList<AdminDisputeItem>(dispRes));
    } finally {
      setLoading(false);
    }
  }, [orderStatusFilter, orderSearch, refundStatusFilter, disputeStatusFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleReconcileOrder = async (orderId: string) => {
    const note = (reconcileNotes[orderId] || "").trim();
    if (note.length < 5) {
      setBannerErr("Enter an audit note of at least 5 characters before reconciling.");
      return;
    }

    setBannerErr(null);
    setBannerMsg(null);
    setBusyKey(`rec-${orderId}`);
    try {
      const res = (await reconcileAdminOrder(orderId, note)) as {
        outcome?: string;
        order?: AdminOrderItem;
      };
      setBannerMsg(
        `Order reconciled (${res?.outcome || "DONE"}). Missing tickets & QR emails issued if payment was confirmed.`
      );
      setReconcilingOrderId(null);
      await loadData();
    } catch (err) {
      setBannerErr(getErrMessage(err, "Order reconciliation failed."));
    } finally {
      setBusyKey(null);
    }
  };

  const getRefundDraft = (rf: AdminRefundItem) => {
    return (
      refundDrafts[rf.id] || {
        note: "",
        hostVerified: rf.hostVerified,
        hostVerificationNote: rf.hostVerificationNote || "",
        coverShortfall: false,
      }
    );
  };

  const updateRefundDraft = (
    rf: AdminRefundItem,
    patch: Partial<{
      note: string;
      hostVerified: boolean;
      hostVerificationNote: string;
      coverShortfall: boolean;
    }>
  ) => {
    const current = getRefundDraft(rf);
    setRefundDrafts((prev) => ({
      ...prev,
      [rf.id]: { ...current, ...patch },
    }));
  };

  const handleRefundDecision = async (rf: AdminRefundItem, approve: boolean) => {
    const draft = getRefundDraft(rf);
    if (approve && rf.initiator === "ATTENDEE" && !draft.hostVerified) {
      setBannerErr(
        "Confirm with the host first and check 'Host Verified' before approving a buyer-requested refund."
      );
      return;
    }

    setBannerErr(null);
    setBannerMsg(null);
    setBusyKey(`rf-${rf.id}`);
    try {
      await decideAdminRefund(rf.id, {
        decision: approve ? "APPROVE" : "REJECT",
        note: draft.note.trim() || undefined,
        hostVerified: approve ? draft.hostVerified : undefined,
        hostVerificationNote:
          approve && draft.hostVerificationNote.trim()
            ? draft.hostVerificationNote.trim()
            : undefined,
        coverShortfall: approve && draft.coverShortfall ? true : undefined,
      });
      setBannerMsg(
        approve
          ? rf.requiresSecondApproval
            ? "Refund approved by first admin — routed to Second-Approval queue."
            : "Refund approved and queued with Paystack."
          : "Refund rejected."
      );
      await loadData();
    } catch (err) {
      const msg = getErrMessage(err, "Refund decision failed.");
      if (msg.includes("HOST_FUNDS_REQUIRED") || msg.toLowerCase().includes("escrow")) {
        updateRefundDraft(rf, { coverShortfall: true });
        setBannerErr(
          `${msg} — 'Cover Escrow Shortfall' has been toggled on for this refund; click Approve again to advance and record host debt.`
        );
      } else {
        setBannerErr(msg);
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleRetryRefund = async (refundId: string) => {
    setBannerErr(null);
    setBannerMsg(null);
    setBusyKey(`retry-${refundId}`);
    try {
      await retryAdminRefund(refundId);
      setBannerMsg("Failed refund re-queued with Paystack.");
      await loadData();
    } catch (err) {
      setBannerErr(getErrMessage(err, "Refund retry failed."));
    } finally {
      setBusyKey(null);
    }
  };

  const handleSyncDisputes = async () => {
    setBannerErr(null);
    setBannerMsg(null);
    setBusyKey("sync-disputes");
    try {
      const res = await syncAdminDisputes();
      setBannerMsg(`Synced ${res?.synced ?? 0} dispute(s) from Paystack.`);
      await loadData();
    } catch (err) {
      setBannerErr(getErrMessage(err, "Paystack dispute sync failed."));
    } finally {
      setBusyKey(null);
    }
  };

  const handleSubmitEvidence = async (disputeId: string) => {
    const note = (evidenceNotes[disputeId] || "").trim();
    if (note.length < 5) {
      setBannerErr("Provide an evidence note of at least 5 characters.");
      return;
    }

    setBannerErr(null);
    setBannerMsg(null);
    setBusyKey(`ev-${disputeId}`);
    try {
      await submitAdminDisputeEvidence(disputeId, note);
      setBannerMsg("Dispute evidence submitted to Paystack and audit-logged.");
      await loadData();
    } catch (err) {
      setBannerErr(getErrMessage(err, "Failed to submit dispute evidence."));
    } finally {
      setBusyKey(null);
    }
  };

  const stuckCount = orders.filter((o) => o.status === "STUCK_NO_TICKET").length;
  const pendingRefundCount = refunds.filter((r) =>
    ["REQUESTED", "PENDING"].includes((r.status || "").toUpperCase())
  ).length;
  const awaitingEvidenceCount = disputes.filter(
    (d) => d.status === "AWAITING_MERCHANT_FEEDBACK" && !d.evidenceSubmitted
  ).length;

  return (
    <div className="space-y-6 text-white">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-wider text-[#9ee04a]">
            Escrow Ledger, Refunds & Chargebacks
          </p>
          <h1 className="text-2xl font-black tracking-tight mt-0.5">
            Orders, Refunds & Disputes
          </h1>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 self-start rounded-xl border border-white/15 bg-[#141414] px-3.5 py-2 text-xs font-mono font-bold text-white/80 hover:text-white"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh Ledger</span>
        </button>
      </div>

      {/* Navigation Sub-tabs */}
      <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("ORDERS")}
          className={`rounded-xl px-4 py-2 text-xs font-mono font-extrabold uppercase transition-colors ${
            activeTab === "ORDERS"
              ? "bg-[#9ee04a] text-black"
              : "bg-[#141414] text-white/70 hover:text-white border border-white/10"
          }`}
        >
          Orders ({orders.length})
          {stuckCount > 0 && (
            <span className="ml-2 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] text-white">
              {stuckCount} Stuck
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("REFUNDS")}
          className={`rounded-xl px-4 py-2 text-xs font-mono font-extrabold uppercase transition-colors ${
            activeTab === "REFUNDS"
              ? "bg-[#9ee04a] text-black"
              : "bg-[#141414] text-white/70 hover:text-white border border-white/10"
          }`}
        >
          Refunds ({refunds.length})
          {pendingRefundCount > 0 && (
            <span className="ml-2 rounded-full bg-amber-500 px-2 py-0.5 text-[10px] text-black">
              {pendingRefundCount} Open
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("DISPUTES")}
          className={`rounded-xl px-4 py-2 text-xs font-mono font-extrabold uppercase transition-colors ${
            activeTab === "DISPUTES"
              ? "bg-[#9ee04a] text-black"
              : "bg-[#141414] text-white/70 hover:text-white border border-white/10"
          }`}
        >
          Paystack Disputes ({disputes.length})
          {awaitingEvidenceCount > 0 && (
            <span className="ml-2 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] text-white">
              {awaitingEvidenceCount} Due
            </span>
          )}
        </button>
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
          <span>Loading payment & escrow ledger...</span>
        </div>
      ) : activeTab === "ORDERS" ? (
        /* ─── ORDERS & RECONCILIATION ─────────────────────────────────────── */
        <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] overflow-hidden">
          <div className="p-5 border-b border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold">
                Orders & Escrow Allocations ({orders.length})
              </h2>
              <p className="text-[11px] font-mono text-white/55">
                Filter stuck payments (charged at Paystack without issued tickets) or search exact ref/email/phone.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Exact SLT-..., email or phone"
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  className="pl-8 pr-3 py-1.5 rounded-xl bg-[#161616] border border-white/15 text-xs font-mono text-white placeholder:text-white/40 focus:outline-none focus:border-[#9ee04a]"
                />
              </div>

              <select
                value={orderStatusFilter}
                onChange={(e) => setOrderStatusFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-[#161616] border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-[#9ee04a]"
              >
                <option value="">All Statuses</option>
                <option value="STUCK_NO_TICKET">STUCK_NO_TICKET (Needs Reconcile)</option>
                <option value="PAID">PAID</option>
                <option value="AWAITING_PAYMENT">AWAITING_PAYMENT</option>
                <option value="PARTIALLY_REFUNDED">PARTIALLY_REFUNDED</option>
                <option value="REFUNDED">REFUNDED</option>
                <option value="FAILED">FAILED</option>
                <option value="EXPIRED">EXPIRED</option>
              </select>
            </div>
          </div>

          {orders.length === 0 ? (
            <p className="py-10 text-center text-xs font-mono text-white/50">
              No orders match the current filter.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead className="border-b border-white/10 bg-[#141414] text-white/55 uppercase">
                  <tr>
                    <th className="py-3 px-4">Order / Event</th>
                    <th className="py-3 px-4">Buyer / Channel</th>
                    <th className="py-3 px-4">Charged / Fees</th>
                    <th className="py-3 px-4">Host Net / Mode</th>
                    <th className="py-3 px-4">Tickets</th>
                    <th className="py-3 px-4">Status & Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {orders.map((ord) => {
                    const isStuck = ord.status === "STUCK_NO_TICKET";
                    return (
                      <tr key={ord.id} className={isStuck ? "bg-rose-950/20" : ""}>
                        <td className="py-3 px-4 align-top space-y-0.5">
                          <p className="font-bold text-white">{ord.orderReference}</p>
                          <p className="text-[11px] text-white/60">
                            {ord.eventTitle || "Event"}
                          </p>
                          {ord.paymentReference && (
                            <p className="text-[10px] text-white/40">
                              Ref: {ord.paymentReference}
                            </p>
                          )}
                        </td>

                        <td className="py-3 px-4 align-top space-y-0.5">
                          <p className="text-white/85">{ord.buyerEmail}</p>
                          <p className="text-[10px] uppercase text-white/45">
                            {ord.channel || "—"}
                          </p>
                        </td>

                        <td className="py-3 px-4 align-top space-y-0.5">
                          <p className="font-bold text-[#9ee04a]">
                            {formatNairaFromMinor(ord.grossChargedMinor ?? ord.amountMinor ?? 0)}
                          </p>
                          <p className="text-[10px] text-white/55">
                            Slotty 5%: {formatNairaFromMinor(ord.slottyFeeMinor ?? ord.feeMinor ?? 0)}
                          </p>
                          <p className="text-[10px] text-white/45">
                            Paystack:{" "}
                            {ord.paystackFeeMinor != null
                              ? formatNairaFromMinor(ord.paystackFeeMinor)
                              : `Est. ${formatNairaFromMinor(ord.processingFeeMinor ?? 0)}`}
                          </p>
                        </td>

                        <td className="py-3 px-4 align-top space-y-1">
                          <p className="font-bold text-white">
                            {formatNairaFromMinor(ord.hostNetAllocationMinor ?? 0)}
                          </p>
                          <span
                            className={`inline-block rounded px-2 py-0.5 text-[10px] font-bold ${
                              ord.settlementMode === "INSTANT"
                                ? "bg-indigo-500/20 text-indigo-300"
                                : "bg-emerald-500/15 text-emerald-300"
                            }`}
                          >
                            {ord.settlementMode || "ESCROW"}
                          </span>
                        </td>

                        <td className="py-3 px-4 align-top">
                          <span
                            className={
                              ord.ticketsIssued < ord.ticketCount && ord.status === "PAID"
                                ? "text-amber-300 font-bold"
                                : "text-white/80"
                            }
                          >
                            {ord.ticketsIssued} / {ord.ticketCount}
                          </span>
                        </td>

                        <td className="py-3 px-4 align-top space-y-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                                isStuck
                                  ? "bg-rose-500/25 text-rose-300 border border-rose-500/40"
                                  : ord.status === "PAID"
                                  ? "bg-[#9ee04a]/15 text-[#9ee04a]"
                                  : "bg-white/10 text-white/75"
                              }`}
                            >
                              {ord.status}
                            </span>

                            {(isStuck || ord.ticketsIssued < ord.ticketCount) && (
                              <button
                                type="button"
                                onClick={() =>
                                  setReconcilingOrderId(
                                    reconcilingOrderId === ord.id ? null : ord.id
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-lg bg-amber-500/20 border border-amber-400/40 px-2.5 py-1 text-[10px] font-bold uppercase text-amber-300 hover:bg-amber-500/30"
                              >
                                <Wrench className="h-3 w-3" />
                                <span>Reconcile</span>
                              </button>
                            )}
                          </div>

                          {reconcilingOrderId === ord.id && (
                            <div className="p-2.5 rounded-xl bg-[#181818] border border-white/15 space-y-2 max-w-xs">
                              <input
                                type="text"
                                placeholder="Audit note (min 5 chars)..."
                                value={reconcileNotes[ord.id] || ""}
                                onChange={(e) =>
                                  setReconcileNotes((prev) => ({
                                    ...prev,
                                    [ord.id]: e.target.value,
                                  }))
                                }
                                className="w-full px-2.5 py-1.5 rounded-lg bg-black border border-white/15 text-[11px] text-white"
                              />
                              <button
                                type="button"
                                disabled={busyKey === `rec-${ord.id}`}
                                onClick={() => void handleReconcileOrder(ord.id)}
                                className="w-full rounded-lg bg-[#9ee04a] py-1.5 text-[10px] font-extrabold uppercase text-black"
                              >
                                {busyKey === `rec-${ord.id}`
                                  ? "Verifying Paystack..."
                                  : "Verify & Issue Tickets"}
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : activeTab === "REFUNDS" ? (
        /* ─── REFUND QUEUE (HOST VERIFICATION & ESCROW SHORTFALL) ──────────── */
        <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold">
                Refund Queue ({refunds.length})
              </h2>
              <p className="text-[11px] font-mono text-white/55">
                Buyer-requested refunds require host confirmation before approval.
              </p>
            </div>

            <select
              value={refundStatusFilter}
              onChange={(e) => setRefundStatusFilter(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-[#161616] border border-white/15 text-xs font-mono text-white"
            >
              <option value="">All Refund Statuses</option>
              <option value="REQUESTED">REQUESTED (Awaiting Decision)</option>
              <option value="APPROVED">APPROVED</option>
              <option value="PROCESSING">PROCESSING</option>
              <option value="PROCESSED">PROCESSED</option>
              <option value="FAILED">FAILED</option>
              <option value="REJECTED">REJECTED</option>
            </select>
          </div>

          {refunds.length === 0 ? (
            <p className="text-xs font-mono text-white/50 py-6 text-center">
              No refund requests match this filter.
            </p>
          ) : (
            <div className="space-y-3">
              {refunds.map((rf) => {
                const st = (rf.status || "").toUpperCase();
                const isActionable = st === "REQUESTED" || st === "PENDING";
                const draft = getRefundDraft(rf);

                return (
                  <div
                    key={rf.id}
                    className="rounded-xl border border-white/10 bg-[#161616] p-4 space-y-3 text-xs font-mono"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-white">
                            Order {rf.orderReference}
                          </span>
                          <span className="text-[#9ee04a] font-bold">
                            {formatNairaFromMinor(rf.amountMinor || 0)}
                          </span>
                          <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] uppercase text-white/75">
                            By {rf.initiator}
                          </span>
                          {rf.hostVerified ? (
                            <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                              Host Verified
                            </span>
                          ) : (
                            <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                              Unverified by Host
                            </span>
                          )}
                          {rf.requiresSecondApproval && (
                            <span className="rounded bg-purple-500/20 px-2 py-0.5 text-[10px] font-bold text-purple-300">
                              2nd Approval Required
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-white/70">
                          {rf.eventTitle || "Event"} • Host escrow deduction:{" "}
                          <strong>{formatNairaFromMinor(rf.hostDeductionMinor || 0)}</strong>
                        </p>
                        <p className="text-[11px] text-white/60">Reason: {rf.reason}</p>
                        {rf.hostVerificationNote && (
                          <p className="text-[11px] text-emerald-300/80">
                            Host confirmation note: {rf.hostVerificationNote}
                          </p>
                        )}
                        {rf.failureReason && (
                          <p className="text-[11px] text-rose-400">
                            Failure: {rf.failureReason}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="rounded bg-white/5 px-2.5 py-1 text-[10px] font-bold uppercase text-[#9ee04a]">
                          {st}
                        </span>

                        {st === "FAILED" && (
                          <button
                            type="button"
                            disabled={busyKey === `retry-${rf.id}`}
                            onClick={() => void handleRetryRefund(rf.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-bold uppercase text-amber-300"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>Retry Provider</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {isActionable && (
                      <div className="pt-3 border-t border-white/10 grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
                        <div className="lg:col-span-4 space-y-1.5">
                          <label className="flex items-center gap-2 text-[11px] text-white/85 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={draft.hostVerified}
                              onChange={(e) =>
                                updateRefundDraft(rf, { hostVerified: e.target.checked })
                              }
                              className="rounded border-white/20"
                            />
                            <span>Host confirmed refund</span>
                          </label>
                          <input
                            type="text"
                            placeholder="How host confirmed (e.g. phone/email)..."
                            value={draft.hostVerificationNote}
                            onChange={(e) =>
                              updateRefundDraft(rf, {
                                hostVerificationNote: e.target.value,
                              })
                            }
                            className="w-full px-3 py-1.5 rounded-lg bg-black border border-white/15 text-[11px] text-white"
                          />
                        </div>

                        <div className="lg:col-span-4 space-y-1.5">
                          <label className="flex items-center gap-2 text-[11px] text-amber-300/90 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={draft.coverShortfall}
                              onChange={(e) =>
                                updateRefundDraft(rf, { coverShortfall: e.target.checked })
                              }
                              className="rounded border-white/20"
                            />
                            <span>Cover escrow shortfall (records host debt)</span>
                          </label>
                          <input
                            type="text"
                            placeholder="Admin decision note (optional)..."
                            value={draft.note}
                            onChange={(e) =>
                              updateRefundDraft(rf, { note: e.target.value })
                            }
                            className="w-full px-3 py-1.5 rounded-lg bg-black border border-white/15 text-[11px] text-white"
                          />
                        </div>

                        <div className="lg:col-span-4 flex items-center justify-end gap-2">
                          <button
                            type="button"
                            disabled={busyKey === `rf-${rf.id}`}
                            onClick={() => void handleRefundDecision(rf, true)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#9ee04a] px-3 py-2 text-[11px] font-extrabold uppercase text-black disabled:opacity-50"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Approve</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyKey === `rf-${rf.id}`}
                            onClick={() => void handleRefundDecision(rf, false)}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-3 py-2 text-[11px] font-bold uppercase text-white/75 disabled:opacity-50"
                          >
                            <X className="h-3.5 w-3.5" />
                            <span>Reject</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* ─── PAYSTACK DISPUTES & CHARGEBACK EVIDENCE ─────────────────────── */
        <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold">
                Paystack Chargebacks & Disputes ({disputes.length})
              </h2>
              <p className="text-[11px] font-mono text-white/55">
                Submit gate scan & ticket delivery evidence before Paystack&apos;s deadline.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={disputeStatusFilter}
                onChange={(e) => setDisputeStatusFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-[#161616] border border-white/15 text-xs font-mono text-white"
              >
                <option value="OPEN">OPEN (Soonest Due First)</option>
                <option value="">All Disputes</option>
                <option value="AWAITING_MERCHANT_FEEDBACK">
                  AWAITING_MERCHANT_FEEDBACK
                </option>
                <option value="AWAITING_BANK_FEEDBACK">AWAITING_BANK_FEEDBACK</option>
                <option value="RESOLVED">RESOLVED</option>
              </select>

              <button
                type="button"
                disabled={busyKey === "sync-disputes"}
                onClick={() => void handleSyncDisputes()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#9ee04a] px-3 py-1.5 text-xs font-mono font-extrabold uppercase text-black disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${
                    busyKey === "sync-disputes" ? "animate-spin" : ""
                  }`}
                />
                <span>Sync Paystack</span>
              </button>
            </div>
          </div>

          {disputes.length === 0 ? (
            <p className="text-xs font-mono text-white/50 py-8 text-center">
              No chargeback disputes in this queue.
            </p>
          ) : (
            <div className="space-y-3">
              {disputes.map((dp) => {
                const canSubmitEvidence =
                  dp.status === "AWAITING_MERCHANT_FEEDBACK" && !dp.evidenceSubmitted;
                return (
                  <div
                    key={dp.id}
                    className="rounded-xl border border-white/10 bg-[#161616] p-4 space-y-3 text-xs font-mono"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <ShieldAlert className="h-4 w-4 text-amber-400" />
                          <span className="font-bold text-white">
                            Dispute #{dp.disputeReference}
                          </span>
                          {dp.orderReference && (
                            <span className="text-[#9ee04a] font-bold">
                              Order {dp.orderReference}
                            </span>
                          )}
                          <span className="font-bold text-white">
                            • {formatNairaFromMinor(dp.amountMinor)}
                          </span>
                        </div>
                        <p className="text-[11px] text-white/70">
                          {dp.eventTitle || "Unknown Event"} • Buyer:{" "}
                          {dp.buyerEmail || "—"} • Reason: {dp.reason || "chargeback"}
                        </p>
                        {dp.dueAt && (
                          <p className="text-[11px] text-amber-300">
                            Evidence deadline: {new Date(dp.dueAt).toLocaleString()}
                          </p>
                        )}
                        {dp.evidenceSubmitted && (
                          <p className="text-[11px] text-emerald-300">
                            Evidence submitted
                            {dp.evidenceNote ? `: "${dp.evidenceNote}"` : ""}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="rounded bg-white/10 px-2.5 py-1 text-[10px] font-bold uppercase text-amber-300">
                          {dp.status}
                        </span>
                        {dp.resolution && (
                          <span
                            className={`rounded px-2.5 py-1 text-[10px] font-bold uppercase ${
                              dp.resolution === "DECLINED"
                                ? "bg-emerald-500/20 text-emerald-300"
                                : "bg-rose-500/20 text-rose-300"
                            }`}
                          >
                            {dp.resolution === "DECLINED" ? "WON" : "LOST"}
                          </span>
                        )}
                      </div>
                    </div>

                    {canSubmitEvidence && (
                      <div className="pt-3 border-t border-white/10 flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          placeholder="Add gate scan / delivery evidence note (Slotty auto-attaches ticket & check-in logs)..."
                          value={evidenceNotes[dp.id] || ""}
                          onChange={(e) =>
                            setEvidenceNotes((prev) => ({
                              ...prev,
                              [dp.id]: e.target.value,
                            }))
                          }
                          className="flex-1 px-3 py-2 rounded-xl bg-black border border-white/15 text-xs text-white"
                        />
                        <button
                          type="button"
                          disabled={busyKey === `ev-${dp.id}`}
                          onClick={() => void handleSubmitEvidence(dp.id)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#9ee04a] px-4 py-2 text-xs font-extrabold uppercase text-black disabled:opacity-50"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          <span>
                            {busyKey === `ev-${dp.id}`
                              ? "Submitting..."
                              : "Submit Evidence"}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}