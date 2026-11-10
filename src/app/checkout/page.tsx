import { Suspense } from "react";
import CheckoutContent from "./CheckoutContent";

export const dynamic = "force-dynamic";

export default function CheckoutPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-950 p-12 text-center font-mono text-xs text-slate-400">
          Loading checkout session...
        </div>
      }
    >
      <CheckoutContent />
    </Suspense>
  );
}