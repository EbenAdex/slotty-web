"use client";

import { useEffect, useState } from "react";
import { CreditCard, Loader2 } from "lucide-react";
import { formatCurrency } from "@/lib/utils";

interface PaystackCheckoutProps {
  email: string;
  amountInKobo: number;
  reference: string;
  onSuccess: (reference: string) => void;
  onClose: () => void;
}

declare global {
  interface Window {
    PaystackPop?: {
      setup: (options: Record<string, unknown>) => { openIframe: () => void };
    };
  }
}

export function PaystackCheckout({
  email,
  amountInKobo,
  reference,
  onSuccess,
  onClose,
}: PaystackCheckoutProps) {
  const [scriptLoaded, setScriptLoaded] = useState(false);
  const [isSimulating, setIsSimulating] = useState(false);

  const paystackKey = process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY;
  const isRealKeyConfigured = paystackKey && paystackKey.startsWith("pk_");

  useEffect(() => {
    if (isRealKeyConfigured) {
      const script = document.createElement("script");
      script.src = "https://js.paystack.co/v1/inline.js";
      script.async = true;
      script.onload = () => setScriptLoaded(true);
      document.body.appendChild(script);

      return () => {
        document.body.removeChild(script);
      };
    } else {
      setScriptLoaded(true);
    }
  }, [isRealKeyConfigured]);

  const handlePay = () => {
    // If a valid Paystack key is set, launch Paystack Inline
    if (isRealKeyConfigured && window.PaystackPop) {
      const handler = window.PaystackPop.setup({
        key: paystackKey,
        email,
        amount: amountInKobo,
        ref: reference,
        currency: "NGN",
        callback: (response: { reference: string }) => {
          onSuccess(response.reference);
        },
        onClose: () => {
          onClose();
        },
      });

      handler.openIframe();
    } else {
      // Simulation mode for testing without Paystack credentials
      setIsSimulating(true);
      setTimeout(() => {
        onSuccess(reference);
      }, 1500);
    }
  };

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={handlePay}
        disabled={!scriptLoaded || isSimulating}
        className="w-full flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3.5 px-4 rounded-xl text-sm transition-colors disabled:opacity-50"
      >
        {isSimulating ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Simulating Paystack Payment...</span>
          </>
        ) : (
          <>
            <CreditCard className="h-4 w-4" />
            <span>Pay {formatCurrency(amountInKobo / 100)} {isRealKeyConfigured ? "with Paystack" : "(Test Mode)"}</span>
          </>
        )}
      </button>

      {!isRealKeyConfigured && (
        <p className="text-[10px] text-center text-amber-600 font-medium">
          Note: Simulated payment mode active. Add <code>NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY</code> in <code>.env.local</code> for real Paystack popup.
        </p>
      )}
    </div>
  );
}