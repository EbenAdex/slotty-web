"use client";

import { useEffect, useState } from "react";
import {
  MonitorSmartphone,
  LogOut,
  RefreshCw,
  Loader2,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import {
  getActiveSessions,
  revokeSessionById,
  ActiveSessionDto,
} from "@/lib/slotty-auth-security";
import { ApiError } from "@/lib/api-client";

export function ActiveSessionsPanel() {
  const [sessions, setSessions] = useState<ActiveSessionDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getActiveSessions()
      .then((list) => {
        if (active) setSessions(list);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof ApiError ? err.message : "Could not load active sessions."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleRefresh = () => {
    setLoading(true);
    setError(null);
    getActiveSessions()
      .then(setSessions)
      .catch((err) => {
        setError(
          err instanceof ApiError ? err.message : "Could not load active sessions."
        );
      })
      .finally(() => setLoading(false));
  };

  const handleRevoke = async (sessionId: string) => {
    setError(null);
    setMessage(null);
    setRevokingId(sessionId);
    try {
      await revokeSessionById(sessionId);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      setMessage("Session terminated.");
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not terminate session."
      );
    } finally {
      setRevokingId(null);
    }
  };

  return (
    <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-6 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MonitorSmartphone className="h-5 w-5 text-[#9ee04a]" />
          <div>
            <h2 className="text-base font-extrabold">Active Device Sessions</h2>
            <p className="text-xs text-white/60">
              Review devices signed into your Slotty account and revoke unfamiliar
              sessions.
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={handleRefresh}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 hover:border-[#9ee04a] px-3 py-1.5 text-xs font-mono font-bold uppercase text-white"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-mono text-rose-300 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {message && (
        <div className="rounded-xl border border-[#9ee04a]/40 bg-[#9ee04a]/10 p-3 text-xs font-mono text-[#9ee04a] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {loading ? (
        <div className="py-6 flex items-center justify-center gap-2 text-xs font-mono text-white/60">
          <Loader2 className="h-4 w-4 animate-spin text-[#9ee04a]" />
          <span>Checking active sessions...</span>
        </div>
      ) : sessions.length === 0 ? (
        <p className="text-xs font-mono text-white/55">No active sessions returned.</p>
      ) : (
        <div className="space-y-2.5">
          {sessions.map((session) => {
            const isCurrent = Boolean(session.isCurrent || session.current);
            const deviceLabel =
              session.device ||
              [session.browser, session.os].filter(Boolean).join(" on ") ||
              session.userAgent ||
              `Session ${session.id.slice(-8)}`;
            const ipLabel = session.ipAddress || session.ip;
            const lastSeen = session.lastActiveAt || session.updatedAt || session.createdAt;

            return (
              <div
                key={session.id}
                className="rounded-xl border border-white/10 bg-[#161616] px-4 py-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs font-mono font-bold text-white truncate max-w-md">
                      {deviceLabel}
                    </p>
                    {isCurrent && (
                      <span className="rounded-full border border-[#9ee04a]/40 bg-[#9ee04a]/15 px-2 py-0.5 text-[10px] font-mono font-bold uppercase text-[#9ee04a]">
                        This Device
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] font-mono text-white/55">
                    {ipLabel ? `IP: ${ipLabel}` : "IP hidden"}
                    {session.location ? ` • ${session.location}` : ""}
                    {lastSeen ? ` • Last active ${new Date(lastSeen).toLocaleString()}` : ""}
                  </p>
                </div>

                {!isCurrent && (
                  <button
                    type="button"
                    disabled={revokingId === session.id}
                    onClick={() => handleRevoke(session.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 px-3 py-1.5 text-xs font-mono font-bold uppercase text-rose-300"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>
                      {revokingId === session.id ? "Ending..." : "End Session"}
                    </span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}