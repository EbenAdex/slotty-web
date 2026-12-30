"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  AlertCircle,
  Loader2,
  Ticket,
  ArrowRight,
} from "lucide-react";
import {
  getOrderStatus,
  getOrderReceipt,
  OrderStatusDto,
  OrderReceiptDto,
} from "@/lib/slotty-discovery";
import {
  extractOrderDirectorDiscount,
  formatMinorCurrency,
  loadOrderDirectorDiscount,
  type DirectorOrderDiscount,
} from "@/lib/director-codes";
import { formatNairaFromMinor } from "@/types/api";

function CheckoutReturnContent() {
  const searchParams = useSearchParams();
  const reference =
    searchParams.get("reference") || searchParams.get("trxref") || "";

  const [statusData, setStatusData] = useState<OrderStatusDto | null>(null);
  const [receipt, setReceipt] = useState<OrderReceiptDto | null>(null);
  const [appliedDiscount, setAppliedDiscount] =
    useState<DirectorOrderDiscount | null>(null);
  const [currency, setCurrency] = useState("NGN");
  const [error, setError] = useState<string | null>(null);
  const [attempts, setAttempts] = useState(0);

  useEffect(() => {
    if (!reference) {
      setError("No payment reference was found in the callback URL.");
      return;
    }

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const pollStatus = async (attempt: number) => {
      try {
        const res = await getOrderStatus(reference);
        if (cancelled) return;
        setStatusData(res);
        setAttempts(attempt);

        const resCurrency = (res as { currency?: string } | null)?.currency;
        if (typeof resCurrency === "string" && resCurrency) {
          setCurrency(resCurrency);
        }

        const statusDiscount = extractOrderDirectorDiscount(res);
        if (statusDiscount) setAppliedDiscount(statusDiscount);

        const upper = (res.status || "").toUpperCase();
        if (upper === "PAID" || upper === "CONFIRMED") {
          const fullReceipt = await getOrderReceipt(reference).catch(() => null);
          if (cancelled) return;
          if (fullReceipt) {
            setReceipt(fullReceipt);
            const receiptCurrency = (fullReceipt as { currency?: string } | null)
              ?.currency;
            if (typeof receiptCurrency === "string" && receiptCurrency) {
              setCurrency(receiptCurrency);
            }
          }
          const discount =
            extractOrderDirectorDiscount(fullReceipt) ??
            statusDiscount ??
            loadOrderDirectorDiscount(reference);
          if (discount) setAppliedDiscount(discount);
          return;
        }

        if (upper === "FAILED" || upper === "CANCELLED") {
          return;
        }

        if (attempt < 10) {
          timer = setTimeout(() => pollStatus(attempt + 1), 2500);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to verify payment status right now."
          );
        }
      }
    };

    pollStatus(1);

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [reference]);

  const upperStatus = (statusData?.status || "PENDING").toUpperCase();
  const isPaid = upperStatus === "PAID" || upperStatus === "CONFIRMED";
  const isFailed = upperStatus === "FAILED" || upperStatus === "CANCELLED";

  return (
    <div className="min-h-screen bg-[#070707] text-white flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#0f0f0f] p-7 space-y-6">
        {error ? (
          <div className="space-y-3 text-center">
            <AlertCircle className="h-10 w-10 text-rose-400 mx-auto" />
            <h1 className="text-xl font-black">Payment Verification Issue</h1>
            <p className="text-xs font-mono text-rose-300">{error}</p>
          </div>
        ) : isPaid ? (
          <div className="space-y-3 text-center">
            <CheckCircle2 className="h-12 w-12 text-[#9ee04a] mx-auto" />
            <p className="text-xs font-mono uppercase tracking-wider text-[#9ee04a]">
              Payment Confirmed
            </p>
            <h1 className="text-2xl font-black">Your Passes Are Ready</h1>
            <p className="text-xs text-white/65">
              Order <span className="font-mono text-white">{reference}</span> has been
              verified and your cryptographic QR passes are issued.
            </p>
          </div>
        ) : isFailed ? (
          <div className="space-y-3 text-center">
            <AlertCircle className="h-12 w-12 text-rose-400 mx-auto" />
            <h1 className="text-2xl font-black">Payment Not Completed</h1>
            <p className="text-xs text-white/65">
              Order <span className="font-mono text-white">{reference}</span> returned status{" "}
              <span className="font-mono text-rose-300">{upperStatus}</span>.
            </p>
          </div>
        ) : (
          <div className="space-y-3 text-center">
            <Loader2 className="h-10 w-10 text-[#9ee04a] animate-spin mx-auto" />
            <p className="text-xs font-mono uppercase tracking-wider text-[#9ee04a]">
              Confirming With Paystack ({attempts}/10)
            </p>
            <h1 className="text-xl font-black">Verifying Transaction...</h1>
            <p className="text-xs text-white/60 flex items-center justify-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-[#9ee04a]" />
              <span>Hold tight while we finalize your ticket issuance.</span>
            </p>
          </div>
        )}

        {(receipt || statusData) && (
          <div className="rounded-xl border border-white/10 bg-[#151515] p-4 space-y-2 text-xs font-mono">
            <div className="flex justify-between">
              <span className="text-white/50">REFERENCE</span>
              <span className="text-white">{reference}</span>
            </div>
            {(receipt?.eventTitle || statusData?.eventTitle) && (
              <div className="flex justify-between">
                <span className="text-white/50">EVENT</span>
                <span className="text-right">
                  {receipt?.eventTitle || statusData?.eventTitle}
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-white/50">STATUS</span>
              <span className="text-[#9ee04a] font-bold">{upperStatus}</span>
            </div>
            {typeof (receipt?.totalMinor ?? statusData?.totalMinor) === "number" && (
              <div className="flex justify-between">
                <span className="text-white/50">AMOUNT</span>
                <span>
                  {formatNairaFromMinor(
                    (receipt?.totalMinor ?? statusData?.totalMinor) || 0
                  )}
                </span>
              </div>
            )}
          </div>
        )}

        {appliedDiscount && (
          <div className="rounded-xl border border-[#9ee04a]/30 bg-[#9ee04a]/10 p-3 text-xs text-[#d6f5ab]">
            <div className="flex items-center justify-between font-semibold text-[#9ee04a]">
              <span>Director code ({appliedDiscount.code})</span>
              <span className="font-mono">
                -{formatMinorCurrency(appliedDiscount.savingsMinor, currency)}
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between font-mono text-[11px] text-white/75">
              <span>Slotty fee</span>
              <span>
                <span className="line-through opacity-60">
                  {formatMinorCurrency(appliedDiscount.originalFeeMinor, currency)}
                </span>{" "}
                →{" "}
                <span className="text-[#9ee04a]">
                  {formatMinorCurrency(appliedDiscount.discountedFeeMinor, currency)}
                </span>
              </span>
            </div>
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2.5">
          <Link
            href="/tickets"
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] px-4 py-3 text-xs font-mono font-extrabold uppercase text-black"
          >
            <Ticket className="h-4 w-4" />
            <span>Open My Tickets</span>
          </Link>
          <Link
            href="/events"
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 hover:border-white/30 px-4 py-3 text-xs font-mono font-bold uppercase text-white"
          >
            <span>Explore More</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function CheckoutReturnPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#070707] text-white flex items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-[#9ee04a]" />
        </div>
      }
    >
      <CheckoutReturnContent />
    </Suspense>
  );
}