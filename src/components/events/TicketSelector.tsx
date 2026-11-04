"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Minus, Plus, ShoppingBag, ShieldAlert } from "lucide-react";
import { Event, TicketTier } from "@/types";
import { formatCurrency } from "@/lib/utils";

interface TicketSelectorProps {
  event: Event;
}

export function TicketSelector({ event }: TicketSelectorProps) {
  const router = useRouter();
  const [quantities, setQuantities] = useState<Record<string, number>>({});

  const handleQuantityChange = (tier: TicketTier, delta: number) => {
    const currentQty = quantities[tier.id] || 0;
    const remainingInTier = tier.capacity - tier.soldCount;
    const maxAllowed = Math.min(tier.maxPerOrder, remainingInTier);

    const newQty = Math.max(0, Math.min(maxAllowed, currentQty + delta));

    setQuantities((prev) => ({
      ...prev,
      [tier.id]: newQty,
    }));
  };

  const totalTicketsSelected = Object.values(quantities).reduce((acc, qty) => acc + qty, 0);

  const subtotal = event.ticketTiers.reduce((acc, tier) => {
    const qty = quantities[tier.id] || 0;
    return acc + qty * tier.price;
  }, 0);

  const isEventSoldOut = event.totalSold >= event.totalCapacity || event.status === "SOLD_OUT";

  const handleProceedToCheckout = () => {
    if (totalTicketsSelected === 0) return;

    // Encode selected items as query params for checkout
    const items = Object.entries(quantities)
      .filter(([, qty]) => qty > 0)
      .map(([tierId, qty]) => `${tierId}:${qty}`)
      .join(",");

    router.push(`/checkout?eventId=${event.id}&items=${encodeURIComponent(items)}`);
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-6 sticky top-20">
      <div>
        <h3 className="text-lg font-bold text-slate-900">Select Tickets</h3>
        <p className="text-xs text-slate-500 mt-1">
          Strict ticket caps enforced. Max limit per order applies.
        </p>
      </div>

      {isEventSoldOut ? (
        <div className="rounded-lg bg-rose-50 border border-rose-200 p-4 text-center space-y-1">
          <ShieldAlert className="h-6 w-6 text-rose-600 mx-auto" />
          <p className="text-sm font-bold text-rose-900">Event Completely Sold Out</p>
          <p className="text-xs text-rose-700">
            All allocated tickets for this venue capacity have been claimed.
          </p>
        </div>
      ) : (
        <div className="space-y-4 divide-y divide-slate-100">
          {event.ticketTiers.map((tier) => {
            const remaining = tier.capacity - tier.soldCount;
            const isTierSoldOut = remaining <= 0 || tier.status === "SOLD_OUT";
            const currentQty = quantities[tier.id] || 0;

            return (
              <div key={tier.id} className="pt-4 first:pt-0 flex items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">{tier.name}</span>
                    {isTierSoldOut && (
                      <span className="text-[10px] font-semibold text-rose-600 bg-rose-50 px-2 py-0.5 rounded">
                        Sold Out
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-emerald-600">
                    {formatCurrency(tier.price)}
                  </p>
                  {!isTierSoldOut && remaining <= 10 && (
                    <p className="text-[11px] text-amber-600 font-medium">
                      Only {remaining} left!
                    </p>
                  )}
                </div>

                {!isTierSoldOut && (
                  <div className="flex items-center gap-3 bg-slate-50 border border-slate-200 rounded-lg p-1">
                    <button
                      type="button"
                      onClick={() => handleQuantityChange(tier, -1)}
                      disabled={currentQty === 0}
                      className="p-1 rounded text-slate-600 hover:bg-white disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
                      aria-label={`Decrease ${tier.name} quantity`}
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="w-6 text-center text-sm font-bold text-slate-900">
                      {currentQty}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleQuantityChange(tier, 1)}
                      disabled={currentQty >= Math.min(tier.maxPerOrder, remaining)}
                      className="p-1 rounded text-slate-600 hover:bg-white disabled:opacity-30 disabled:hover:bg-transparent transition-colors"
                      aria-label={`Increase ${tier.name} quantity`}
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {!isEventSoldOut && (
        <div className="pt-4 border-t border-slate-200 space-y-4">
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-600">Total ({totalTicketsSelected} tickets)</span>
            <span className="text-lg font-extrabold text-slate-900">
              {formatCurrency(subtotal)}
            </span>
          </div>

          <button
            type="button"
            onClick={handleProceedToCheckout}
            disabled={totalTicketsSelected === 0}
            className="w-full flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3.5 px-4 rounded-xl shadow transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <ShoppingBag className="h-5 w-5" />
            <span>Proceed to Checkout</span>
          </button>
        </div>
      )}
    </div>
  );
}