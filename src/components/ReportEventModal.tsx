"use client";

import { useState } from "react";
import { Flag, CheckCircle2, AlertCircle } from "lucide-react";
import { submitEventReport } from "@/lib/slotty-discovery";
import { ApiError } from "@/lib/api-client";

const REPORT_REASONS = [
  "Fraudulent or counterfeit event",
  "Misleading ticket pricing or venue details",
  "Duplicate or unauthorized listing",
  "Prohibited or unsafe content",
  "Other",
];

export function ReportEventButton({
  eventId,
  eventTitle,
}: {
  eventId: string;
  eventTitle: string;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await submitEventReport(eventId, {
        reason,
        details: details.trim() || undefined,
      });
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not submit report.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          setDone(false);
          setError(null);
        }}
        className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 hover:border-rose-400 px-3 py-1.5 text-xs font-mono font-bold uppercase text-white/70 hover:text-rose-300"
      >
        <Flag className="h-3.5 w-3.5" />
        <span>Report Event</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-white/20 bg-[#111111] p-6 space-y-4">
            <h3 className="text-lg font-extrabold">Report Event</h3>
            <p className="text-xs font-mono text-white/60">{eventTitle}</p>

            {done ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-[#9ee04a]/40 bg-[#9ee04a]/10 p-3.5 text-xs font-mono text-[#9ee04a] flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>Report logged. Our Trust & Safety team will review this listing.</span>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="w-full rounded-xl bg-[#9ee04a] py-2 text-xs font-mono font-extrabold uppercase text-black"
                >
                  Close
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                {error && (
                  <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-mono text-rose-300 flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-mono text-white/75 mb-1">
                    Reason *
                  </label>
                  <select
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="w-full rounded-xl border border-white/15 bg-[#181818] p-2.5 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                  >
                    {REPORT_REASONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-mono text-white/75 mb-1">
                    Additional Details
                  </label>
                  <textarea
                    rows={3}
                    value={details}
                    onChange={(e) => setDetails(e.target.value)}
                    placeholder="Provide links or details to help our team investigate..."
                    className="w-full rounded-xl border border-white/15 bg-[#181818] p-3 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                  />
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="rounded-xl border border-white/15 px-4 py-2 text-xs font-mono uppercase text-white/70"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-xl bg-rose-500 hover:bg-rose-400 px-4 py-2 text-xs font-mono font-extrabold uppercase text-white"
                  >
                    {submitting ? "Submitting..." : "Submit Report"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}