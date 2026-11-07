"use client";

import { useEffect, useState } from "react";
import { Tag, Loader2 } from "lucide-react";
import { PromoCodeManager } from "@/components/promos/PromoCodeManager";
import { PromoCode } from "@/lib/promosStore";

export default function PromosPage() {
  const [promos, setPromos] = useState<PromoCode[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetch("/api/v1/promos")
      .then((res) => res.json())
      .then((res) => {
        if (res.success) setPromos(res.data);
      })
      .finally(() => setIsLoading(false));
  }, []);

  if (isLoading) {
    return (
      <div className="py-20 text-center space-y-3">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-600 mx-auto" />
        <p className="text-xs text-slate-500">Loading promotional codes & flash sales...</p>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-8 py-6 pb-12">
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <Tag className="h-6 w-6 text-emerald-600" />
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Promo Codes & Flash Sales
          </h1>
        </div>
        <p className="text-xs sm:text-sm text-slate-600">
          Configure discount campaigns, track redemption stats, and manage ticket sales incentives.
        </p>
      </div>

      <PromoCodeManager initialPromos={promos} />
    </div>
  );
}