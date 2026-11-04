import { Info, Ticket } from "lucide-react";
import { CartItem } from "@/hooks/useCart";
import { formatCurrency } from "@/lib/utils";

interface PriceSummaryProps {
  items: CartItem[];
  subtotal: number;
  serviceFee: number;
  totalAmount: number;
}

export function PriceSummary({ items, subtotal, serviceFee, totalAmount }: PriceSummaryProps) {
  if (items.length === 0) {
    return null;
  }

  const isFreeOrder = subtotal === 0;

  return (
    <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-4">
      <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
        <Ticket className="h-4 w-4 text-emerald-600" />
        <h4 className="text-sm font-bold text-slate-900">Order Summary</h4>
      </div>

      {/* Itemized list */}
      <div className="space-y-2 text-xs">
        {items.map(({ tier, quantity }) => (
          <div key={tier.id} className="flex justify-between items-center text-slate-700">
            <span>
              {quantity}x {tier.name}
            </span>
            <span className="font-semibold">{formatCurrency(tier.price * quantity)}</span>
          </div>
        ))}
      </div>

      {/* Breakdown */}
      <div className="space-y-1.5 pt-3 border-t border-slate-200 text-xs">
        <div className="flex justify-between text-slate-600">
          <span>Subtotal</span>
          <span>{formatCurrency(subtotal)}</span>
        </div>

        <div className="flex justify-between items-center text-slate-600">
          <span className="flex items-center gap-1">
            Service Fee
            <span
              className="text-[10px] text-slate-400 hover:text-slate-600 cursor-help"
              title="Covers secure card processing and instant QR ticketing."
            >
              <Info className="h-3 w-3 inline" />
            </span>
          </span>
          <span>{isFreeOrder ? "Free" : formatCurrency(serviceFee)}</span>
        </div>

        <div className="flex justify-between items-center pt-2 border-t border-slate-200 text-sm font-extrabold text-slate-900">
          <span>Total Amount</span>
          <span className="text-emerald-600">
            {isFreeOrder ? "Free" : formatCurrency(totalAmount)}
          </span>
        </div>
      </div>
    </div>
  );
}