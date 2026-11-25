"use client";

import { useState } from "react";
import { RotateCcw, X, Loader2, CheckCircle2 } from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api-client";

interface RefundRequestModalProps {
  defaultReference?: string;
}

export function RefundRequestModal({ defaultReference = "" }: RefundRequestModalProps) {
  const [open, setOpen] = useState(false);
  const [reference, setReference] = useState(defaultReference);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanRef = reference.trim();
    if (!cleanRef) {
      setError("Please enter your order reference.");
      return;
    }
    if (reason.trim().length < 10) {
      setError("Please provide a brief explanation (at least 10 characters).");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await apiRequest(`/api/v1/orders/${encodeURIComponent(cleanRef)}/refund-requests`, {
        method: "POST",
        body: { reason: reason.trim() },
      });
      setSuccess(true);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to submit refund request. Please check your order reference."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setSuccess(false);
          setError(null);
          if (defaultReference) setReference(defaultReference);
          setOpen(true);
        }}
        className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 hover:border-[#9ee04a] px-4 py-2.5 text-xs font-mono font-bold uppercase tracking-wider text-white transition-colors"
      >
        <RotateCcw className="h-3.5 w-3.5 text-[#9ee04a]" />
        <span>Request Order Refund</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#0f0f0f] p-6 text-white space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="text-sm font-mono font-extrabold uppercase tracking-wider text-[#9ee04a]">
                Submit Refund Request
              </h3>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-white/60 hover:text-white"
                aria-label="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {success ? (
              <div className="py-4 text-center space-y-3">
                <CheckCircle2 className="h-10 w-10 text-[#9ee04a] mx-auto" />
                <p className="text-sm font-bold">Refund Request Submitted</p>
                <p className="text-xs text-white/65">
                  Your request for order <span className="font-mono text-white">{reference}</span>{" "}
                  has been logged for Event Organiser review in line with our Refund Policy.
                </p>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="mt-2 w-full rounded-xl bg-[#9ee04a] py-2.5 text-xs font-mono font-extrabold uppercase text-black"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                {error && (
                  <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-mono text-rose-300">
                    {error}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-mono font-bold mb-1.5">
                    Order Reference *
                  </label>
                  <input
                    type="text"
                    required
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder="e.g. SLT-ORD-982341"
                    className="w-full rounded-xl border border-white/15 bg-[#161616] px-3.5 py-2.5 text-sm font-mono text-white focus:border-[#9ee04a] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-mono font-bold mb-1.5">
                    Reason for Refund *
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Describe why you are requesting a refund (e.g. event cancelled or rescheduled)..."
                    className="w-full rounded-xl border border-white/15 bg-[#161616] px-3.5 py-2.5 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                  />
                </div>

                <p className="text-[11px] text-white/50">
                  Note: Per Slotty&apos;s Refund Policy, the one-time Slotty processing fee is
                  non-refundable.
                </p>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] disabled:opacity-60 py-3 text-xs font-mono font-extrabold uppercase tracking-wider text-black flex items-center justify-center gap-2"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <span>Submit Request</span>
                  )}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}