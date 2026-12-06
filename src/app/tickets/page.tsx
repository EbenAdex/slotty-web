"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Ticket,
  Download,
  CalendarPlus,
  RotateCcw,
  CreditCard,
  Loader2,
  QrCode,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api-client";
import { downloadProtectedFile } from "@/lib/download-file";
import { formatNairaFromMinor } from "@/types/api";

interface TicketItemDto {
  id: string;
  code?: string;
  qrPayload?: string;
  status: string;
  tierName?: string;
  ticketTypeName?: string;
  eventTitle?: string;
  eventSlug?: string;
  venueName?: string;
  startsAt?: string;
  orderReference?: string;
}

interface OrderItemDto {
  reference: string;
  status: string;
  totalMinor: number;
  eventTitle?: string;
  createdAt?: string;
}

export default function MyTicketsPage() {
  const [tickets, setTickets] = useState<TicketItemDto[]>([]);
  const [orders, setOrders] = useState<OrderItemDto[]>([]);
  const [loading, setLoading] = useState(true);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [bannerErr, setBannerErr] = useState<string | null>(null);

  // Refund modal state
  const [refundRef, setRefundRef] = useState<string | null>(null);
  const [refundReason, setRefundReason] = useState("");
  const [submittingRefund, setSubmittingRefund] = useState(false);

  const loadWallet = useCallback(async () => {
    setLoading(true);
    try {
      const [ticketsRes, ordersRes] = await Promise.all([
        apiRequest<TicketItemDto[] | { items?: TicketItemDto[] }>("/api/v1/tickets").catch(
          () => []
        ),
        apiRequest<OrderItemDto[] | { items?: OrderItemDto[] }>("/api/v1/orders").catch(
          () => []
        ),
      ]);

      setTickets(Array.isArray(ticketsRes) ? ticketsRes : ticketsRes?.items || []);
      setOrders(Array.isArray(ordersRes) ? ordersRes : ordersRes?.items || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWallet();
  }, [loadWallet]);

  const handleDownload = async (
    ticketId: string,
    kind: "pdf" | "ics",
    label: string
  ) => {
    setBannerErr(null);
    setBannerMsg(null);
    setBusyId(`${ticketId}-${kind}`);
    try {
      const path =
        kind === "pdf"
          ? `/api/v1/tickets/${encodeURIComponent(ticketId)}/pdf`
          : `/api/v1/tickets/${encodeURIComponent(ticketId)}/calendar.ics`;
      const ext = kind === "pdf" ? "pdf" : "ics";
      await downloadProtectedFile(path, `slotty-ticket-${label}.${ext}`);
    } catch {
      setBannerErr(`Could not download ${kind.toUpperCase()} pass right now.`);
    } finally {
      setBusyId(null);
    }
  };

  const handleResumeOrderPayment = async (reference: string) => {
    setBannerErr(null);
    setBusyId(`pay-${reference}`);
    try {
      const res = await apiRequest<{
        authorizationUrl?: string;
        paymentUrl?: string;
        data?: { authorizationUrl?: string };
      }>(`/api/v1/orders/${encodeURIComponent(reference)}/pay`, {
        method: "POST",
      });
      const url = res?.authorizationUrl || res?.paymentUrl || res?.data?.authorizationUrl;
      if (url) {
        window.location.href = url;
      } else {
        setBannerErr("Paystack payment link was not returned for this order.");
      }
    } catch (err) {
      setBannerErr(err instanceof ApiError ? err.message : "Could not resume payment.");
    } finally {
      setBusyId(null);
    }
  };

  const handleSubmitRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundRef || !refundReason.trim()) return;
    setBannerErr(null);
    setBannerMsg(null);
    setSubmittingRefund(true);
    try {
      await apiRequest(
        `/api/v1/orders/${encodeURIComponent(refundRef)}/refund-requests`,
        {
          method: "POST",
          body: { reason: refundReason.trim() },
        }
      );
      setBannerMsg(`Refund request submitted for order ${refundRef}.`);
      setRefundRef(null);
      setRefundReason("");
      await loadWallet();
    } catch (err) {
      setBannerErr(err instanceof ApiError ? err.message : "Refund request failed.");
    } finally {
      setSubmittingRefund(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#070707] text-white py-10 px-4">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-mono uppercase tracking-wider text-[#9ee04a]">
              Cryptographic Pass Wallet
            </p>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight mt-1">My Tickets</h1>
          </div>
          <Link
            href="/events"
            className="rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] px-4 py-2.5 text-xs font-mono font-extrabold uppercase text-black"
          >
            Explore Events
          </Link>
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
          <div className="py-16 flex items-center justify-center gap-2 text-xs font-mono text-white/60">
            <Loader2 className="h-5 w-5 animate-spin text-[#9ee04a]" />
            <span>Syncing your verified passes...</span>
          </div>
        ) : (
          <>
            {/* Active Tickets */}
            <div className="space-y-4">
              <h2 className="text-base font-extrabold">Issued QR Passes ({tickets.length})</h2>
              {tickets.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-8 text-center space-y-3">
                  <Ticket className="h-8 w-8 text-[#9ee04a] mx-auto" />
                  <p className="text-sm font-bold">No tickets in your wallet yet</p>
                  <p className="text-xs text-white/60">
                    Passes purchased with your account email appear here automatically.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {tickets.map((t) => {
                    const tierLabel = t.tierName || t.ticketTypeName || "Standard Pass";
                    return (
                      <div
                        key={t.id}
                        className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 flex flex-col justify-between gap-4"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="rounded-full border border-[#9ee04a]/40 bg-[#9ee04a]/15 px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase text-[#9ee04a]">
                              {t.status}
                            </span>
                            <span className="text-[11px] font-mono text-white/50">
                              {t.code || t.id.slice(-8).toUpperCase()}
                            </span>
                          </div>

                          <h3 className="text-lg font-extrabold">
                            {t.eventTitle || "Slotty Verified Event"}
                          </h3>
                          <p className="text-xs font-mono text-[#9ee04a]">{tierLabel}</p>
                          {t.venueName && (
                            <p className="text-xs text-white/60">{t.venueName}</p>
                          )}

                          {t.qrPayload && (
                            <div className="mt-2 rounded-xl border border-dashed border-white/20 bg-[#151515] p-3 flex items-center gap-2.5">
                              <QrCode className="h-5 w-5 text-[#9ee04a] shrink-0" />
                              <code className="text-[11px] font-mono text-white/80 break-all">
                                {t.qrPayload}
                              </code>
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-2 border-t border-white/10 pt-3">
                          <button
                            type="button"
                            disabled={busyId === `${t.id}-pdf`}
                            onClick={() =>
                              handleDownload(t.id, "pdf", t.code || t.id.slice(-6))
                            }
                            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] px-3 py-2 text-xs font-mono font-extrabold uppercase text-black"
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>PDF Pass</span>
                          </button>

                          <button
                            type="button"
                            disabled={busyId === `${t.id}-ics`}
                            onClick={() =>
                              handleDownload(t.id, "ics", t.code || t.id.slice(-6))
                            }
                            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 hover:border-[#9ee04a] px-3 py-2 text-xs font-mono font-bold uppercase text-white"
                          >
                            <CalendarPlus className="h-3.5 w-3.5 text-[#9ee04a]" />
                            <span>Calendar</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Order History & Refunds */}
            <div className="space-y-4">
              <h2 className="text-base font-extrabold">Order History ({orders.length})</h2>
              {orders.length === 0 ? (
                <p className="text-xs font-mono text-white/50">No orders recorded yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {orders.map((ord) => {
                    const upper = (ord.status || "").toUpperCase();
                    const isPending = upper === "PENDING";
                    const isPaid = upper === "PAID" || upper === "CONFIRMED";

                    return (
                      <div
                        key={ord.reference}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#0f0f0f] px-5 py-4"
                      >
                        <div className="space-y-0.5">
                          <p className="text-sm font-bold">
                            {ord.eventTitle || ord.reference}
                          </p>
                          <p className="text-xs font-mono text-white/55">
                            Ref: <span className="text-white">{ord.reference}</span> •{" "}
                            {formatNairaFromMinor(ord.totalMinor || 0)}
                          </p>
                        </div>

                        <div className="flex items-center gap-2.5">
                          <span className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-mono font-bold uppercase text-[#9ee04a]">
                            {ord.status}
                          </span>

                          {isPending && (
                            <button
                              type="button"
                              disabled={busyId === `pay-${ord.reference}`}
                              onClick={() => handleResumeOrderPayment(ord.reference)}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-[#9ee04a] px-3 py-1.5 text-xs font-mono font-extrabold uppercase text-black"
                            >
                              <CreditCard className="h-3.5 w-3.5" />
                              <span>Pay Now</span>
                            </button>
                          )}

                          {isPaid && (
                            <button
                              type="button"
                              onClick={() => setRefundRef(ord.reference)}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 hover:border-rose-400 px-3 py-1.5 text-xs font-mono font-bold uppercase text-white/80 hover:text-rose-300"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              <span>Request Refund</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}

        {/* Refund Modal */}
        {refundRef && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
            <form
              onSubmit={handleSubmitRefund}
              className="w-full max-w-md rounded-2xl border border-white/20 bg-[#111111] p-6 space-y-4"
            >
              <h3 className="text-lg font-extrabold">Request Order Refund</h3>
              <p className="text-xs font-mono text-white/65">
                Order Reference: <strong className="text-[#9ee04a]">{refundRef}</strong>
              </p>

              <div>
                <label className="block text-xs font-mono text-white/75 mb-1">
                  Reason for Refund *
                </label>
                <textarea
                  rows={3}
                  required
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  placeholder="Explain why you are requesting a refund..."
                  className="w-full rounded-xl border border-white/15 bg-[#181818] p-3 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setRefundRef(null);
                    setRefundReason("");
                  }}
                  className="rounded-xl border border-white/15 px-4 py-2 text-xs font-mono uppercase text-white/70"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingRefund}
                  className="rounded-xl bg-[#9ee04a] px-4 py-2 text-xs font-mono font-extrabold uppercase text-black"
                >
                  {submittingRefund ? "Submitting..." : "Submit Refund Request"}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}