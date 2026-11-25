"use client";

import { useState, useEffect, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, Clock, XCircle, Loader2, Ticket, RefreshCw } from "lucide-react";
import { apiRequest } from "@/lib/api-client";
import { OrderStatusDto } from "@/types/api";
import { RefundRequestModal } from "@/components/orders/RefundRequestModal";

export default function OrderStatusReturnPage() {
  const params = useParams<{ reference: string }>();
  const [orderStatus, setOrderStatus] = useState<OrderStatusDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const checkStatus = useCallback(async () => {
    if (!params?.reference) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await apiRequest<OrderStatusDto>(
        `/api/v1/orders/${encodeURIComponent(params.reference)}/status`,
        { skipAuth: true }
      );
      setOrderStatus(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not verify order status.");
    } finally {
      setLoading(false);
    }
  }, [params?.reference]);

  useEffect(() => {
    checkStatus();
  }, [checkStatus]);

  return (
    <div className="min-h-[80vh] bg-[#070707] text-white flex items-center justify-center py-12 px-4">
      <div className="max-w-md w-full rounded-2xl border border-white/15 bg-[#0f0f0f] p-8 text-center space-y-5">
        {loading ? (
          <>
            <Loader2 className="h-10 w-10 animate-spin text-[#9ee04a] mx-auto" />
            <h1 className="text-xl font-extrabold">Verifying Your Payment...</h1>
            <p className="text-xs font-mono text-white/60">
              Confirming order #{params?.reference} with Paystack...
            </p>
          </>
        ) : errorMsg || !orderStatus ? (
          <>
            <XCircle className="h-10 w-10 text-rose-400 mx-auto" />
            <h1 className="text-xl font-extrabold">Order Verification Error</h1>
            <p className="text-xs font-mono text-rose-300">{errorMsg}</p>
            <button
              type="button"
              onClick={checkStatus}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-mono font-bold uppercase"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Retry Verification</span>
            </button>
          </>
        ) : orderStatus.status === "PAID" ? (
          <>
            <CheckCircle2 className="h-12 w-12 text-[#9ee04a] mx-auto" />
            <div className="space-y-1">
              <p className="text-xs font-mono uppercase text-[#9ee04a]">Order Confirmed</p>
              <h1 className="text-2xl font-black">{orderStatus.eventTitle || "Tickets Issued!"}</h1>
              <p className="text-xs font-mono text-white/60">
                Ref #{orderStatus.reference} • {orderStatus.ticketCount} QR Pass(es) Issued
              </p>
            </div>
            <Link
              href="/tickets"
              className="w-full py-3 rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] text-black text-xs font-mono font-extrabold uppercase tracking-wider flex items-center justify-center gap-2"
            >
              <Ticket className="h-4 w-4" />
              <span>Open My QR Tickets</span>
            </Link>
            <div className="pt-2 border-t border-white/10 flex justify-center">
              <RefundRequestModal defaultReference={orderStatus.reference} />
            </div>
          </>
        ) : (
          <>
            <Clock className="h-10 w-10 text-amber-400 mx-auto" />
            <div className="space-y-1">
              <p className="text-xs font-mono uppercase text-amber-300">
                Status: {orderStatus.status}
              </p>
              <h1 className="text-xl font-extrabold">Awaiting Payment Confirmation</h1>
              <p className="text-xs text-white/60">
                Order #{orderStatus.reference}. Click refresh if you just completed Paystack checkout.
              </p>
            </div>
            <button
              type="button"
              onClick={checkStatus}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#9ee04a] text-black text-xs font-mono font-extrabold uppercase"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Refresh Status</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}