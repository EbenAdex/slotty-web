"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BadgeCheck,
  XCircle,
  Sliders,
  Ban,
  Loader2,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api-client";
import { updateAdminHostLimits, suspendAdminHost } from "@/lib/slotty-admin-api";

interface AdminHostItem {
  id: string;
  organizationName?: string;
  displayName?: string;
  email?: string;
  verificationStatus?: string;
  status?: string;
  maxEventCapacity?: number;
  earlyPayoutEligible?: boolean;
}

function toHostList(res: unknown): AdminHostItem[] {
  if (Array.isArray(res)) return res as AdminHostItem[];
  if (res && typeof res === "object") {
    const obj = res as Record<string, unknown>;
    if (Array.isArray(obj.items)) return obj.items as AdminHostItem[];
    if (Array.isArray(obj.hosts)) return obj.hosts as AdminHostItem[];
  }
  return [];
}

export default function AdminHostsPage() {
  const [hosts, setHosts] = useState<AdminHostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [bannerErr, setBannerErr] = useState<string | null>(null);

  // Per-host limits modal
  const [limitsHost, setLimitsHost] = useState<AdminHostItem | null>(null);
  const [capInput, setCapInput] = useState("500");
  const [earlyPayout, setEarlyPayout] = useState(false);

  // Suspend host modal
  const [suspendHost, setSuspendHost] = useState<AdminHostItem | null>(null);
  const [suspendReason, setSuspendReason] = useState("");
  const [refundBuyers, setRefundBuyers] = useState(true);

  const loadHosts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<unknown>("/api/v1/admin/hosts");
      setHosts(toHostList(res));
    } catch (err) {
      setBannerErr(err instanceof ApiError ? err.message : "Failed to load hosts.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHosts();
  }, [loadHosts]);

  const handleVerification = async (hostId: string, approved: boolean) => {
    setBannerErr(null);
    setBusyKey(`verify-${hostId}`);
    try {
      await apiRequest(`/api/v1/admin/hosts/${encodeURIComponent(hostId)}/verification`, {
        method: "POST",
        body: {
          decision: approved ? "APPROVE" : "REJECT",
          approved,
        },
      });
      setBannerMsg(approved ? "Host verified badge granted." : "Host verification rejected.");
      await loadHosts();
    } catch (err) {
      setBannerErr(err instanceof ApiError ? err.message : "Verification update failed.");
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveLimits = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!limitsHost) return;
    setBannerErr(null);
    setBusyKey(`limits-${limitsHost.id}`);
    try {
      await updateAdminHostLimits(limitsHost.id, {
        maxEventCapacity: Number(capInput),
        earlyPayoutEligible: earlyPayout,
      });
      setBannerMsg("Host capacity & payout limits updated.");
      setLimitsHost(null);
      await loadHosts();
    } catch (err) {
      setBannerErr(err instanceof ApiError ? err.message : "Could not update host limits.");
    } finally {
      setBusyKey(null);
    }
  };

  const handleSuspendHost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!suspendHost || !suspendReason.trim()) return;
    setBannerErr(null);
    setBusyKey(`suspend-${suspendHost.id}`);
    try {
      await suspendAdminHost(suspendHost.id, {
        reason: suspendReason.trim(),
        refundBuyers,
      });
      setBannerMsg("Host suspended and live events/payouts frozen.");
      setSuspendHost(null);
      setSuspendReason("");
      await loadHosts();
    } catch (err) {
      setBannerErr(err instanceof ApiError ? err.message : "Host suspension failed.");
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6 text-white">
      <div>
        <p className="text-xs font-mono uppercase tracking-wider text-[#9ee04a]">
          Organizer Compliance & Risk
        </p>
        <h1 className="text-2xl font-black tracking-tight mt-0.5">Hosts & Verification</h1>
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

      <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] overflow-hidden">
        {loading ? (
          <div className="py-14 flex items-center justify-center gap-2 text-xs font-mono text-white/60">
            <Loader2 className="h-5 w-5 animate-spin text-[#9ee04a]" />
            <span>Loading registered hosts...</span>
          </div>
        ) : hosts.length === 0 ? (
          <p className="py-10 text-center text-xs font-mono text-white/55">
            No hosts found.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="border-b border-white/10 bg-[#141414] text-white/55 uppercase">
                <tr>
                  <th className="py-3 px-4">Host</th>
                  <th className="py-3 px-4">Verification</th>
                  <th className="py-3 px-4">Capacity / Early Payout</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {hosts.map((h) => {
                  const name = h.organizationName || h.displayName || h.id;
                  const vStatus = (h.verificationStatus || h.status || "PENDING").toUpperCase();
                  return (
                    <tr key={h.id}>
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-white">{name}</div>
                        <div className="text-[11px] text-white/55">{h.email || h.id}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#9ee04a]">
                          {vStatus}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-white/75">
                        Cap: {h.maxEventCapacity ?? "Default"} •{" "}
                        {h.earlyPayoutEligible ? "Early Payout ON" : "Post-Event Hold"}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={busyKey === `verify-${h.id}`}
                            onClick={() => handleVerification(h.id, true)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#9ee04a] px-2.5 py-1.5 text-[11px] font-extrabold uppercase text-black"
                          >
                            <BadgeCheck className="h-3.5 w-3.5" />
                            <span>Verify</span>
                          </button>

                          <button
                            type="button"
                            disabled={busyKey === `verify-${h.id}`}
                            onClick={() => handleVerification(h.id, false)}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-bold uppercase text-white/75"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            <span>Reject</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setLimitsHost(h);
                              setCapInput(String(h.maxEventCapacity || 500));
                              setEarlyPayout(Boolean(h.earlyPayoutEligible));
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 hover:border-[#9ee04a] px-2.5 py-1.5 text-[11px] font-bold uppercase text-white"
                          >
                            <Sliders className="h-3.5 w-3.5 text-[#9ee04a]" />
                            <span>Limits</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setSuspendHost(h)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-bold uppercase text-rose-300"
                          >
                            <Ban className="h-3.5 w-3.5" />
                            <span>Suspend</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Host Limits Modal */}
      {limitsHost && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveLimits}
            className="w-full max-w-md rounded-2xl border border-white/20 bg-[#111111] p-6 space-y-4"
          >
            <h3 className="text-lg font-extrabold">Configure Host Limits</h3>
            <div>
              <label className="block text-xs font-mono text-white/75 mb-1">
                Max Event Ticket Capacity *
              </label>
              <input
                type="number"
                min={1}
                required
                value={capInput}
                onChange={(e) => setCapInput(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#181818] p-3 text-sm text-white"
              />
            </div>

            <label className="flex items-center gap-2.5 text-xs font-mono text-white/80">
              <input
                type="checkbox"
                checked={earlyPayout}
                onChange={(e) => setEarlyPayout(e.target.checked)}
                className="accent-[#9ee04a]"
              />
              <span>Allow early payout before event completion</span>
            </label>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLimitsHost(null)}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs font-mono uppercase text-white/70"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyKey === `limits-${limitsHost.id}`}
                className="rounded-xl bg-[#9ee04a] px-4 py-2 text-xs font-mono font-extrabold uppercase text-black"
              >
                Save Limits
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Suspend Host Modal */}
      {suspendHost && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSuspendHost}
            className="w-full max-w-md rounded-2xl border border-rose-500/35 bg-[#111111] p-6 space-y-4"
          >
            <h3 className="text-lg font-extrabold text-rose-300">Suspend Host</h3>
            <p className="text-xs text-white/70">
              Freezes host account, holds all pending payouts, and suspends live events.
            </p>
            <textarea
              rows={3}
              required
              value={suspendReason}
              onChange={(e) => setSuspendReason(e.target.value)}
              placeholder="Compliance / fraud investigation reason..."
              className="w-full rounded-xl border border-white/15 bg-[#181818] p-3 text-sm text-white"
            />
            <label className="flex items-center gap-2.5 text-xs font-mono text-white/80">
              <input
                type="checkbox"
                checked={refundBuyers}
                onChange={(e) => setRefundBuyers(e.target.checked)}
                className="accent-rose-500"
              />
              <span>Automatically initiate refunds for active ticket buyers</span>
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSuspendHost(null)}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs font-mono uppercase text-white/70"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyKey === `suspend-${suspendHost.id}`}
                className="rounded-xl bg-rose-500 px-4 py-2 text-xs font-mono font-extrabold uppercase text-white"
              >
                Suspend Host
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}