"use client";

import { useState } from "react";
import { Tag, Plus, CheckCircle2, XCircle, Percent, Flame, Clock, Loader2, Power } from "lucide-react";
import { PromoCode, DiscountType } from "@/lib/promosStore";
import { formatCurrency, formatDate } from "@/lib/utils";

interface PromoCodeManagerProps {
  initialPromos: PromoCode[];
}

export function PromoCodeManager({ initialPromos }: PromoCodeManagerProps) {
  const [promos, setPromos] = useState<PromoCode[]>(initialPromos);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [code, setCode] = useState("");
  const [discountType, setDiscountType] = useState<DiscountType>("PERCENTAGE");
  const [discountValue, setDiscountValue] = useState("");
  const [maxUses, setMaxUses] = useState("100");
  const [minOrderAmount, setMinOrderAmount] = useState("0");
  const [expiresAt, setExpiresAt] = useState("2026-12-31T23:59");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "SUCCESS" | "ERROR"; msg: string } | null>(null);

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !discountValue || isSubmitting) return;

    setIsSubmitting(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/v1/promos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: code.trim().toUpperCase(),
          discountType,
          discountValue: Number(discountValue),
          maxUses: Number(maxUses),
          minOrderAmount: Number(minOrderAmount),
          expiresAt: new Date(expiresAt).toISOString(),
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setPromos((prev) => [data.data, ...prev]);
        setFeedback({ type: "SUCCESS", msg: data.message });
        setIsModalOpen(false);
        setCode("");
        setDiscountValue("");
      } else {
        setFeedback({ type: "ERROR", msg: data.message || "Failed to create promo code." });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleStatus = async (promoId: string, currentStatus: boolean) => {
    try {
      const res = await fetch("/api/v1/promos", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ promoId, isActive: !currentStatus }),
      });

      const data = await res.json();
      if (data.success) {
        setPromos((prev) =>
          prev.map((p) => (p.id === promoId ? { ...p, isActive: !currentStatus } : p))
        );
      }
    } catch {
      setFeedback({ type: "ERROR", msg: "Failed to update status." });
    }
  };

  return (
    <div className="space-y-8">
      {/* Feedback Alert */}
      {feedback && (
        <div
          className={`p-4 rounded-2xl border text-xs flex items-center justify-between ${
            feedback.type === "SUCCESS"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === "SUCCESS" ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <XCircle className="h-4 w-4 text-rose-600" />}
            <span>{feedback.msg}</span>
          </div>
          <button onClick={() => setFeedback(null)} className="text-slate-400 hover:text-slate-600">
            ×
          </button>
        </div>
      )}

      {/* Top Banner Action */}
      <div className="bg-slate-900 text-white p-6 rounded-3xl shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Flame className="h-5 w-5 text-amber-400" />
            <h2 className="font-extrabold text-base tracking-tight">Flash Sales & Custom Coupons</h2>
          </div>
          <p className="text-xs text-slate-400">
            Create percentage or flat-rate discount codes with usage limits to boost ticket velocity.
          </p>
        </div>

        <button
          onClick={() => setIsModalOpen(true)}
          className="inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-3 px-5 rounded-xl text-xs transition-colors shadow-lg"
        >
          <Plus className="h-4 w-4" />
          <span>Create Discount Code</span>
        </button>
      </div>

      {/* Promos List */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <h3 className="font-bold text-slate-900 text-base">Active & Past Promo Codes ({promos.length})</h3>
        </div>

        <div className="divide-y divide-slate-100">
          {promos.map((promo) => {
            const usagePercent = Math.min(100, Math.round((promo.usedCount / promo.maxUses) * 100));
            const isExpired = new Date(promo.expiresAt) < new Date();

            return (
              <div key={promo.id} className="p-5 space-y-3 hover:bg-slate-50/50 transition-colors">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-black text-sm bg-slate-900 text-white px-2.5 py-1 rounded-lg">
                        {promo.code}
                      </span>
                      <span
                        className={`font-bold text-[10px] px-2.5 py-0.5 rounded-full ${
                          promo.isActive && !isExpired
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-rose-100 text-rose-800"
                        }`}
                      >
                        {isExpired ? "EXPIRED" : promo.isActive ? "ACTIVE" : "DISABLED"}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">{promo.eventTitle}</p>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <p className="font-extrabold text-slate-900 text-sm">
                        {promo.discountType === "PERCENTAGE"
                          ? `${promo.discountValue}% OFF`
                          : formatCurrency(promo.discountValue) + " OFF"}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        Min. Order: {promo.minOrderAmount > 0 ? formatCurrency(promo.minOrderAmount) : "None"}
                      </p>
                    </div>

                    <button
                      onClick={() => handleToggleStatus(promo.id, promo.isActive)}
                      className={`p-2 rounded-xl border transition-colors ${
                        promo.isActive
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                          : "bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200"
                      }`}
                      title={promo.isActive ? "Deactivate Code" : "Activate Code"}
                    >
                      <Power className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Progress Bar & Expiration */}
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-slate-500">
                    <span>Usage: {promo.usedCount} / {promo.maxUses} tickets claimed ({usagePercent}%)</span>
                    <span>Expires {formatDate(promo.expiresAt)}</span>
                  </div>
                  <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        usagePercent >= 100 ? "bg-rose-500" : "bg-emerald-500"
                      }`}
                      style={{ width: `${usagePercent}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Create Promo Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-100 p-6 space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2">
                <Tag className="h-5 w-5 text-emerald-600" />
                <h3 className="font-bold text-slate-900 text-base">Create Promotional Code</h3>
              </div>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                ×
              </button>
            </div>

            <form onSubmit={handleCreatePromo} className="space-y-4 text-xs">
              <div className="space-y-1.5">
                <label className="font-semibold text-slate-700">Promo Code String (Uppercase)</label>
                <input
                  type="text"
                  placeholder="e.g. LAGOS2026"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 font-mono focus:outline-none focus:ring-2 focus:ring-emerald-600 uppercase"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="font-semibold text-slate-700">Discount Type</label>
                  <select
                    value={discountType}
                    onChange={(e) => setDiscountType(e.target.value as DiscountType)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    <option value="PERCENTAGE">Percentage (%)</option>
                    <option value="FLAT">Flat Amount (₦)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="font-semibold text-slate-700">Discount Value</label>
                  <input
                    type="number"
                    placeholder={discountType === "PERCENTAGE" ? "15" : "2000"}
                    value={discountValue}
                    onChange={(e) => setDiscountValue(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="font-semibold text-slate-700">Maximum Usage Limit</label>
                  <input
                    type="number"
                    value={maxUses}
                    onChange={(e) => setMaxUses(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="font-semibold text-slate-700">Min. Order (₦)</label>
                  <input
                    type="number"
                    value={minOrderAmount}
                    onChange={(e) => setMinOrderAmount(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-slate-700">Expiration Date & Time</label>
                <input
                  type="datetime-local"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting || !code.trim() || !discountValue}
                className="w-full flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3.5 px-4 rounded-xl text-xs transition-colors disabled:opacity-50 mt-2"
              >
                {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <span>Publish Discount Code</span>}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}