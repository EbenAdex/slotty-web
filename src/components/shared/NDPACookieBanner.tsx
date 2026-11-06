"use client";

import { useEffect, useState } from "react";
import { ShieldCheck, Cookie } from "lucide-react";

export function NDPACookieBanner() {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const consent = localStorage.getItem("slotty_ndpa_consent");
    if (!consent) {
      setIsVisible(true);
    }
  }, []);

  const handleAccept = () => {
    localStorage.setItem("slotty_ndpa_consent", "GRANTED");
    localStorage.setItem("slotty_ndpa_timestamp", new Date().toISOString());

    // Record anonymous visitor metric under NDPA guidelines
    fetch("/api/v1/analytics/visitor", { method: "POST" }).catch(() => {});

    setIsVisible(false);
  };

  if (!isVisible) return null;

  return (
    <div className="fixed bottom-0 inset-x-0 z-50 p-4 bg-slate-900/95 backdrop-blur text-white border-t border-slate-800 shadow-2xl animate-in slide-in-from-bottom-5">
      <div className="container mx-auto max-w-5xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
        <div className="flex items-start gap-3">
          <Cookie className="h-5 w-5 text-emerald-400 flex-shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-slate-100">
              <span>NDPA Data Compliance Notice</span>
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
            </div>
            <p className="text-slate-300 leading-relaxed max-w-2xl">
              Slotty Africa Limited collects minimal essential cookies for fraud protection, ticket holding, and platform analytics in compliance with the Nigeria Data Protection Act (NDPA). Personal details are strictly used for ticket issuance.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 self-end sm:self-auto flex-shrink-0">
          <button
            type="button"
            onClick={handleAccept}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 px-5 rounded-xl text-xs transition-colors shadow-sm"
          >
            Accept & Continue
          </button>
        </div>
      </div>
    </div>
  );
}