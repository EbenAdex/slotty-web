"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  ScanLine,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Loader2,
  Users,
} from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api-client";
import { useAuth } from "@/components/shared/AuthProvider";
import { CheckInStatsDto, GateAssignmentDto, ScanResultDto } from "@/types/api";

function getOrCreateDeviceId(): string {
  if (typeof window === "undefined") return "slotty-web-gate";
  const key = "slotty_gate_device_id_v1";
  let existing = window.localStorage.getItem(key);
  if (!existing) {
    existing = `web-gate-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(key, existing);
  }
  return existing;
}

export default function GateScannerPage() {
  const { user, isLoading: authLoading } = useAuth();
  const [assignments, setAssignments] = useState<GateAssignmentDto[]>([]);
  const [selectedEventId, setSelectedEventId] = useState("");
  const [stats, setStats] = useState<CheckInStatsDto | null>(null);

  const [qrInput, setQrInput] = useState("");
  const [scanning, setScanning] = useState(false);
  const [lastScan, setLastScan] = useState<ScanResultDto | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading || !user) return;
    apiRequest<GateAssignmentDto[]>("/api/v1/gate/assignments")
      .then((list) => {
        const safe = Array.isArray(list) ? list : [];
        setAssignments(safe);
        if (safe.length > 0 && !selectedEventId) {
          setSelectedEventId(safe[0].eventId);
        }
      })
      .catch(() => setAssignments([]));
  }, [user, authLoading, selectedEventId]);

  const loadStats = useCallback(async (eventId: string) => {
    if (!eventId) return;
    try {
      const s = await apiRequest<CheckInStatsDto>(
        `/api/v1/check-in/events/${encodeURIComponent(eventId)}/stats`
      );
      setStats(s);
    } catch {
      setStats(null);
    }
  }, []);

  useEffect(() => {
    if (selectedEventId) {
      loadStats(selectedEventId);
    }
  }, [selectedEventId, loadStats]);

  const handleScanSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEventId || !qrInput.trim()) return;

    setScanning(true);
    setScanError(null);

    try {
      const result = await apiRequest<ScanResultDto>(
        `/api/v1/check-in/events/${encodeURIComponent(selectedEventId)}/scan`,
        {
          method: "POST",
          headers: {
            "X-Device-Id": getOrCreateDeviceId(),
          },
          body: {
            qrPayload: qrInput.trim(),
          },
        }
      );
      setLastScan(result);
      setStats(result.stats);
      setQrInput("");
    } catch (err) {
      setScanError(err instanceof ApiError ? err.message : "Scan validation failed.");
    } finally {
      setScanning(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#070707] text-white py-10 px-4">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="border-b border-white/10 pb-5">
          <p className="text-xs font-mono uppercase tracking-widest text-[#9ee04a]">
            Anti-Passback Gate Terminal
          </p>
          <h1 className="text-3xl font-black tracking-tight mt-1">Gate Scanner</h1>
        </div>

        {!user && !authLoading ? (
          <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-8 text-center space-y-4">
            <p className="text-sm text-white/80">
              Sign in as a Host or assigned Gate Staff member to validate tickets.
            </p>
            <Link
              href="/login"
              className="inline-flex px-5 py-2.5 rounded-xl bg-[#9ee04a] text-black text-xs font-mono font-extrabold uppercase"
            >
              Sign In
            </Link>
          </div>
        ) : (
          <>
            {/* Event Selector & Live Stats */}
            <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-5 space-y-4">
              <div>
                <label className="block text-xs font-mono uppercase text-white/60 mb-1.5">
                  Active Gate Event
                </label>
                <select
                  value={selectedEventId}
                  onChange={(e) => {
                    setSelectedEventId(e.target.value);
                    setLastScan(null);
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white focus:outline-none focus:border-[#9ee04a]"
                >
                  {assignments.length === 0 && (
                    <option value="">No assigned gate events found</option>
                  )}
                  {assignments.map((a) => (
                    <option key={a.eventId} value={a.eventId}>
                      {a.title} ({a.access})
                    </option>
                  ))}
                </select>
              </div>

              {stats && (
                <div className="flex items-center justify-between p-3.5 rounded-xl bg-black/50 border border-white/10">
                  <div className="flex items-center gap-2 text-xs font-mono text-white/70">
                    <Users className="h-4 w-4 text-[#9ee04a]" />
                    <span>Checked-In Attendance</span>
                  </div>
                  <span className="font-mono text-sm font-black text-[#9ee04a]">
                    {stats.checkedIn} / {stats.total}
                  </span>
                </div>
              )}
            </div>

            {/* QR Payload Input */}
            <form
              onSubmit={handleScanSubmit}
              className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-5 space-y-4"
            >
              <div>
                <label className="block text-xs font-mono font-bold text-white mb-1.5">
                  Scan or Paste Signed QR Payload (SLT1...)
                </label>
                <input
                  type="text"
                  required
                  disabled={!selectedEventId}
                  value={qrInput}
                  onChange={(e) => setQrInput(e.target.value)}
                  placeholder="SLT1.TKT-XXXX.signature..."
                  className="w-full px-4 py-3 rounded-xl border border-white/15 bg-[#161616] text-sm font-mono text-white placeholder:text-white/35 focus:outline-none focus:border-[#9ee04a]"
                />
              </div>

              <button
                type="submit"
                disabled={scanning || !selectedEventId}
                className="w-full py-3.5 rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] disabled:opacity-50 text-black text-xs font-mono font-extrabold uppercase tracking-wider flex items-center justify-center gap-2"
              >
                {scanning ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Verifying Cryptographic Signature...</span>
                  </>
                ) : (
                  <>
                    <ScanLine className="h-4 w-4" />
                    <span>Validate &amp; Admit Ticket</span>
                  </>
                )}
              </button>
            </form>

            {scanError && (
              <div className="p-4 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-300 text-xs font-mono">
                {scanError}
              </div>
            )}

            {/* Admission Result Card */}
            {lastScan && (
              <div
                className={`rounded-2xl border p-6 space-y-3 ${
                  lastScan.result === "VALID"
                    ? "border-[#9ee04a] bg-[#9ee04a]/15"
                    : lastScan.result === "ALREADY_USED"
                    ? "border-amber-400 bg-amber-500/15"
                    : "border-rose-500 bg-rose-500/15"
                }`}
              >
                <div className="flex items-center gap-3">
                  {lastScan.result === "VALID" ? (
                    <CheckCircle2 className="h-8 w-8 text-[#9ee04a] shrink-0" />
                  ) : lastScan.result === "ALREADY_USED" ? (
                    <AlertTriangle className="h-8 w-8 text-amber-400 shrink-0" />
                  ) : (
                    <XCircle className="h-8 w-8 text-rose-400 shrink-0" />
                  )}
                  <div>
                    <p className="text-xs font-mono font-extrabold uppercase tracking-wider">
                      {lastScan.result.replace("_", " ")}
                    </p>
                    <p className="text-lg font-black text-white">{lastScan.message}</p>
                  </div>
                </div>

                {lastScan.ticket && (
                  <div className="pt-2 border-t border-white/15 text-xs font-mono space-y-1 text-white/85">
                    <p>Holder: {lastScan.ticket.holderName}</p>
                    <p>Pass: {lastScan.ticket.ticketTypeName}</p>
                    <p>Ticket ID: {lastScan.ticket.id}</p>
                  </div>
                )}

                {lastScan.usedAt && (
                  <p className="text-xs font-mono text-amber-300">
                    Previously scanned at: {new Date(lastScan.usedAt).toLocaleString("en-NG")}
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}