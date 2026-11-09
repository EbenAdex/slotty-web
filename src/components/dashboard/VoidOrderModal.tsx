"use client";

import { useState } from "react";
import { AlertTriangle, ShieldCheck, Loader2 } from "lucide-react";
import { voidHostOrderApi } from "@/services/refunds";
import { formatCurrency } from "@/lib/utils";

interface VoidOrderModalProps {
  orderReference: string;
  attendeeName: string;
  amountPaid: number;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function VoidOrderModal({
  orderReference,
  attendeeName,
  amountPaid,
  isOpen,
  onClose,
  onSuccess,
}: VoidOrderModalProps) {
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleVoid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim() || isSubmitting) return;

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await voidHostOrderApi({ orderReference, reason: reason.trim() });
      if (res.success) {
        onSuccess();
        onClose();
      } else {
        setErrorMsg(res.message);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl p-6 space-y-5 border border-slate-100">
        <div className="flex items-center gap-3 text-amber-600 border-b border-slate-100 pb-3">
          <AlertTriangle className="h-6 w-6 flex-shrink-0" />
          <h3 className="font-extrabold text-slate-900 text-base">Void Order & Reverse Payment</h3>
        </div>

        <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-xs space-y-1">
          <p className="font-bold text-slate-900">{attendeeName} ({orderReference})</p>
          <p className="text-slate-600">Reversal Amount: <strong className="text-emerald-700">{formatCurrency(amountPaid)}</strong></p>
          <p className="text-[11px] text-slate-400">This will invalidate the ticket QR code and release 1 slot back to venue capacity.</p>
        </div>

        {errorMsg && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleVoid} className="space-y-4 text-xs">
          <div className="space-y-1.5">
            <label className="font-semibold text-slate-700">Reason for Voiding Order</label>
            <textarea
              rows={2}
              placeholder="e.g. Duplicate buyer error prior to event..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full p-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
              required
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-200 font-bold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={isSubmitting || !reason.trim()}
              className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold transition-colors disabled:opacity-50"
            >
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Confirm Void & Reversal"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}