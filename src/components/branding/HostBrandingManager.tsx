"use client";

import { useState } from "react";
import Image from "next/image";
import { Palette, Globe, FileText, CheckCircle2, ShieldCheck, ExternalLink, Loader2, RefreshCw } from "lucide-react";
import { HostBranding } from "@/lib/brandingStore";

interface HostBrandingManagerProps {
  initialBranding: HostBranding;
}

const PRESET_COLORS = [
  { name: "Emerald Slotty", hex: "#059669" },
  { name: "Royal Purple", hex: "#7c3aed" },
  { name: "Electric Indigo", hex: "#4f46e5" },
  { name: "Crimson Red", hex: "#e11d48" },
  { name: "Obsidian Night", hex: "#0f172a" },
  { name: "Sunset Gold", hex: "#d97706" },
];

export function HostBrandingManager({ initialBranding }: HostBrandingManagerProps) {
  const [branding, setBranding] = useState<HostBranding>(initialBranding);
  const [subdomainPrefix, setSubdomainPrefix] = useState(
    initialBranding.subdomain.replace(/\.slotty\.africa$/, "")
  );
  const [customDomain, setCustomDomain] = useState(initialBranding.customDomain || "");
  const [primaryColor, setPrimaryColor] = useState(initialBranding.primaryColor);
  const [customLogoUrl, setCustomLogoUrl] = useState(initialBranding.customLogoUrl);
  const [customReceiptHeader, setCustomReceiptHeader] = useState(initialBranding.customReceiptHeader);
  const [customReceiptFooter, setCustomReceiptFooter] = useState(initialBranding.customReceiptFooter);
  const [enableWhiteLabel, setEnableWhiteLabel] = useState(initialBranding.enableWhiteLabelReceipts);
  const [supportEmail, setSupportEmail] = useState(initialBranding.supportEmail);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleSaveBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/v1/host/branding", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subdomain: subdomainPrefix,
          customDomain,
          primaryColor,
          customLogoUrl,
          customReceiptHeader,
          customReceiptFooter,
          enableWhiteLabelReceipts: enableWhiteLabel,
          supportEmail,
        }),
      });

      const data = await res.json();
      if (data.success) {
        setBranding(data.data);
        setFeedback("Branding settings saved successfully!");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Top Banner Status */}
      {feedback && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs text-emerald-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 flex-shrink-0" />
            <span>{feedback}</span>
          </div>
          <button onClick={() => setFeedback(null)} className="text-slate-400 hover:text-slate-600">
            ×
          </button>
        </div>
      )}

      {/* Grid: Settings Form & Live White-Label Receipt Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Form (7 Cols) */}
        <form onSubmit={handleSaveBranding} className="lg:col-span-7 space-y-6">
          {/* Subdomain & Custom Routing */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-sm">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <Globe className="h-5 w-5 text-emerald-600" />
              <h3 className="font-bold text-slate-900 text-base">Custom Subdomain & Routing</h3>
            </div>

            <div className="space-y-3 text-xs">
              <div className="space-y-1.5">
                <label className="font-semibold text-slate-700">Slotty Vanity Subdomain</label>
                <div className="flex items-center">
                  <input
                    type="text"
                    value={subdomainPrefix}
                    onChange={(e) => setSubdomainPrefix(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
                    className="w-full px-4 py-2.5 bg-slate-50 rounded-l-xl border border-r-0 border-slate-200 font-mono text-xs focus:outline-none focus:bg-white"
                    required
                  />
                  <span className="bg-slate-100 text-slate-600 font-mono text-xs px-3 py-2.5 rounded-r-xl border border-slate-200 font-bold whitespace-nowrap">
                    .slotty.africa
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-slate-700">Custom Domain (CNAME Alias)</label>
                <input
                  type="text"
                  placeholder="e.g. tickets.dettydecember.com"
                  value={customDomain}
                  onChange={(e) => setCustomDomain(e.target.value)}
                  className="w-full px-4 py-2.5 bg-white rounded-xl border border-slate-200 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>
          </div>

          {/* Color Palette & Custom Logo */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-sm">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <Palette className="h-5 w-5 text-emerald-600" />
              <h3 className="font-bold text-slate-900 text-base">Brand Accent Color & Logo</h3>
            </div>

            <div className="space-y-4 text-xs">
              <div className="space-y-2">
                <label className="font-semibold text-slate-700 block">Brand Color Palette</label>
                <div className="flex flex-wrap gap-2">
                  {PRESET_COLORS.map((preset) => (
                    <button
                      key={preset.hex}
                      type="button"
                      onClick={() => setPrimaryColor(preset.hex)}
                      className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-[11px] font-semibold transition-all ${
                        primaryColor === preset.hex
                          ? "border-slate-900 bg-slate-900 text-white shadow-sm"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      <span className="h-3 w-3 rounded-full border border-black/10" style={{ backgroundColor: preset.hex }} />
                      <span>{preset.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-slate-700">Custom Logo Image URL</label>
                <input
                  type="url"
                  value={customLogoUrl}
                  onChange={(e) => setCustomLogoUrl(e.target.value)}
                  className="w-full px-4 py-2.5 bg-white rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>
          </div>

          {/* White-Label Receipt Controls */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-sm">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <FileText className="h-5 w-5 text-emerald-600" />
              <h3 className="font-bold text-slate-900 text-base">White-Label Receipt Customization</h3>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                <div>
                  <span className="font-bold text-slate-900 block">Enable White-Label PDF Receipts</span>
                  <p className="text-slate-500 text-[11px]">Replace standard Slotty receipt styling with host brand colors.</p>
                </div>
                <input
                  type="checkbox"
                  checked={enableWhiteLabel}
                  onChange={(e) => setEnableWhiteLabel(e.target.checked)}
                  className="h-4 w-4 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-slate-700">Custom Receipt Header Text</label>
                <input
                  type="text"
                  value={customReceiptHeader}
                  onChange={(e) => setCustomReceiptHeader(e.target.value)}
                  className="w-full px-4 py-2.5 bg-white rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-slate-700">Custom Receipt Footer Message</label>
                <textarea
                  rows={2}
                  value={customReceiptFooter}
                  onChange={(e) => setCustomReceiptFooter(e.target.value)}
                  className="w-full p-3 bg-white rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-slate-700">Support Email (Displayed on Receipt)</label>
                <input
                  type="email"
                  value={supportEmail}
                  onChange={(e) => setSupportEmail(e.target.value)}
                  className="w-full px-4 py-2.5 bg-white rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3.5 px-4 rounded-xl text-xs transition-colors disabled:opacity-50 shadow-lg"
          >
            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <span>Save Custom Branding Settings</span>}
          </button>
        </form>

        {/* Right Live White-Label Receipt Preview (5 Cols) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="sticky top-24">
            <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider text-slate-400 mb-2">
              Live White-Label Receipt Preview
            </h4>

            <div className="bg-white rounded-3xl border-2 shadow-xl p-6 space-y-5 overflow-hidden transition-all" style={{ borderColor: primaryColor }}>
              {/* Receipt Header Banner */}
              <div className="p-4 rounded-2xl text-white space-y-2 transition-all" style={{ backgroundColor: primaryColor }}>
                <div className="flex items-center justify-between">
                  <div className="relative h-7 w-7 rounded-lg overflow-hidden bg-white/20">
                    <Image src={customLogoUrl} alt="Logo" fill className="object-cover" sizes="28px" />
                  </div>
                  <span className="text-[10px] font-mono opacity-80">Ref: SLT-PREVIEW</span>
                </div>
                <h5 className="font-bold text-sm leading-snug">{customReceiptHeader || "Official Event Receipt"}</h5>
              </div>

              {/* Sample Ticket Line Item */}
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Event:</span>
                  <strong className="text-slate-900">Detty December Wave: Lagos Live</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Tier:</span>
                  <strong style={{ color: primaryColor }}>VIP Access Pass × 1</strong>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-2 font-bold text-slate-900">
                  <span>Total Amount:</span>
                  <span>₦35,175</span>
                </div>
              </div>

              {/* Custom Footer */}
              <div className="text-[11px] text-slate-600 space-y-1 bg-slate-50 p-3 rounded-xl border border-slate-100">
                <p className="font-semibold text-slate-800">Host Support Contact:</p>
                <p className="text-emerald-700 font-mono">{supportEmail}</p>
                <p className="text-[10px] text-slate-400 pt-1 border-t border-slate-200 mt-1">{customReceiptFooter}</p>
              </div>

              {/* Footer Powered By Tag */}
              <div className="text-center pt-1 border-t border-slate-100">
                <span className="text-[10px] text-slate-400">
                  {enableWhiteLabel ? "White-Label Pass • Slotty Africa Limited" : "Powered by Slotty Africa Limited"}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}