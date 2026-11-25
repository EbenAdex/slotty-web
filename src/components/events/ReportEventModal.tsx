"use client";

import { useState } from "react";
import { Flag, X, Loader2, CheckCircle2 } from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api-client";

interface ReportEventModalProps {
  eventId: string;
  eventTitle?: string;
}

const REPORT_REASONS = [
  "Suspected fraudulent or fake event",
  "Misleading pricing or venue details",
  "Unauthorized ticket resale / impersonation",
  "Prohibited or unsafe content",
  "Other policy violation",
];

export function ReportEventModal({ eventId, eventTitle }: ReportEventModalProps) {
  const [open, setOpen] = useState(false);
  const [selectedReason, setSelectedReason] = useState(REPORT_REASONS[0]);
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const handleReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      await apiRequest(`/api/v1/events/${encodeURIComponent(eventId)}/report`, {
        method: "POST",
        body: {
          reason: selectedReason,
          ...(details.trim() ? { details: details.trim() } : {}),
        },
      });
      setSubmitted(true);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not submit report. Please try again."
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
          setSubmitted(false);
          setError(null);
          setOpen(true);
        }}
        className="inline-flex items-center gap-1.5 text-xs font-mono text-white/50 hover:text-rose-400 transition-colors"
      >
        <Flag className="h-3.5 w-3.5" />
        <span>Report Event</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#0f0f0f] p-6 text-white space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="text-sm font-mono font-extrabold uppercase tracking-wider text-rose-400">
                Report Event
              </h3>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-white/60 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {submitted ? (
              <div className="py-4 text-center space-y-3">
                <CheckCircle2 className="h-10 w-10 text-[#9ee04a] mx-auto" />
                <p className="text-sm font-bold">Report Received</p>
                <p className="text-xs text-white/65">
                  Thank you. Our Trust &amp; Safety team will review{" "}
                  <span className="text-white font-semibold">{eventTitle || "this listing"}</span>.
                </p>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="mt-2 w-full rounded-xl bg-[#9ee04a] py-2.5 text-xs font-mono font-extrabold uppercase text-black"
                >
                  Close
                </button>
              </div>
            ) : (
              <form onSubmit={handleReport} className="space-y-4">
                {error && (
                  <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-mono text-rose-300">
                    {error}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-mono font-bold mb-1.5">Reason *</label>
                  <select
                    value={selectedReason}
                    onChange={(e) => setSelectedReason(e.target.value)}
                    className="w-full rounded-xl border border-white/15 bg-[#161616] px-3.5 py-2.5 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                  >
                    {REPORT_REASONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-mono font-bold mb-1.5">
                    Additional Context (Optional)
                  </label>
                  <textarea
                    rows={3}
                    value={details}
                    onChange={(e) => setDetails(e.target.value)}
                    placeholder="Include any links or evidence to help our team investigate..."
                    className="w-full rounded-xl border border-white/15 bg-[#161616] px-3.5 py-2.5 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-xl bg-rose-500 hover:bg-rose-400 disabled:opacity-60 py-3 text-xs font-mono font-extrabold uppercase tracking-wider text-white flex items-center justify-center gap-2"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <span>Submit Report</span>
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