
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Minus, Plus, ArrowRight, Check, Clock, Ticket as TicketIcon } from "lucide-react";
import { SlottyEvent } from "@/lib/eventsStore";
import { formatCurrency } from "@/lib/utils";

interface TicketSelectorProps {
  event: SlottyEvent;
}

const STUB_THEMES = [
  { bg: "bg-[#eae8e3]", text: "text-[#1c1917]", accent: "text-stone-600", border: "border-stone-300", badge: "bg-stone-900 text-[#eae8e3]" },
  { bg: "bg-[#d4c5a9]", text: "text-[#1c1917]", accent: "text-[#854d0e]", border: "border-[#b4a487]", badge: "bg-[#1c1917] text-[#d4c5a9]" },
  { bg: "bg-[#b85b52]", text: "text-white", accent: "text-rose-100", border: "border-[#9f473f]", badge: "bg-white text-[#b85b52]" },
];

export function TicketSelector({ event }: TicketSelectorProps) {
  const router = useRouter();
  const [quantities, setQuantities] = useState<{ [tierId: string]: number }>({});

  const handleQuantityChange = (tierId: string, delta: number, maxQty: number) => {
    const current = quantities[tierId] || 0;
    const updated = Math.max(0, Math.min(maxQty, current + delta));
    setQuantities((prev) => ({ ...prev, [tierId]: updated }));
  };

  const totalSelectedTickets = Object.values(quantities).reduce((a, b) => a + b, 0);
  const totalAmount = event.ticketTiers.reduce((sum, tier) => {
    return sum + (quantities[tier.id] || 0) * tier.price;
  }, 0);

  return (
    <div className="space-y-6 w-full min-w-0">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-800 pb-3 gap-2">
        <div>
          <h2 className="font-serif text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Choose Your Ticket
          </h2>
          <p className="text-xs text-slate-500 dark:text-stone-400 font-mono">
            Capacity limits strictly enforced by Slotty Gate Engine.
          </p>
        </div>
        <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-mono font-bold px-3 py-1 rounded-full flex items-center gap-1.5 flex-shrink-0">
          <Clock className="h-3.5 w-3.5" />
          <span>10-Min Hold</span>
        </div>
      </div>

      {/* Ticket List (Single Column Stacked Stubs) */}
      <div className="space-y-4">
        {event.ticketTiers.map((tier, idx) => {
          const theme = STUB_THEMES[idx % STUB_THEMES.length];
          const remaining = tier.totalQuantity - tier.soldCount;
          const currentQty = quantities[tier.id] || 0;
          const isSoldOut = remaining <= 0;

          return (
            <div
              key={tier.id}
              className={`relative ${theme.bg} ${theme.text} border ${theme.border} rounded-2xl overflow-hidden shadow-md transition-all duration-200 ${
                currentQty > 0 ? "ring-2 ring-emerald-500 border-emerald-500 shadow-xl" : ""
              }`}
            >
              {/* Top / Left Section */}
              <div className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-3 min-w-0">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`font-mono text-[9px] uppercase tracking-wider font-bold px-2 py-0.5 rounded ${theme.badge}`}>
                        {tier.price === 0 ? "FREE PASS" : "TICKET PASS"}
                      </span>
                      <span className="font-mono text-[10px] opacity-75">
                        {isSoldOut ? "SOLD OUT" : `${remaining} SPOTS LEFT`}
                      </span>
                    </div>

                    <h3 className="font-serif text-lg font-bold leading-snug break-words">
                      {tier.name}
                    </h3>
                    <p className={`text-xs ${theme.accent} line-clamp-2`}>
                      {tier.description || "General admission pass with gate verification access."}
                    </p>
                  </div>

                  <div className="text-right flex-shrink-0">
                    <span className="font-mono text-xl font-black block">
                      {tier.price === 0 ? "FREE" : formatCurrency(tier.price)}
                    </span>
                    <span className="text-[10px] font-mono opacity-75">Per Ticket</span>
                  </div>
                </div>
              </div>

              {/* Perforated Divider */}
              <div className="relative py-1">
                <div className="border-t-2 border-dashed border-current/25 w-full" />
                <div className="absolute -left-3 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-slate-950" />
                <div className="absolute -right-3 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-slate-950" />
              </div>

              {/* Bottom Control Bar */}
              <div className="p-4 pt-2 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-[10px] font-mono opacity-80 min-w-0 truncate">
                  <TicketIcon className="h-3.5 w-3.5 flex-shrink-0" />
                  <span className="truncate">VERIFIED QR PASS</span>
                </div>

                {isSoldOut ? (
                  <span className="text-xs font-bold font-mono opacity-60">SOLD OUT</span>
                ) : (
                  <div className="flex items-center gap-2.5 bg-black/80 text-white p-1.5 rounded-xl flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => handleQuantityChange(tier.id, -1, remaining)}
                      disabled={currentQty === 0}
                      className="h-7 w-7 rounded-lg bg-stone-800 hover:bg-stone-700 flex items-center justify-center font-bold disabled:opacity-30 transition-colors"
                    >
                      <Minus className="h-3.5 w-3.5 text-white" />
                    </button>
                    <span className="font-mono text-sm font-bold w-4 text-center">{currentQty}</span>
                    <button
                      type="button"
                      onClick={() => handleQuantityChange(tier.id, 1, remaining)}
                      disabled={currentQty >= remaining || currentQty >= 10}
                      className="h-7 w-7 rounded-lg bg-emerald-500 text-slate-950 flex items-center justify-center font-bold disabled:opacity-30 transition-colors"
                    >
                      <Plus className="h-3.5 w-3.5 text-slate-950" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Floating Checkout Bar */}
      {totalSelectedTickets > 0 && (
        <div className="sticky bottom-4 z-30 bg-slate-900 text-white border border-emerald-500/40 p-4 rounded-2xl shadow-2xl flex items-center justify-between gap-4 animate-in fade-in duration-200">
          <div className="space-y-0.5">
            <span className="text-[10px] font-mono uppercase text-stone-400 font-bold block">Selected Total</span>
            <div className="flex items-center gap-2">
              <span className="text-xl font-black text-white">{formatCurrency(totalAmount)}</span>
              <span className="text-xs text-emerald-400 font-mono font-bold">({totalSelectedTickets} passes)</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              const params = new URLSearchParams({
                event: event.slug,
                subtotalMinor: String(Math.round(totalAmount * 100)),
              });
              router.push(`/checkout?${params.toString()}`);
            }}
            className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-mono font-black px-5 py-3 rounded-xl text-xs uppercase tracking-wider transition-all flex items-center gap-2 shadow-lg shadow-emerald-500/20"
          >
            <span>Checkout</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}