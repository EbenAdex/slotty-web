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
  Landmark,
  RotateCcw,
  Zap,
  Search,
  RefreshCw,
} from "lucide-react";
import { ApiError } from "@/lib/api-client";
import {
  getAdminHosts,
  suspendAdminHost,
  unsuspendAdminHost,
  updateAdminHostLimits,
  verifyAdminHost,
} from "@/lib/slotty-admin-api";

interface AdminHostItem {
  id: string;
  userId?: string;
  organisationName?: string;
  organizationName?: string;
  displayName?: string;
  legalName?: string;
  email?: string;
  verificationStatus?: string;
  verificationNote?: string | null;
  isVerified?: boolean;
  status?: string;
  bankDetails?: {
    bankName: string;
    accountNumberLast4: string;
    accountName: string;
    recipientCode: string | null;
    subaccountCode: string | null;
    verifiedAt: string;
  } | null;
  recipientCode?: string | null;
  accountName?: string | null;
  maxCapacityPerTicketType?: number | null;
  maxEventCapacity?: number | null;
  earlyPayoutEnabled?: boolean;
  earlyPayoutEligible?: boolean;
  instantSettlement?: boolean;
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

function getErrMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) return err.message;
  if (err && typeof err === "object" && "message" in err && typeof err.message === "string") {
    return err.message;
  }
  return fallback;
}

export default function AdminHostsPage() {
  const [hosts, setHosts] = useState<AdminHostItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [bannerErr, setBannerErr] = useState<string | null>(null);

  // Per-host limits & settlement modal
  const [limitsHost, setLimitsHost] = useState<AdminHostItem | null>(null);
  const [useDefaultCap, setUseDefaultCap] = useState(true);
  const [capInput, setCapInput] = useState("500");
  const [earlyPayout, setEarlyPayout] = useState(false);
  const [instantSettlement, setInstantSettlement] = useState(false);
  const [limitsNote, setLimitsNote] = useState("");

  // Verification note modal
  const [verifyTarget, setVerifyTarget] = useState<{
    host: AdminHostItem;
    decision: "APPROVE" | "REJECT";
  } | null>(null);
  const [verifyNote, setVerifyNote] = useState("");

  // Suspend host modal
  const [suspendHost, setSuspendHost] = useState<AdminHostItem | null>(null);
  const [suspendReason, setSuspendReason] = useState("");
  const [refundBuyers, setRefundBuyers] = useState(true);

  // Unsuspend host modal
  const [unsuspendHost, setUnsuspendHost] = useState<AdminHostItem | null>(null);
  const [unsuspendNote, setUnsuspendNote] = useState("");

  const loadHosts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getAdminHosts({
        verificationStatus: statusFilter || undefined,
        q: searchQuery.trim() || undefined,
        limit: 50,
      });
      setHosts(toHostList(res));
    } catch (err) {
      setBannerErr(getErrMessage(err, "Failed to load hosts."));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, searchQuery]);

  useEffect(() => {
    void loadHosts();
  }, [loadHosts]);

  const handleConfirmVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyTarget) return;
    const { host, decision } = verifyTarget;

    setBannerErr(null);
    setBannerMsg(null);
    setBusyKey(`verify-${host.id}`);
    try {
      await verifyAdminHost(host.id, {
        decision,
        note: verifyNote.trim() || undefined,
      });
      setBannerMsg(
        decision === "APPROVE"
          ? "Host verified badge granted."
          : "Host verification rejected."
      );
      setVerifyTarget(null);
      setVerifyNote("");
      await loadHosts();
    } catch (err) {
      setBannerErr(getErrMessage(err, "Verification update failed."));
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveLimits = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!limitsHost) return;
    setBannerErr(null);
    setBannerMsg(null);
    setBusyKey(`limits-${limitsHost.id}`);
    try {
      await updateAdminHostLimits(limitsHost.id, {
        maxCapacityOverride: useDefaultCap ? null : Number(capInput),
        earlyPayoutEnabled: earlyPayout,
        instantSettlement,
        note: limitsNote.trim() || undefined,
      });
      setBannerMsg("Host capacity, early payout & settlement mode updated.");
      setLimitsHost(null);
      setLimitsNote("");
      await loadHosts();
    } catch (err) {
      setBannerErr(getErrMessage(err, "Could not update host limits."));
    } finally {
      setBusyKey(null);
    }
  };

  const handleSuspendHost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!suspendHost || !suspendReason.trim()) return;
    setBannerErr(null);
    setBannerMsg(null);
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
      setBannerErr(getErrMessage(err, "Host suspension failed."));
    } finally {
      setBusyKey(null);
    }
  };

  const handleUnsuspendHost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unsuspendHost || unsuspendNote.trim().length < 5) return;
    setBannerErr(null);
    setBannerMsg(null);
    setBusyKey(`unsuspend-${unsuspendHost.id}`);
    try {
      await unsuspendAdminHost(unsuspendHost.id, unsuspendNote.trim());
      setBannerMsg("Host suspension lifted and account restored.");
      setUnsuspendHost(null);
      setUnsuspendNote("");
      await loadHosts();
    } catch (err) {
      setBannerErr(getErrMessage(err, "Failed to lift host suspension."));
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6 text-white">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-wider text-[#9ee04a]">
            Organizer Compliance, Bank Recipients & Settlement Mode
          </p>
          <h1 className="text-2xl font-black tracking-tight mt-0.5">
            Hosts & Verification
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search host display name..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 pr-3 py-1.5 rounded-xl bg-[#161616] border border-white/15 text-xs font-mono text-white placeholder:text-white/40 focus:outline-none focus:border-[#9ee04a]"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-[#161616] border border-white/15 text-xs font-mono text-white"
          >
            <option value="">All Verification States</option>
            <option value="PENDING">PENDING</option>
            <option value="VERIFIED">VERIFIED</option>
            <option value="REJECTED">REJECTED</option>
            <option value="UNVERIFIED">UNVERIFIED</option>
          </select>

          <button
            type="button"
            onClick={() => void loadHosts()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#141414] px-3 py-1.5 text-xs font-mono font-bold text-white/80 hover:text-white"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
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
            No hosts match the current filter.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="border-b border-white/10 bg-[#141414] text-white/55 uppercase">
                <tr>
                  <th className="py-3 px-4">Host / Legal Entity</th>
                  <th className="py-3 px-4">Verification</th>
                  <th className="py-3 px-4">Payout Bank & Recipient</th>
                  <th className="py-3 px-4">Cap & Settlement</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {hosts.map((h) => {
                  const displayName =
                    h.displayName || h.organisationName || h.organizationName || h.id;
                  const orgName = h.organisationName || h.organizationName;
                  const vStatus = (
                    h.verificationStatus ||
                    h.status ||
                    "UNVERIFIED"
                  ).toUpperCase();
                  const isSuspended = (h.status || "").toUpperCase() === "SUSPENDED";
                  const capValue =
                    h.maxCapacityPerTicketType ?? h.maxEventCapacity ?? null;
                  const isEarly = Boolean(
                    h.earlyPayoutEnabled ?? h.earlyPayoutEligible
                  );
                  const isInstant = Boolean(h.instantSettlement);

                  return (
                    <tr key={h.id}>
                      <td className="py-3.5 px-4 align-top space-y-0.5">
                        <div className="font-bold text-white">{displayName}</div>
                        {orgName && orgName !== displayName && (
                          <div className="text-[11px] text-white/65">{orgName}</div>
                        )}
                        {h.legalName && (
                          <div className="text-[11px] text-white/55">
                            Legal: {h.legalName}
                          </div>
                        )}
                        {h.email && (
                          <div className="text-[10px] text-white/45">{h.email}</div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-top space-y-1">
                        <span
                          className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                            isSuspended
                              ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
                              : vStatus === "VERIFIED"
                              ? "border-[#9ee04a]/40 bg-[#9ee04a]/15 text-[#9ee04a]"
                              : vStatus === "REJECTED"
                              ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
                              : "border-white/15 bg-white/5 text-amber-300"
                          }`}
                        >
                          {isSuspended ? "SUSPENDED" : vStatus}
                        </span>
                        {h.verificationNote && (
                          <p className="text-[10px] text-white/50 max-w-[180px]">
                            {h.verificationNote}
                          </p>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-top space-y-0.5">
                        {h.bankDetails ? (
                          <>
                            <div className="flex items-center gap-1 text-white/85">
                              <Landmark className="h-3 w-3 text-[#9ee04a]" />
                              <span>
                                {h.bankDetails.bankName} (••••
                                {h.bankDetails.accountNumberLast4})
                              </span>
                            </div>
                            <div className="text-[11px] text-white/60">
                              {h.bankDetails.accountName}
                            </div>
                            {h.bankDetails.recipientCode && (
                              <div className="text-[10px] text-white/40">
                                {h.bankDetails.recipientCode}
                              </div>
                            )}
                          </>
                        ) : (
                          <span className="text-white/45">No bank linked</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-top space-y-1">
                        <div className="text-white/80">
                          Tier Cap:{" "}
                          <strong>{capValue !== null ? capValue : "Platform Default"}</strong>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                              isInstant
                                ? "bg-indigo-500/20 text-indigo-300"
                                : "bg-emerald-500/15 text-emerald-300"
                            }`}
                          >
                            {isInstant ? "INSTANT SPLIT" : "ESCROW HOLD"}
                          </span>
                          {isEarly && (
                            <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                              EARLY PAYOUT
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={busyKey === `verify-${h.id}`}
                            onClick={() => {
                              setVerifyTarget({ host: h, decision: "APPROVE" });
                              setVerifyNote("");
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#9ee04a] px-2.5 py-1.5 text-[11px] font-extrabold uppercase text-black"
                          >
                            <BadgeCheck className="h-3.5 w-3.5" />
                            <span>Verify</span>
                          </button>

                          <button
                            type="button"
                            disabled={busyKey === `verify-${h.id}`}
                            onClick={() => {
                              setVerifyTarget({ host: h, decision: "REJECT" });
                              setVerifyNote("");
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-bold uppercase text-white/75"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            <span>Reject</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setLimitsHost(h);
                              setUseDefaultCap(capValue === null);
                              setCapInput(String(capValue ?? 500));
                              setEarlyPayout(isEarly);
                              setInstantSettlement(isInstant);
                              setLimitsNote("");
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 hover:border-[#9ee04a] px-2.5 py-1.5 text-[11px] font-bold uppercase text-white"
                          >
                            <Sliders className="h-3.5 w-3.5 text-[#9ee04a]" />
                            <span>Limits</span>
                          </button>

                          {isSuspended ? (
                            <button
                              type="button"
                              onClick={() => {
                                setUnsuspendHost(h);
                                setUnsuspendNote("");
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-bold uppercase text-emerald-300"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              <span>Unsuspend</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setSuspendHost(h)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-bold uppercase text-rose-300"
                            >
                              <Ban className="h-3.5 w-3.5" />
                              <span>Suspend</span>
                            </button>
                          )}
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

      {/* Host Verification Decision Modal */}
      {verifyTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmVerification}
            className="w-full max-w-md rounded-2xl border border-white/20 bg-[#111111] p-6 space-y-4"
          >
            <h3 className="text-lg font-extrabold">
              {verifyTarget.decision === "APPROVE"
                ? "Approve Host Verification"
                : "Reject Host Verification"}
            </h3>
            <p className="text-xs font-mono text-white/70">
              Host: {verifyTarget.host.displayName || verifyTarget.host.id}
              {verifyTarget.host.legalName
                ? ` • Legal name: ${verifyTarget.host.legalName}`
                : ""}
            </p>
            <div>
              <label className="block text-xs font-mono text-white/75 mb-1">
                Review Note (optional)
              </label>
              <textarea
                rows={3}
                value={verifyNote}
                onChange={(e) => setVerifyNote(e.target.value)}
                placeholder="Identity & bank account name match confirmed..."
                className="w-full rounded-xl border border-white/15 bg-[#181818] p-3 text-sm text-white"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setVerifyTarget(null)}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs font-mono uppercase text-white/70"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyKey === `verify-${verifyTarget.host.id}`}
                className={`rounded-xl px-4 py-2 text-xs font-mono font-extrabold uppercase ${
                  verifyTarget.decision === "APPROVE"
                    ? "bg-[#9ee04a] text-black"
                    : "bg-rose-500 text-white"
                }`}
              >
                {verifyTarget.decision === "APPROVE" ? "Confirm Verify" : "Confirm Reject"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Host Limits & Settlement Mode Modal */}
      {limitsHost && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveLimits}
            className="w-full max-w-md rounded-2xl border border-white/20 bg-[#111111] p-6 space-y-4"
          >
            <h3 className="text-lg font-extrabold">
              Configure Host Limits & Settlement
            </h3>

            <label className="flex items-center gap-2.5 text-xs font-mono text-white/80">
              <input
                type="checkbox"
                checked={useDefaultCap}
                onChange={(e) => setUseDefaultCap(e.target.checked)}
                className="accent-[#9ee04a]"
              />
              <span>Use platform default per-ticket-type capacity cap</span>
            </label>

            {!useDefaultCap && (
              <div>
                <label className="block text-xs font-mono text-white/75 mb-1">
                  Custom Per-Ticket-Type Capacity Cap *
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
            )}

            <label className="flex items-center gap-2.5 text-xs font-mono text-white/80">
              <input
                type="checkbox"
                checked={earlyPayout}
                onChange={(e) => setEarlyPayout(e.target.checked)}
                className="accent-[#9ee04a]"
              />
              <span>Allow early payout before event completion</span>
            </label>

            <label className="flex items-start gap-2.5 text-xs font-mono text-indigo-300">
              <input
                type="checkbox"
                checked={instantSettlement}
                onChange={(e) => setInstantSettlement(e.target.checked)}
                className="accent-indigo-400 mt-0.5"
              />
              <span className="flex flex-col">
                <span className="inline-flex items-center gap-1 font-bold">
                  <Zap className="h-3.5 w-3.5" />
                  Enable Instant Split Settlement
                </span>
                <span className="text-[11px] text-white/55 mt-0.5">
                  Splits sales at checkout straight to host&apos;s bank (requires verified host with linked bank account).
                </span>
              </span>
            </label>

            <div>
              <label className="block text-xs font-mono text-white/75 mb-1">
                Audit Note (optional)
              </label>
              <input
                type="text"
                value={limitsNote}
                onChange={(e) => setLimitsNote(e.target.value)}
                placeholder="Reason for limit or settlement override..."
                className="w-full rounded-xl border border-white/15 bg-[#181818] p-2.5 text-xs text-white"
              />
            </div>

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

      {/* Lift Host Suspension Modal */}
      {unsuspendHost && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleUnsuspendHost}
            className="w-full max-w-md rounded-2xl border border-white/20 bg-[#111111] p-6 space-y-4"
          >
            <h3 className="text-lg font-extrabold">Lift Host Suspension</h3>
            <p className="text-xs font-mono text-white/70">
              Restore{" "}
              <span className="text-white font-bold">
                {unsuspendHost.organisationName ||
                  unsuspendHost.organizationName ||
                  unsuspendHost.displayName ||
                  unsuspendHost.email ||
                  unsuspendHost.id}
              </span>
              . Audit note must be at least 5 characters.
            </p>
            <div>
              <label className="block text-xs font-mono font-bold mb-1">
                Audit Note *
              </label>
              <textarea
                rows={3}
                required
                minLength={5}
                maxLength={1000}
                value={unsuspendNote}
                onChange={(e) => setUnsuspendNote(e.target.value)}
                placeholder="Investigation closed; identity confirmed"
                className="w-full rounded-xl border border-white/15 bg-[#181818] p-3 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setUnsuspendHost(null)}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs font-mono uppercase text-white/70"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={
                  busyKey === `unsuspend-${unsuspendHost.id}` ||
                  unsuspendNote.trim().length < 5
                }
                className="rounded-xl bg-[#9ee04a] disabled:opacity-50 px-4 py-2 text-xs font-mono font-extrabold uppercase text-black"
              >
                Confirm Unsuspend
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}