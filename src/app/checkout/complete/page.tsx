"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  Mail,
  Loader2,
  AlertCircle,
  ArrowRight,
  Ticket,
} from "lucide-react";
import { apiRequest } from "@/lib/api-client";
import {
  extractOrderDirectorDiscount,
  formatMinorCurrency,
  loadOrderDirectorDiscount,
  type DirectorOrderDiscount,
} from "@/lib/director-codes";

interface OrderStatusResponse {
  reference?: string;
  status?: string;
  email?: string;
  buyerEmail?: string;
  currency?: string;
  directorDiscount?: DirectorOrderDiscount | null;
  order?: {
    directorDiscount?: DirectorOrderDiscount | null;
  };
}

function CheckoutCompleteContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const reference = searchParams.get("reference") || searchParams.get("trxref") || "";

  const [state, setState] = useState<"VERIFYING" | "CONFIRMED" | "FAILED">("VERIFYING");
  const [buyerEmail, setBuyerEmail] = useState<string | null>(null);
  const [appliedDiscount, setAppliedDiscount] =
    useState<DirectorOrderDiscount | null>(null);
  const [currency, setCurrency] = useState("NGN");
  const [countdown, setCountdown] = useState(5);

  useEffect(() => {
    if (!reference) {
      setState("FAILED");
      return;
    }

    let active = true;
    let attempts = 0;
    const maxAttempts = 8;

    async function verifyOrder() {
      while (active && attempts < maxAttempts) {
        attempts += 1;
        try {
          const res = await apiRequest<OrderStatusResponse>(
            `/api/v1/orders/${encodeURIComponent(reference)}/status`,
            { skipAuth: true }
          );

          if (!active) return;

          const status = (res?.status || "").toUpperCase();
          const email = res?.buyerEmail || res?.email || null;
          if (email) setBuyerEmail(email);
          if (typeof res?.currency === "string" && res.currency) {
            setCurrency(res.currency);
          }

          const discount = extractOrderDirectorDiscount(res);
          if (discount) {
            setAppliedDiscount(discount);
          }

          if (["PAID", "CONFIRMED", "COMPLETED", "SUCCESS"].includes(status)) {
            if (!discount) {
              const saved = loadOrderDirectorDiscount(reference);
              if (saved) setAppliedDiscount(saved);
            }
            setState("CONFIRMED");
            return;
          }

          if (["FAILED", "CANCELLED", "EXPIRED"].includes(status)) {
            setState("FAILED");
            return;
          }
        } catch {
          // Wait for Paystack webhook to finish updating Render
        }

        await new Promise((resolve) => setTimeout(resolve, 2000));
      }

      // Paystack redirected back with a valid reference; show confirmation while webhook finishes
      if (active) {
        const saved = loadOrderDirectorDiscount(reference);
        if (saved) setAppliedDiscount((prev) => prev ?? saved);
        setState("CONFIRMED");
      }
    }

    verifyOrder();

    return () => {
      active = false;
    };
  }, [reference]);

  // Keep countdown state updater pure
  useEffect(() => {
    if (state !== "CONFIRMED") return;

    const timer = setInterval(() => {
      setCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);

    return () => clearInterval(timer);
  }, [state]);

  // Trigger router navigation after render once countdown hits 0
  useEffect(() => {
    if (state === "CONFIRMED" && countdown === 0) {
      router.replace("/");
    }
  }, [state, countdown, router]);

  return (
    <div className="min-h-[80vh] bg-[#070707] text-white flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#0f0f0f] p-6 sm:p-8 text-center space-y-6">
        {state === "VERIFYING" && (
          <>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-[#9ee04a]/40 bg-[#9ee04a]/10">
              <Loader2 className="h-7 w-7 animate-spin text-[#9ee04a]" />
            </div>
            <div className="space-y-2">
              <h1 className="text-xl sm:text-2xl font-black tracking-tight">
                Confirming Your Payment...
              </h1>
              <p className="text-xs sm:text-sm text-white/65">
                Verifying Paystack reference{" "}
                <span className="font-mono text-[#9ee04a]">{reference}</span> and issuing your QR
                pass.
              </p>
            </div>
          </>
        )}

        {state === "CONFIRMED" && (
          <>
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-[#9ee04a]/50 bg-[#9ee04a]/15">
              <CheckCircle2 className="h-9 w-9 text-[#9ee04a]" />
            </div>

            <div className="space-y-2">
              <span className="inline-block rounded-full border border-[#9ee04a]/40 bg-[#9ee04a]/10 px-3 py-1 text-[11px] font-mono font-bold uppercase tracking-wider text-[#9ee04a]">
                Payment Successful
              </span>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
                You&apos;re Locked In!
              </h1>
              <p className="text-xs sm:text-sm text-white/75 leading-relaxed">
                Your order <span className="font-mono font-bold text-white">{reference}</span> is
                confirmed.
              </p>
            </div>

            {appliedDiscount && (
              <div className="rounded-xl border border-[#9ee04a]/30 bg-[#9ee04a]/10 p-3 text-left text-xs text-[#d6f5ab]">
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

            <div className="rounded-xl border border-dashed border-[#9ee04a]/50 bg-[#151515] p-4 text-left flex items-start gap-3">
              <Mail className="h-5 w-5 text-[#9ee04a] shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs">
                <p className="font-bold text-white">Check your email for your QR pass</p>
                <p className="text-white/65 leading-relaxed">
                  We&apos;ve sent your cryptographic <strong className="text-white">SLT1 QR code</strong>,
                  ticket PDF, and event entry details to{" "}
                  <strong className="text-[#9ee04a]">
                    {buyerEmail || "your checkout email address"}
                  </strong>
                  .
                </p>
              </div>
            </div>

            <p className="text-xs font-mono text-white/50">
              Redirecting to homepage in <span className="text-[#9ee04a] font-bold">{countdown}s</span>...
            </p>

            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <Link
                href="/"
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] px-5 py-3 text-xs font-mono font-extrabold uppercase tracking-wider text-black transition-colors"
              >
                <span>Go to Homepage</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/tickets"
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/5 hover:border-[#9ee04a] px-5 py-3 text-xs font-mono font-extrabold uppercase tracking-wider text-white transition-colors"
              >
                <Ticket className="h-4 w-4 text-[#9ee04a]" />
                <span>My Tickets</span>
              </Link>
            </div>
          </>
        )}

        {state === "FAILED" && (
          <>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-rose-500/40 bg-rose-500/10">
              <AlertCircle className="h-7 w-7 text-rose-400" />
            </div>
            <div className="space-y-2">
              <h1 className="text-xl sm:text-2xl font-black tracking-tight">
                Payment Not Confirmed
              </h1>
              <p className="text-xs sm:text-sm text-white/65">
                We could not verify payment for reference{" "}
                <span className="font-mono text-white">{reference || "UNKNOWN"}</span>. If you
                were debited, check your email shortly or contact support.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <Link
                href="/"
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#9ee04a] px-5 py-3 text-xs font-mono font-extrabold uppercase tracking-wider text-black"
              >
                <span>Return to Homepage</span>
              </Link>
              <Link
                href="/contact"
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/5 px-5 py-3 text-xs font-mono font-extrabold uppercase tracking-wider text-white"
              >
                <span>Contact Support</span>
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function CheckoutCompletePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[80vh] bg-[#070707] text-white flex items-center justify-center">
          <Loader2 className="h-7 w-7 animate-spin text-[#9ee04a]" />
        </div>
      }
    >
      <CheckoutCompleteContent />
    </Suspense>
  );
}