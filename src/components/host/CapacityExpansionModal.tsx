"use client";

import { useState } from "react";
import { X, ShieldAlert, CheckCircle2, Loader2, ArrowUpRight } from "lucide-react";
import { Event } from "@/types";

interface CapacityExpansionModalProps {
  event: Event | null;
  onClose: () => void;
}

export function CapacityExpansionModal({ event, onClose }: CapacityExpansionModalProps) {
  const [requestedIncrease, setRequestedIncrease] = useState<number>(100);
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);

  if (!event) return null;

  const currentCapacity = event.totalCapacity;
  const newProposedCapacity = currentCapacity + Number(requestedIncrease || 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    // Simulate API request to platform admin compliance queue
    await new Promise((resolve) => setTimeout(resolve, 1200));

    setIsSubmitting(false);
    setIsSubmitted(true);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
      <div className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-100 p-6 space-y-6">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-amber-600" />
            <h3 className="font-bold text-slate-900 text-base">Request Capacity Expansion</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-full text-slate-400 hover:text-slate-600 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {isSubmitted ? (
          <div className="py-6 text-center space-y-4">
            <CheckCircle2 className="h-12 w-12 text-emerald-600 mx-auto" />
            <div className="space-y-1">
              <h4 className="font-bold text-slate-900 text-base">Expansion Request Submitted</h4>
              <p className="text-xs text-slate-600 max-w-xs mx-auto">
                Your request to expand capacity from <strong className="text-slate-800">{currentCapacity}</strong> to <strong className="text-emerald-600">{newProposedCapacity}</strong> has been routed to Slotty Compliance. Approval typically takes under 2 hours.
              </p>
            </div>
            <button
              onClick={onClose}
              className="bg-slate-900 text-white font-bold py-2.5 px-6 rounded-xl text-xs hover:bg-slate-800 transition-colors"
            >
              Close
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs space-y-2">
              <div className="flex justify-between text-slate-600">
                <span>Event Name:</span>
                <strong className="text-slate-900 truncate max-w-[200px]">{event.title}</strong>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Current Hard Cap:</span>
                <strong className="text-slate-900">{currentCapacity} tickets</strong>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Tickets Sold:</span>
                <strong className="text-emerald-600">{event.totalSold} sold</strong>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Additional Ticket Spots Requested</label>
              <input
                type="number"
                min={10}
                step={10}
                value={requestedIncrease}
                onChange={(e) => setRequestedIncrease(Number(e.target.value))}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                required
              />
              <p className="text-[11px] text-slate-500">
                New proposed total capacity: <strong className="text-emerald-700">{newProposedCapacity} tickets</strong>
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Reason / Venue Safety Clearance</label>
              <textarea
                rows={3}
                placeholder="Describe safety/venue approval for additional headcount..."
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
                required
              />
            </div>

            <div className="bg-amber-50 p-3 rounded-xl border border-amber-200 text-[11px] text-amber-800 flex items-start gap-2">
              <ArrowUpRight className="h-4 w-4 text-amber-600 flex-shrink-0 mt-0.5" />
              <span>
                Capacity locks prevent overselling. Slotty compliance will verify venue limits before approving expansions.
              </span>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3.5 px-4 rounded-xl text-sm transition-colors disabled:opacity-50"
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <span>Submit to Admin for Approval</span>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}