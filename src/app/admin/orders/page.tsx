"use client";

import React, { useState, useMemo } from "react";
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
  ShieldAlert,
  Clock,
  Eye,
} from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api-client";
import { RefundResponseDto, formatNairaFromMinor } from "@/types/api";
import { useAdminConsole } from "@/components/admin/AdminContext";
import { maskEmail } from "@/components/admin/admin-types";
import { DetailDrawer } from "@/components/admin/AdminModals";
import { MockTag, StatusBadge, TicketCard } from "@/components/admin/TicketCard";

type AdminRefundRecord = Omit<RefundResponseDto, "status"> & {
  status: string;
  buyerEmail?: string;
  createdAt?: string;
};

interface AdminOrderRecord {
  id: string;
  orderReference: string;
  paymentReference: string;
  eventTitle: string;
  buyerEmail: string;
  channel: string; // Never store or render card numbers
  amountMinor: number;
  feeMinor: number;
  status: "PAID" | "STUCK_NO_TICKET" | "FAILED" | "REFUNDED";
  createdAt: string;
}

interface ChargebackRecord {
  id: string;
  disputeReference: string;
  orderReference: string;
  eventTitle: string;
  buyerEmail: string;
  amountMinor: number;
  reason: string;
  status: "OPEN" | "EVIDENCE_SUBMITTED" | "WON" | "LOST";
  dueAt: string;
}

const SIMULATED_ORDERS: AdminOrderRecord[] = [
  {
    id: "ord-1",
    orderReference: "SLT-ORD-9921",
    paymentReference: "PSK_txn_89a1c201",
    eventTitle: "Lagos Alté Night Live",
    buyerEmail: "chidinma.okafor@example.ng",
    channel: "Paystack Bank Transfer",
    amountMinor: 1200000,
    feeMinor: 40000,
    status: "PAID",
    createdAt: "2026-12-01T19:12:00Z",
  },
  {
    id: "ord-2",
    orderReference: "SLT-ORD-9924",
    paymentReference: "PSK_txn_90f4b812",
    eventTitle: "Freshers Orientation 2027",
    buyerEmail: "segun.ade@unilag.edu.ng",
    channel: "Paystack USSD",
    amountMinor: 522500,
    feeMinor: 22500,
    status: "STUCK_NO_TICKET",
    createdAt: "2026-12-02T06:40:00Z",
  },
  {
    id: "ord-3",
    orderReference: "SLT-ORD-9918",
    paymentReference: "PSK_txn_77d2e109",
    eventTitle: "Victoria Island Sunset Cruise",
    buyerEmail: "amaka.nwosu@lagos.ng",
    channel: "Paystack Tokenized Checkout",
    amountMinor: 2572500,
    feeMinor: 72500,
    status: "FAILED",
    createdAt: "2026-11-30T22:10:00Z",
  },
];

const SIMULATED_CHARGEBACKS: ChargebackRecord[] = [
  {
    id: "cb-1",
    disputeReference: "DSP-PSK-4410",
    orderReference: "SLT-ORD-9115",
    eventTitle: "Abuja Rooftop Sessions",
    buyerEmail: "zainab.musa@abujamail.ng",
    amountMinor: 900000,
    reason: "Product/Event Not Delivered Claim",
    status: "OPEN",
    dueAt: new Date(Date.now() + 3600 * 1000 * 36).toISOString(),
  },
];

function getBusinessDaysElapsed(createdAt?: string): number {
  if (!createdAt) return 0;
  const start = new Date(createdAt);
  if (Number.isNaN(start.getTime())) return 0;
  const now = new Date();
  let count = 0;
  const cursor = new Date(start);
  while (cursor < now) {
    const day = cursor.getDay();
    if (day !== 0 && day !== 6) count += 1;
    cursor.setDate(cursor.getDate() + 1);
  }
  return Math.max(0, count - 1);
}

export default function AdminOrdersAndRefundsPage() {
  const {
    refunds,
    searchQuery,
    refreshAll,
    openActionModal,
    recordAudit,
    notifySuccess,
    notifyError,
  } = useAdminConsole();

  const [tab, setTab] = useState<"ORDERS" | "STUCK" | "REFUNDS" | "CHARGEBACKS">("REFUNDS");
  const [orders, setOrders] = useState<AdminOrderRecord[]>(SIMULATED_ORDERS);
  const [chargebacks, setChargebacks] = useState<ChargebackRecord[]>(SIMULATED_CHARGEBACKS);
  const [selectedOrder, setSelectedOrder] = useState<AdminOrderRecord | null>(null);

  const typedRefunds = refunds as unknown as AdminRefundRecord[];
  const stuckOrders = orders.filter((o) => o.status === "STUCK_NO_TICKET" || o.status === "FAILED");

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = tab === "STUCK" ? stuckOrders : orders;
    if (!q) return list;
    return list.filter(
      (o) =>
        o.orderReference.toLowerCase().includes(q) ||
        o.paymentReference.toLowerCase().includes(q) ||
        o.eventTitle.toLowerCase().includes(q) ||
        o.buyerEmail.toLowerCase().includes(q)
    );
  }, [orders, stuckOrders, tab, searchQuery]);

  const handleRefundDecision = (ref: AdminRefundRecord, decision: "APPROVE" | "REJECT") => {
    const isLargeRefund = (ref.amountMinor || 0) >= 5000000; // >= ₦50,000
    openActionModal({
      title: `${decision === "APPROVE" ? "Approve" : "Reject"} Refund • #${ref.orderReference}`,
      description: `Event: ${ref.eventTitle || ref.eventId} • Amount: ${formatNairaFromMinor(
        ref.amountMinor || 0
      )} • Reason: ${ref.reason}`,
      confirmLabel: decision === "APPROVE" ? "Approve Refund" : "Reject Refund",
      tone: decision === "APPROVE" ? "approve" : "reject",
      requireNote: true,
      requireRiskConfirmation: decision === "APPROVE" && isLargeRefund,
      riskConfirmationText: `Confirm large refund payout of ${formatNairaFromMinor(
        ref.amountMinor || 0
      )}.`,
      onConfirm: async (note) => {
        try {
          await apiRequest(`/api/v1/admin/refunds/${ref.id}/decision`, {
            method: "POST",
            body: { decision, note },
          });
          recordAudit({
            action: `REFUND_${decision}`,
            entityType: "REFUND",
            entityId: ref.id,
            entityLabel: `Order #${ref.orderReference}`,
            beforeValue: ref.status,
            afterValue: decision === "APPROVE" ? "APPROVED" : "REJECTED",
            note,
          });
          notifySuccess(
            `Refund for order #${ref.orderReference} ${
              decision === "APPROVE" ? "approved" : "rejected"
            }.`
          );
          await refreshAll();
        } catch (err) {
          const msg = err instanceof ApiError ? err.message : "Refund decision failed.";
          notifyError(msg);
          throw new Error(msg);
        }
      },
    });
  };

  const handleReconcileStuckPayment = (order: AdminOrderRecord) => {
    openActionModal({
      title: `Reconcile & Issue Ticket • ${order.orderReference}`,
      description: `Payment Ref ${order.paymentReference} (${formatNairaFromMinor(
        order.amountMinor
      )}). Verify Paystack settlement and mint missing QR ticket.`,
      confirmLabel: "Issue Ticket & Mark Paid",
      tone: "approve",
      requireNote: true,
      onConfirm: async (note) => {
        setOrders((prev) =>
          prev.map((o) => (o.id === order.id ? { ...o, status: "PAID" } : o))
        );
        recordAudit({
          action: "PAYMENT_RECONCILED_TICKET_ISSUED",
          entityType: "ORDER",
          entityId: order.id,
          entityLabel: `${order.orderReference} (${order.paymentReference})`,
          beforeValue: order.status,
          afterValue: "PAID",
          note,
        });
        notifySuccess(
          `Reconciled ${order.orderReference} and issued ticket (awaiting backend reconcile endpoint).`
        );
      },
    });
  };

  const handleDisputeEvidence = (cb: ChargebackRecord) => {
    openActionModal({
      title: `Submit Chargeback Evidence • ${cb.disputeReference}`,
      description: `Order #${cb.orderReference} (${formatNairaFromMinor(
        cb.amountMinor
      )}). Attach QR check-in logs and terms acceptance to Paystack dispute.`,
      confirmLabel: "Submit Evidence",
      tone: "approve",
      requireNote: true,
      onConfirm: async (note) => {
        setChargebacks((prev) =>
          prev.map((item) =>
            item.id === cb.id ? { ...item, status: "EVIDENCE_SUBMITTED" } : item
          )
        );
        recordAudit({
          action: "CHARGEBACK_EVIDENCE_SUBMITTED",
          entityType: "DISPUTE",
          entityId: cb.id,
          entityLabel: cb.disputeReference,
          beforeValue: cb.status,
          afterValue: "EVIDENCE_SUBMITTED",
          note,
        });
        notifySuccess(`Evidence logged for dispute ${cb.disputeReference}.`);
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-[#9ee04a]">
            Payments, Settlements &amp; Buyer Protection
          </p>
          <h1 className="mt-1 font-mono text-2xl font-black uppercase">
            Orders, Refunds &amp; Disputes
          </h1>
        </div>

        <div className="flex flex-wrap gap-1.5 font-mono text-xs">
          {[
            {
              id: "REFUNDS",
              label: `Refund Queue (${typedRefunds.filter((r) => r.status === "REQUESTED").length})`,
            },
            { id: "ORDERS", label: `All Orders (${orders.length})` },
            { id: "STUCK", label: `Stuck / Failed (${stuckOrders.length})` },
            { id: "CHARGEBACKS", label: `Chargebacks (${chargebacks.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`min-h-[44px] rounded-xl px-3.5 py-2 font-bold uppercase transition-colors ${
                tab === t.id
                  ? "bg-[#9ee04a] text-black"
                  : "border border-white/15 bg-white/5 text-white/75 hover:text-white"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* REFUND QUEUE TAB (Live /api/v1/admin/refunds) */}
      {tab === "REFUNDS" && (
        <div className="space-y-3">
          {typedRefunds.length === 0 ? (
            <TicketCard variant="dark" perforated={false}>
              <p className="font-mono text-xs text-white/60">
                No refund requests in the queue.
              </p>
            </TicketCard>
          ) : (
            typedRefunds.map((ref) => {
              const bizDays = getBusinessDaysElapsed(ref.createdAt);
              const daysLeft = Math.max(0, 7 - bizDays);
              const nearDeadline = ref.status === "REQUESTED" && bizDays >= 5;

              return (
                <TicketCard key={ref.id} variant="dark">
                  <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge status={ref.status} />
                        {ref.status === "REQUESTED" && (
                          <StatusBadge
                            status={
                              bizDays >= 7
                                ? "7-Day SLA Overdue"
                                : `${daysLeft} Business Day${daysLeft === 1 ? "" : "s"} Left`
                            }
                            tone={nearDeadline ? "danger" : "warning"}
                          />
                        )}
                      </div>

                      <h2 className="font-mono text-base font-extrabold text-white">
                        Order #{ref.orderReference} —{" "}
                        <span className="text-[#9ee04a]">
                          {formatNairaFromMinor(ref.amountMinor || 0)}
                        </span>
                      </h2>

                      <p className="font-mono text-xs text-white/75">
                        Event: {ref.eventTitle || ref.eventId} • Buyer:{" "}
                        {maskEmail(ref.buyerEmail)}
                      </p>
                      <p className="text-xs text-white/65">Reason: {ref.reason}</p>
                    </div>

                    {ref.status === "REQUESTED" && (
                      <div className="flex flex-wrap gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleRefundDecision(ref, "APPROVE")}
                          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#9ee04a] px-4 py-2 font-mono text-xs font-extrabold uppercase text-black hover:bg-[#b2ee62]"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>Approve</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRefundDecision(ref, "REJECT")}
                          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 font-mono text-xs font-bold uppercase text-white hover:bg-rose-500"
                        >
                          <XCircle className="h-4 w-4" />
                          <span>Reject</span>
                        </button>
                      </div>
                    )}
                  </div>
                </TicketCard>
              );
            })
          )}
        </div>
      )}

      {/* ORDERS & STUCK PAYMENTS TABS */}
      {(tab === "ORDERS" || tab === "STUCK") && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="font-mono text-xs text-white/60">
              PCI-DSS Safe View: Card PANs are never stored or displayed.
            </p>
            <MockTag label="Admin Orders Endpoint Needed" />
          </div>

          {filteredOrders.length === 0 ? (
            <TicketCard variant="dark" perforated={false}>
              <p className="font-mono text-xs text-white/60">No orders match this view.</p>
            </TicketCard>
          ) : (
            filteredOrders.map((ord) => (
              <TicketCard key={ord.id} variant="dark">
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={ord.status} />
                      <span className="font-mono text-[11px] text-white/55">
                        Ref: {ord.paymentReference}
                      </span>
                    </div>
                    <h2 className="font-mono text-base font-extrabold text-white">
                      {ord.orderReference} • {ord.eventTitle}
                    </h2>
                    <p className="font-mono text-xs text-white/70">
                      Buyer: {maskEmail(ord.buyerEmail)} • Channel: {ord.channel} • Total:{" "}
                      <strong className="text-[#9ee04a]">
                        {formatNairaFromMinor(ord.amountMinor)}
                      </strong>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {ord.status === "STUCK_NO_TICKET" && (
                      <button
                        type="button"
                        onClick={() => handleReconcileStuckPayment(ord)}
                        className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#9ee04a] px-3.5 py-2 font-mono text-xs font-extrabold uppercase text-black hover:bg-[#b2ee62]"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>Issue Ticket</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setSelectedOrder(ord)}
                      className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-3.5 py-2 font-mono text-xs font-bold uppercase text-white hover:border-[#9ee04a]"
                    >
                      <Eye className="h-4 w-4" />
                      <span>Receipt</span>
                    </button>
                  </div>
                </div>
              </TicketCard>
            ))
          )}
        </div>
      )}

      {/* CHARGEBACKS & DISPUTES TAB */}
      {tab === "CHARGEBACKS" && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <MockTag label="Disputes Endpoint Needed" />
          </div>

          {chargebacks.map((cb) => (
            <TicketCard key={cb.id} variant="dark">
              <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={cb.status} />
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-amber-300">
                      <Clock className="h-3.5 w-3.5" />
                      <span>Response Due: {new Date(cb.dueAt).toLocaleString()}</span>
                    </span>
                  </div>
                  <h2 className="font-mono text-base font-extrabold text-white">
                    {cb.disputeReference} • Order #{cb.orderReference} (
                    {formatNairaFromMinor(cb.amountMinor)})
                  </h2>
                  <p className="font-mono text-xs text-white/70">
                    Event: {cb.eventTitle} • Buyer: {maskEmail(cb.buyerEmail)} • Claim: {cb.reason}
                  </p>
                </div>

                {cb.status === "OPEN" && (
                  <button
                    type="button"
                    onClick={() => handleDisputeEvidence(cb)}
                    className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 font-mono text-xs font-extrabold uppercase text-black hover:bg-amber-300"
                  >
                    <ShieldAlert className="h-4 w-4" />
                    <span>Submit Evidence</span>
                  </button>
                )}
              </div>
            </TicketCard>
          ))}
        </div>
      )}

      {/* Order Detail Drawer */}
      <DetailDrawer
        open={Boolean(selectedOrder)}
        title={selectedOrder?.orderReference || "Transaction Details"}
        subtitle="Paystack Reference & Fee Split"
        onClose={() => setSelectedOrder(null)}
      >
        {selectedOrder && (
          <div className="space-y-4 font-mono text-xs">
            <div className="rounded-xl border border-white/15 bg-[#141414] p-4 space-y-2">
              <div className="flex justify-between">
                <span className="text-white/50">Order Ref</span>
                <strong className="text-white">{selectedOrder.orderReference}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-white/50">Paystack Ref</span>
                <span className="text-[#9ee04a]">{selectedOrder.paymentReference}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/50">Channel</span>
                <span>{selectedOrder.channel}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/50">Gross Charged</span>
                <strong>{formatNairaFromMinor(selectedOrder.amountMinor)}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-white/50">Slotty Service Fee</span>
                <span className="text-[#9ee04a]">
                  {formatNairaFromMinor(selectedOrder.feeMinor)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/50">Status</span>
                <StatusBadge status={selectedOrder.status} />
              </div>
            </div>

            {selectedOrder.status === "STUCK_NO_TICKET" && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-amber-200 space-y-2">
                <p className="font-bold uppercase">
                  <AlertTriangle className="mr-1.5 inline h-4 w-4" />
                  Webhook Settlement Mismatch
                </p>
                <p>
                  Paystack confirmed funds, but ticket minting timed out. Reconcile now to deliver
                  the attendee&apos;s QR ticket.
                </p>
                <button
                  type="button"
                  onClick={() => handleReconcileStuckPayment(selectedOrder)}
                  className="min-h-[44px] w-full rounded-xl bg-[#9ee04a] py-2.5 font-extrabold uppercase text-black"
                >
                  Reconcile &amp; Issue Ticket
                </button>
              </div>
            )}
          </div>
        )}
      </DetailDrawer>
    </div>
  );
}