"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ShieldAlert,
  Download,
  Check,
  X,
  Loader2,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { ApiError } from "@/lib/api-client";
import {
  getAdminDataRequests,
  handleAdminDataRequest,
  exportAdminUserData,
} from "@/lib/slotty-admin-api";

interface AdminDataRequestItem {
  id: string;
  userId?: string;
  userEmail?: string;
  type: string;
  status: string;
  details?: string;
  reason?: string;
  createdAt?: string;
}

function toRequestList(res: unknown): AdminDataRequestItem[] {
  if (Array.isArray(res)) return res as AdminDataRequestItem[];
  if (res && typeof res === "object") {
    const obj = res as Record<string, unknown>;
    if (Array.isArray(obj.items)) return obj.items as AdminDataRequestItem[];
    if (Array.isArray(obj.requests)) return obj.requests as AdminDataRequestItem[];
  }
  return [];
}

export default function AdminPrivacyRequestsPage() {
  const [requests, setRequests] = useState<AdminDataRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [bannerErr, setBannerErr] = useState<string | null>(null);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getAdminDataRequests();
      setRequests(toRequestList(res));
    } catch (err) {
      setBannerErr(
        err instanceof ApiError ? err.message : "Failed to load NDPR data requests."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const handleDecision = async (requestId: string, status: "COMPLETED" | "REJECTED") => {
    setBannerErr(null);
    setBusyKey(`req-${requestId}`);
    try {
      await handleAdminDataRequest(requestId, { status });
      setBannerMsg(`Data subject request marked ${status}.`);
      await loadRequests();
    } catch (err) {
      setBannerErr(err instanceof ApiError ? err.message : "Failed to update request.");
    } finally {
      setBusyKey(null);
    }
  };

  const handleExportUser = async (userId: string) => {
    setBannerErr(null);
    setBusyKey(`exp-${userId}`);
    try {
      await exportAdminUserData(userId);
      setBannerMsg("User personal data archive downloaded.");
    } catch (err) {
      setBannerErr(err instanceof Error ? err.message : "Export failed.");
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6 text-white">
      <div>
        <p className="text-xs font-mono uppercase tracking-wider text-[#9ee04a]">
          NDPR Compliance Queue
        </p>
        <h1 className="text-2xl font-black tracking-tight mt-0.5">
          Data Subject Requests
        </h1>
      </div>

      {bannerErr && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs font-mono text-rose-300 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{bannerErr}</span>
        </div>
      )}
      {bannerMsg && (
        <div className="rounded-xl border border-[#9ee04a]/40 bg-[#9ee04a]/10 p-3.5 text-xs font-mono text-[#9ee04a] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{bannerMsg}</span>
        </div>
      )}

      <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5">
        {loading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-xs font-mono text-white/60">
            <Loader2 className="h-5 w-5 animate-spin text-[#9ee04a]" />
            <span>Loading privacy requests...</span>
          </div>
        ) : requests.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <ShieldAlert className="h-7 w-7 text-[#9ee04a] mx-auto" />
            <p className="text-xs font-mono text-white/55">
              No pending NDPR access, correction, or erasure requests.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {requests.map((req) => {
              const st = (req.status || "PENDING").toUpperCase();
              return (
                <div
                  key={req.id}
                  className="rounded-xl border border-white/10 bg-[#161616] p-4 flex flex-wrap items-center justify-between gap-3 text-xs font-mono"
                >
                  <div className="space-y-1">
                    <p className="font-bold text-white">
                      {req.type} •{" "}
                      <span className="text-[#9ee04a]">
                        {req.userEmail || req.userId || req.id}
                      </span>
                    </p>
                    {(req.details || req.reason) && (
                      <p className="text-[11px] text-white/65">
                        {req.details || req.reason}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-white/5 px-2.5 py-1 text-[10px] font-bold uppercase text-[#9ee04a]">
                      {st}
                    </span>

                    {req.userId && (
                      <button
                        type="button"
                        disabled={busyKey === `exp-${req.userId}`}
                        onClick={() => handleExportUser(req.userId!)}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-bold uppercase text-white"
                      >
                        <Download className="h-3.5 w-3.5 text-[#9ee04a]" />
                        <span>Export Data</span>
                      </button>
                    )}

                    {st === "PENDING" && (
                      <>
                        <button
                          type="button"
                          disabled={busyKey === `req-${req.id}`}
                          onClick={() => handleDecision(req.id, "COMPLETED")}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#9ee04a] px-2.5 py-1.5 text-[11px] font-extrabold uppercase text-black"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Complete</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyKey === `req-${req.id}`}
                          onClick={() => handleDecision(req.id, "REJECTED")}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-bold uppercase text-rose-300"
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>Reject</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}