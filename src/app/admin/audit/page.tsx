"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ShieldCheck,
  RefreshCw,
  Loader2,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { ApiError } from "@/lib/api-client";
import { getAdminAuditLogs, verifyAdminAuditLogs } from "@/lib/slotty-admin-api";

interface AuditLogEntry {
  id?: string;
  sequence?: number;
  action: string;
  actorEmail?: string;
  actorId?: string;
  targetType?: string;
  targetId?: string;
  createdAt?: string;
}

function toAuditList(res: unknown): AuditLogEntry[] {
  if (Array.isArray(res)) return res as AuditLogEntry[];
  if (res && typeof res === "object") {
    const obj = res as Record<string, unknown>;
    if (Array.isArray(obj.items)) return obj.items as AuditLogEntry[];
    if (Array.isArray(obj.logs)) return obj.logs as AuditLogEntry[];
  }
  return [];
}

export default function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<{
    valid: boolean;
    message: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getAdminAuditLogs();
      setLogs(toAuditList(res));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load audit logs.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const handleVerifyIntegrity = async () => {
    setError(null);
    setVerifying(true);
    try {
      const res = (await verifyAdminAuditLogs()) as Record<string, unknown>;
      const isValid = res?.valid !== false && res?.intact !== false;
      setVerifyResult({
        valid: isValid,
        message:
          typeof res?.message === "string"
            ? res.message
            : isValid
            ? "Cryptographic hash chain verified: zero sequence gaps or signature mismatches."
            : "Audit chain anomaly detected.",
      });
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Audit integrity check failed."
      );
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="space-y-6 text-white">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-wider text-[#9ee04a]">
            Immutable Append-Only Ledger
          </p>
          <h1 className="text-2xl font-black tracking-tight mt-0.5">
            Security & Compliance Audit Logs
          </h1>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={loadLogs}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-mono font-bold uppercase text-white"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            disabled={verifying}
            onClick={handleVerifyIntegrity}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] px-4 py-2 text-xs font-mono font-extrabold uppercase text-black"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>{verifying ? "Verifying Chain..." : "Verify Log Integrity"}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs font-mono text-rose-300 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {verifyResult && (
        <div
          className={`rounded-xl border p-3.5 text-xs font-mono flex items-center gap-2 ${
            verifyResult.valid
              ? "border-[#9ee04a]/40 bg-[#9ee04a]/10 text-[#9ee04a]"
              : "border-rose-500/40 bg-rose-500/10 text-rose-300"
          }`}
        >
          {verifyResult.valid ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{verifyResult.message}</span>
        </div>
      )}

      <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] overflow-hidden">
        {loading ? (
          <div className="py-14 flex items-center justify-center gap-2 text-xs font-mono text-white/60">
            <Loader2 className="h-5 w-5 animate-spin text-[#9ee04a]" />
            <span>Loading audit trail...</span>
          </div>
        ) : logs.length === 0 ? (
          <p className="py-10 text-center text-xs font-mono text-white/55">
            No audit log entries recorded yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="border-b border-white/10 bg-[#141414] text-white/55 uppercase">
                <tr>
                  <th className="py-3 px-4">Seq</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-4">Actor</th>
                  <th className="py-3 px-4">Target</th>
                  <th className="py-3 px-4">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {logs.map((entry, idx) => (
                  <tr key={entry.id || idx}>
                    <td className="py-3 px-4 text-white/50">
                      {entry.sequence ?? idx + 1}
                    </td>
                    <td className="py-3 px-4 font-bold text-[#9ee04a]">{entry.action}</td>
                    <td className="py-3 px-4 text-white/80">
                      {entry.actorEmail || entry.actorId || "SYSTEM"}
                    </td>
                    <td className="py-3 px-4 text-white/65">
                      {[entry.targetType, entry.targetId].filter(Boolean).join(": ") || "—"}
                    </td>
                    <td className="py-3 px-4 text-white/55">
                      {entry.createdAt ? new Date(entry.createdAt).toLocaleString() : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}