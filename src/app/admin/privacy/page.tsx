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
  Search,
  RefreshCw,
} from "lucide-react";
import { ApiError } from "@/lib/api-client";
import {
  getAdminDataRequests,
  handleAdminDataRequest,
  exportAdminUserData,
  getAdminPrivacyConsents,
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

interface AdminConsentItem {
  id: string;
  userId?: string;
  userEmail?: string;
  email?: string;
  user?: { id?: string; email?: string; fullName?: string };
  type: string;
  granted: boolean;
  version?: string;
  source?: string;
  createdAt?: string;
  updatedAt?: string;
}

function toRequestList(res: unknown): AdminDataRequestItem[] {
  if (Array.isArray(res)) return res as AdminDataRequestItem[];
  if (res && typeof res === "object") {
    const obj = res as Record<string, unknown>;
    if (Array.isArray(obj.data)) return obj.data as AdminDataRequestItem[];
    if (Array.isArray(obj.items)) return obj.items as AdminDataRequestItem[];
    if (Array.isArray(obj.requests)) return obj.requests as AdminDataRequestItem[];
  }
  return [];
}

function toConsentList(res: unknown): AdminConsentItem[] {
  if (Array.isArray(res)) return res as AdminConsentItem[];
  if (res && typeof res === "object") {
    const obj = res as Record<string, unknown>;
    if (Array.isArray(obj.data)) return obj.data as AdminConsentItem[];
    if (Array.isArray(obj.items)) return obj.items as AdminConsentItem[];
    if (Array.isArray(obj.consents)) return obj.consents as AdminConsentItem[];
  }
  return [];
}

export default function AdminPrivacyRequestsPage() {
  const [requests, setRequests] = useState<AdminDataRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [bannerErr, setBannerErr] = useState<string | null>(null);

  // NDPA Consent logs state
  const [consents, setConsents] = useState<AdminConsentItem[]>([]);
  const [consentsLoading, setConsentsLoading] = useState(true);
  const [consentEmail, setConsentEmail] = useState("");
  const [consentType, setConsentType] = useState<
    "" | "ANALYTICS" | "MARKETING" | "TERMS_OF_SERVICE" | "PRIVACY_POLICY"
  >("");
  const [consentGranted, setConsentGranted] = useState<"" | "true" | "false">("");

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

  const loadConsents = useCallback(async () => {
    setConsentsLoading(true);
    try {
      const res = await getAdminPrivacyConsents({
        limit: 50,
        order: "desc",
        email: consentEmail.trim() || undefined,
        type: consentType || undefined,
        granted: consentGranted || undefined,
      });
      setConsents(toConsentList(res));
    } catch (err) {
      setBannerErr(
        err instanceof ApiError ? err.message : "Failed to load consent records."
      );
    } finally {
      setConsentsLoading(false);
    }
  }, [consentEmail, consentType, consentGranted]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  useEffect(() => {
    loadConsents();
  }, [loadConsents]);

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
    <div className="space-y-8 text-white">
      <div>
        <p className="text-xs font-mono uppercase tracking-wider text-[#9ee04a]">
          NDPR / NDPA Compliance Queue
        </p>
        <h1 className="text-2xl font-black tracking-tight mt-0.5">
          Data Subject Requests &amp; Consent Audit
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

      {/* Data Subject Requests */}
      <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 space-y-4">
        <h2 className="text-sm font-mono font-extrabold uppercase tracking-wider text-white/85">
          Data Subject Requests
        </h2>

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

      {/* NDPA Consent Audit Trail */}
      <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-mono font-extrabold uppercase tracking-wider text-white/85">
              NDPA Consent Records
            </h2>
            <p className="text-[11px] font-mono text-white/55 mt-0.5">
              Audit log of user analytics, marketing, terms, and privacy policy consents.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                value={consentEmail}
                onChange={(e) => setConsentEmail(e.target.value)}
                placeholder="Exact user email..."
                className="rounded-xl border border-white/15 bg-[#161616] pl-8 pr-3 py-1.5 text-xs font-mono text-white focus:border-[#9ee04a] focus:outline-none"
              />
            </div>

            <select
              value={consentType}
              onChange={(e) =>
                setConsentType(
                  e.target.value as
                    | ""
                    | "ANALYTICS"
                    | "MARKETING"
                    | "TERMS_OF_SERVICE"
                    | "PRIVACY_POLICY"
                )
              }
              className="rounded-xl border border-white/15 bg-[#161616] px-3 py-1.5 text-xs font-mono text-white focus:border-[#9ee04a] focus:outline-none"
            >
              <option value="">All Types</option>
              <option value="TERMS_OF_SERVICE">Terms of Service</option>
              <option value="PRIVACY_POLICY">Privacy Policy</option>
              <option value="MARKETING">Marketing</option>
              <option value="ANALYTICS">Analytics</option>
            </select>

            <select
              value={consentGranted}
              onChange={(e) =>
                setConsentGranted(e.target.value as "" | "true" | "false")
              }
              className="rounded-xl border border-white/15 bg-[#161616] px-3 py-1.5 text-xs font-mono text-white focus:border-[#9ee04a] focus:outline-none"
            >
              <option value="">All States</option>
              <option value="true">Granted</option>
              <option value="false">Withdrawn</option>
            </select>

            <button
              type="button"
              onClick={loadConsents}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 hover:border-[#9ee04a] px-3 py-1.5 text-xs font-mono font-bold uppercase text-white"
            >
              <RefreshCw className="h-3.5 w-3.5 text-[#9ee04a]" />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {consentsLoading ? (
          <div className="py-10 flex items-center justify-center gap-2 text-xs font-mono text-white/60">
            <Loader2 className="h-5 w-5 animate-spin text-[#9ee04a]" />
            <span>Loading consent logs...</span>
          </div>
        ) : consents.length === 0 ? (
          <p className="py-8 text-center text-xs font-mono text-white/55">
            No consent records matched your filter.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono border-collapse">
              <thead>
                <tr className="border-b border-white/10 text-[10px] uppercase text-white/50">
                  <th className="py-2.5 px-3">User</th>
                  <th className="py-2.5 px-3">Consent Type</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Version / Source</th>
                  <th className="py-2.5 px-3 text-right">Recorded</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {consents.map((item) => {
                  const accountEmail =
                    item.userEmail || item.email || item.user?.email || item.userId || "—";
                  const timestamp = item.updatedAt || item.createdAt;
                  return (
                    <tr key={item.id} className="hover:bg-white/[0.02]">
                      <td className="py-3 px-3 text-white">{accountEmail}</td>
                      <td className="py-3 px-3 font-bold text-white/85">{item.type}</td>
                      <td className="py-3 px-3">
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                            item.granted
                              ? "bg-emerald-500/15 text-emerald-300"
                              : "bg-rose-500/15 text-rose-300"
                          }`}
                        >
                          {item.granted ? "GRANTED" : "WITHDRAWN"}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-white/60">
                        {[item.version, item.source].filter(Boolean).join(" • ") || "—"}
                      </td>
                      <td className="py-3 px-3 text-right text-white/55">
                        {timestamp ? new Date(timestamp).toLocaleString() : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}