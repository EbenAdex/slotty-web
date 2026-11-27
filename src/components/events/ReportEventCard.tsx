"use client";

import { useState } from "react";
import { Flag, Loader2, CheckCircle2 } from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api-client";

interface ReportEventCardProps {
  eventId: string;
  userEmail?: string | null;
}

const REPORT_REASONS = [
  { value: "FRAUD", label: "Suspected Fraud / Fake Event" },
  { value: "MISLEADING", label: "Misleading Venue, Lineup, or Pricing" },
  { value: "INAPPROPRIATE", label: "Inappropriate or Unsafe Content" },
  { value: "DUPLICATE", label: "Duplicate Event Listing" },
  { value: "OTHER", label: "Other Policy Violation" },
] as const;

export function ReportEventCard({ eventId, userEmail }: ReportEventCardProps) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string>("FRAUD");
  const [details, setDetails] = useState("");
  const [reporterEmail, setReporterEmail] = useState(userEmail || "");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setSubmitting(true);
    try {
      await apiRequest(`/api/v1/events/${encodeURIComponent(eventId)}/reports`, {
        method: "POST",
        skipAuth: !userEmail,
        body: {
          reason,
          details: details.trim() || undefined,
          reporterEmail: reporterEmail.trim() || undefined,
        },
      });
      setDone(true);
      setOpen(false);
    } catch (error) {
      setErr(error instanceof ApiError ? error.message : "Could not submit report.");
    } finally {
      setSubmitting(false);
    }
  };

  if (done) {
    return (
      <div className="rounded-xl border border-[#9ee04a]/40 bg-[#9ee04a]/10 p-3.5 text-xs font-mono text-[#9ee04a] flex items-center gap-2">
        <CheckCircle2 className="h-4 w-4 shrink-0" />
        <span>Report logged. Slotty Trust &amp; Safety will review this listing.</span>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1.5 text-xs font-mono text-white/50 hover:text-rose-400 transition-colors"
        >
          <Flag className="h-3.5 w-3.5" />
          <span>Report this event</span>
        </button>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 space-y-3"
        >
          <p className="text-xs font-mono font-bold uppercase text-rose-400">
            Report Event to Trust &amp; Safety
          </p>

          {err && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs font-mono text-rose-300">
              {err}
            </div>
          )}

          <select
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full rounded-xl border border-white/15 bg-[#161616] px-3.5 py-2.5 text-xs font-mono text-white"
          >
            {REPORT_REASONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>

          {!userEmail && (
            <input
              type="email"
              required
              value={reporterEmail}
              onChange={(e) => setReporterEmail(e.target.value)}
              placeholder="Your contact email"
              className="w-full rounded-xl border border-white/15 bg-[#161616] px-3.5 py-2 text-xs text-white"
            />
          )}

          <textarea
            rows={2}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="Provide supporting details..."
            className="w-full rounded-xl border border-white/15 bg-[#161616] px-3.5 py-2 text-xs text-white"
          />

          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500 hover:bg-rose-400 px-4 py-2 text-xs font-mono font-extrabold uppercase text-black"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Submit Report</span>
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-xl border border-white/15 px-3.5 py-2 text-xs font-mono text-white/65"
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}