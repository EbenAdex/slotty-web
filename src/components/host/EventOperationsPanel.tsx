"use client";

import { useState } from "react";
import { ArrowUpCircle, Mail, Download, Loader2, CheckCircle2 } from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api-client";
import { downloadProtectedFile } from "@/lib/download-file";

interface TierOption {
  id: string;
  name: string;
  capacity?: number;
}

interface EventOperationsPanelProps {
  eventId: string;
  eventTitle: string;
  tiers: TierOption[];
}

export function EventOperationsPanel({
  eventId,
  eventTitle,
  tiers,
}: EventOperationsPanelProps) {
  // Capacity Request
  const [selectedTierId, setSelectedTierId] = useState(tiers[0]?.id || "");
  const [requestedCapacity, setRequestedCapacity] = useState("");
  const [capReason, setCapReason] = useState("");
  const [sendingCap, setSendingCap] = useState(false);

  // Attendee Broadcast
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [sendingMsg, setSendingMsg] = useState(false);

  const [downloadingCsv, setDownloadingCsv] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleCapacityRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setErrorMsg(null);

    const tierId = selectedTierId || tiers[0]?.id;
    const cap = Number(requestedCapacity);
    if (!tierId || !Number.isInteger(cap) || cap <= 0) {
      setErrorMsg("Select a ticket tier and enter a valid target total capacity.");
      return;
    }

    setSendingCap(true);
    try {
      await apiRequest(
        `/api/v1/host/events/${encodeURIComponent(eventId)}/ticket-types/${encodeURIComponent(
          tierId
        )}/capacity-requests`,
        {
          method: "POST",
          body: {
            requestedCapacity: cap,
            reason: capReason.trim() || "Venue capacity expansion requested",
          },
        }
      );
      setRequestedCapacity("");
      setCapReason("");
      setFeedback("Capacity expansion request submitted for admin approval.");
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Capacity request failed.");
    } finally {
      setSendingCap(false);
    }
  };

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setErrorMsg(null);
    if (!subject.trim() || !body.trim()) return;

    setSendingMsg(true);
    try {
      await apiRequest(`/api/v1/host/events/${encodeURIComponent(eventId)}/messages`, {
        method: "POST",
        body: { subject: subject.trim(), body: body.trim() },
      });
      setSubject("");
      setBody("");
      setFeedback(`Announcement sent to confirmed attendees of ${eventTitle}.`);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Could not send announcement.");
    } finally {
      setSendingMsg(false);
    }
  };

  const handleExportCsv = async () => {
    setFeedback(null);
    setErrorMsg(null);
    setDownloadingCsv(true);
    try {
      await downloadProtectedFile(
        `/api/v1/host/events/${encodeURIComponent(eventId)}/attendees.csv`,
        `attendees-${eventId.slice(-6)}.csv`
      );
      setFeedback("Attendee CSV manifest downloaded.");
    } catch {
      setErrorMsg("Could not export attendee CSV right now.");
    } finally {
      setDownloadingCsv(false);
    }
  };

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-mono text-rose-300">
          {errorMsg}
        </div>
      )}
      {feedback && (
        <div className="rounded-xl border border-[#9ee04a]/40 bg-[#9ee04a]/10 p-3 text-xs font-mono text-[#9ee04a] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Capacity Expansion */}
        <form
          onSubmit={handleCapacityRequest}
          className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-6 space-y-4"
        >
          <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase text-[#9ee04a]">
            <ArrowUpCircle className="h-4 w-4" />
            <span>Request Tier Capacity Increase</span>
          </div>

          <select
            value={selectedTierId || tiers[0]?.id || ""}
            onChange={(e) => setSelectedTierId(e.target.value)}
            className="w-full rounded-xl border border-white/15 bg-[#161616] px-3.5 py-2.5 text-xs font-mono text-white"
          >
            {tiers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} {typeof t.capacity === "number" ? `(Current: ${t.capacity})` : ""}
              </option>
            ))}
          </select>

          <input
            type="number"
            min={1}
            required
            value={requestedCapacity}
            onChange={(e) => setRequestedCapacity(e.target.value)}
            placeholder="New total capacity (e.g. 250)"
            className="w-full rounded-xl border border-white/15 bg-[#161616] px-3.5 py-2.5 text-xs font-mono text-white"
          />

          <input
            type="text"
            required
            value={capReason}
            onChange={(e) => setCapReason(e.target.value)}
            placeholder="Reason (e.g. Moved to larger hall)"
            className="w-full rounded-xl border border-white/15 bg-[#161616] px-3.5 py-2.5 text-xs text-white"
          />

          <button
            type="submit"
            disabled={sendingCap || tiers.length === 0}
            className="inline-flex items-center gap-2 rounded-xl bg-white/10 hover:bg-[#9ee04a] hover:text-black disabled:opacity-50 px-4 py-2.5 text-xs font-mono font-extrabold uppercase text-white transition-colors"
          >
            {sendingCap && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>Submit Capacity Request</span>
          </button>
        </form>

        {/* Attendee Broadcast & CSV Export */}
        <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-xs font-mono font-bold uppercase text-[#9ee04a]">
              <Mail className="h-4 w-4" />
              <span>Message Ticket Holders</span>
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={downloadingCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 hover:border-[#9ee04a] px-3 py-1.5 text-[11px] font-mono font-bold uppercase text-white"
            >
              <Download className="h-3.5 w-3.5 text-[#9ee04a]" />
              <span>{downloadingCsv ? "Exporting..." : "Export CSV"}</span>
            </button>
          </div>

          <form onSubmit={handleBroadcast} className="space-y-3">
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Subject (e.g. Gates open at 5:00 PM)"
              className="w-full rounded-xl border border-white/15 bg-[#161616] px-3.5 py-2.5 text-xs text-white"
            />
            <textarea
              rows={3}
              required
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write your update for all confirmed attendees..."
              className="w-full rounded-xl border border-white/15 bg-[#161616] p-3 text-xs text-white"
            />
            <button
              type="submit"
              disabled={sendingMsg}
              className="inline-flex items-center gap-2 rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] disabled:opacity-50 px-4 py-2.5 text-xs font-mono font-extrabold uppercase text-black"
            >
              {sendingMsg && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Send Announcement</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}