"use client";

import { useEffect, useState } from "react";
import { Palette, Loader2 } from "lucide-react";
import { HostBrandingManager } from "@/components/branding/HostBrandingManager";
import { HostBranding } from "@/lib/brandingStore";

export default function BrandingPage() {
  const [branding, setBranding] = useState<HostBranding | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetch("/api/v1/host/branding")
      .then((res) => res.json())
      .then((res) => {
        if (res.success) setBranding(res.data);
      })
      .finally(() => setIsLoading(false));
  }, []);

  if (isLoading) {
    return (
      <div className="py-20 text-center space-y-3">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-600 mx-auto" />
        <p className="text-xs text-slate-500">Loading custom branding & white-label settings...</p>
      </div>
    );
  }

  if (!branding) {
    return <div className="py-12 text-center text-xs text-rose-600">Failed to load branding profile.</div>;
  }

  return (
    <div className="max-w-6xl mx-auto space-y-8 py-6 pb-12">
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <Palette className="h-6 w-6 text-emerald-600" />
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Host Custom Branding & White-Label Setup
          </h1>
        </div>
        <p className="text-xs sm:text-sm text-slate-600">
          Customize your ticketing subdomain, brand accent colors, logos, and PDF receipt templates.
        </p>
      </div>

      <HostBrandingManager initialBranding={branding} />
    </div>
  );
}