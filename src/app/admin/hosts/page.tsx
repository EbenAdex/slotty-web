"use client";

import React, { useState, useMemo } from "react";
import {
  CheckCircle2,
  XCircle,
  Ban,
  Sliders,
  Eye,
  Landmark,
  AlertTriangle,
} from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api-client";
import { HostProfileResponseDto, formatNairaFromMinor } from "@/types/api";
import { useAdminConsole } from "@/components/admin/AdminContext";
import { maskPhone } from "@/components/admin/admin-types";
import { DetailDrawer } from "@/components/admin/AdminModals";
import { MockTag, StatusBadge, TicketCard } from "@/components/admin/TicketCard";

type AdminHostRecord = Omit<HostProfileResponseDto, "verificationStatus"> & {
  verificationStatus: string;
  phone?: string | null;
  email?: string | null;
  subaccountCode?: string | null;
  accountName?: string | null;
  socials?: {
    instagram?: string | null;
    twitter?: string | null;
    tiktok?: string | null;
    website?: string | null;
  } | null;
  bankAccount?: {
    bankName?: string;
    accountNumberLast4?: string;
    accountName?: string;
    subaccountCode?: string | null;
  } | null;
};

function checkBankNameMatch(
  accountName?: string | null,
  legalName?: string | null,
  displayName?: string | null,
  organisationName?: string | null
): { matches: boolean; label: string } {
  if (!accountName) return { matches: false, label: "No bank linked" };
  const normAccount = accountName.toLowerCase().replace(/[^a-z0-9\s]/g, "").trim();
  const candidates = [legalName, displayName, organisationName]
    .filter((v): v is string => Boolean(v && v.trim()))
    .map((v) => v.toLowerCase().replace(/[^a-z0-9\s]/g, "").trim());

  const matches = candidates.some(
    (cand) =>
      cand === normAccount ||
      cand.split(/\s+/).filter((w) => w.length > 2).every((w) => normAccount.includes(w))
  );
  return matches
    ? { matches: true, label: "Name Match Verified" }
    : { matches: false, label: "Name Mismatch — Review" };
}

export default function AdminHostsPage() {
  const {
    hosts,
    events,
    refunds,
    reports,
    searchQuery,
    refreshAll,
    openActionModal,
    recordAudit,
    notifySuccess,
    notifyError,
  } = useAdminConsole();

  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [selectedHost, setSelectedHost] = useState<AdminHostRecord | null>(null);
  const [localOverrides, setLocalOverrides] = useState<
    Record<string, { status?: string; maxCapacityPerTicketType?: number | null }>
  >({});
  const [limitInput, setLimitInput] = useState<string>("");

  const enrichedHosts = useMemo<AdminHostRecord[]>(() => {
    return (hosts as unknown as AdminHostRecord[]).map((h) => {
      const override = localOverrides[h.id];
      return {
        ...h,
        verificationStatus: override?.status ?? h.verificationStatus,
        maxCapacityPerTicketType:
          override?.maxCapacityPerTicketType !== undefined
            ? override.maxCapacityPerTicketType
            : h.maxCapacityPerTicketType,
      };
    });
  }, [hosts, localOverrides]);

  const filteredHosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedHosts.filter((h) => {
      if (statusFilter !== "ALL" && h.verificationStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        h.displayName?.toLowerCase().includes(q) ||
        h.legalName?.toLowerCase().includes(q) ||
        h.organisationName?.toLowerCase().includes(q) ||
        h.accountName?.toLowerCase().includes(q) ||
        h.id.toLowerCase().includes(q)
      );
    });
  }, [enrichedHosts, statusFilter, searchQuery]);

  const getHostStats = (host: AdminHostRecord) => {
    const hostEvents = events.filter((e) => {
      const ref = e.host as { id?: string; hostId?: string; displayName?: string } | undefined;
      return (
        ref?.id === host.id ||
        ref?.hostId === host.id ||
        (Boolean(ref?.displayName) && ref?.displayName === host.displayName)
      );
    });
    const eventIds = new Set(hostEvents.map((e) => e.id));
    const hostRefunds = refunds.filter((r) => eventIds.has(r.eventId));
    const hostReports = reports.filter((rep) => eventIds.has(rep.eventId));
    const refundedMinor = hostRefunds
      .filter((r) => r.status === "APPROVED" || r.status === "PROCESSED")
      .reduce((sum, r) => sum + (r.amountMinor || 0), 0);

    return {
      eventsCount: hostEvents.length,
      refundsCount: hostRefunds.length,
      refundedMinor,
      complaintsCount: hostReports.length,
    };
  };

  const handleVerifyDecision = (host: AdminHostRecord, decision: "APPROVE" | "REJECT") => {
    openActionModal({
      title: `${decision === "APPROVE" ? "Approve Vibe Check" : "Reject Host"} • ${host.displayName}`,
      description: `Legal Name: ${host.legalName || "Not submitted"} • Bank Account: ${
        host.accountName || host.bankAccount?.accountName || "Not linked"
      }`,
      confirmLabel: decision === "APPROVE" ? "Verify Host" : "Reject Host",
      tone: decision === "APPROVE" ? "approve" : "reject",
      requireNote: true,
      onConfirm: async (note) => {
        try {
          await apiRequest(`/api/v1/admin/hosts/${host.id}/verification`, {
            method: "POST",
            body: { decision, note },
          });
          recordAudit({
            action: `HOST_${decision}`,
            entityType: "HOST",
            entityId: host.id,
            entityLabel: host.displayName,
            beforeValue: host.verificationStatus,
            afterValue: decision === "APPROVE" ? "VERIFIED" : "REJECTED",
            note,
          });
          notifySuccess(
            `Host ${host.displayName} ${decision === "APPROVE" ? "verified" : "rejected"}.`
          );
          await refreshAll();
        } catch (err) {
          const msg = err instanceof ApiError ? err.message : "Host verification update failed.";
          notifyError(msg);
          throw new Error(msg);
        }
      },
    });
  };

  const handleSuspendHost = (host: AdminHostRecord) => {
    const isSuspended = host.verificationStatus === "SUSPENDED";
    const nextStatus = isSuspended ? "VERIFIED" : "SUSPENDED";
    openActionModal({
      title: `${isSuspended ? "Reactivate" : "Suspend"} Host • ${host.displayName}`,
      description: isSuspended
        ? "Restore publishing and payout privileges for this organizer."
        : "Suspending blocks new event publishing and pauses pending settlements.",
      confirmLabel: isSuspended ? "Reactivate Host" : "Suspend Host",
      tone: isSuspended ? "approve" : "danger",
      requireNote: true,
      requireRiskConfirmation: !isSuspended,
      riskConfirmationText: "Confirm host suspension and hold on new event launches.",
      onConfirm: async (note) => {
        setLocalOverrides((prev) => ({
          ...prev,
          [host.id]: { ...prev[host.id], status: nextStatus },
        }));
        recordAudit({
          action: isSuspended ? "HOST_REACTIVATED" : "HOST_SUSPENDED",
          entityType: "HOST",
          entityId: host.id,
          entityLabel: host.displayName,
          beforeValue: host.verificationStatus,
          afterValue: nextStatus,
          note,
        });
        notifySuccess(
          `Host ${host.displayName} updated to ${nextStatus} (awaiting backend host-suspend endpoint).`
        );
      },
    });
  };

  const handleSaveHostLimit = (host: AdminHostRecord) => {
    const parsed = limitInput.trim() === "" ? null : Math.max(1, Number(limitInput));
    if (parsed !== null && Number.isNaN(parsed)) {
      notifyError("Enter a valid numeric ticket cap or leave blank for unlimited.");
      return;
    }

    openActionModal({
      title: `Set Tier Capacity Limit • ${host.displayName}`,
      description: `Set maximum tickets per ticket tier for new/unverified host risk control (${
        parsed === null ? "Unlimited" : `${parsed} tickets/tier`
      }).`,
      confirmLabel: "Save Host Limit",
      tone: "approve",
      requireNote: true,
      onConfirm: async (note) => {
        const beforeVal =
          host.maxCapacityPerTicketType != null ? String(host.maxCapacityPerTicketType) : "Unlimited";
        const afterVal = parsed != null ? String(parsed) : "Unlimited";

        setLocalOverrides((prev) => ({
          ...prev,
          [host.id]: { ...prev[host.id], maxCapacityPerTicketType: parsed },
        }));
        recordAudit({
          action: "HOST_TIER_LIMIT_UPDATED",
          entityType: "HOST",
          entityId: host.id,
          entityLabel: host.displayName,
          beforeValue: beforeVal,
          afterValue: afterVal,
          note,
        });
        notifySuccess(`Updated tier cap for ${host.displayName} to ${afterVal}.`);
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-[#9ee04a]">
            Organizer Onboarding &amp; Risk
          </p>
          <h1 className="mt-1 font-mono text-2xl font-black uppercase">
            Hosts &amp; Vibe Check ({filteredHosts.length})
          </h1>
        </div>

        <div className="flex flex-wrap gap-1.5 font-mono text-xs">
          {["ALL", "PENDING", "VERIFIED", "REJECTED", "SUSPENDED"].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`min-h-[44px] rounded-xl px-3.5 py-2 font-bold uppercase transition-colors ${
                statusFilter === st
                  ? "bg-[#9ee04a] text-black"
                  : "border border-white/15 bg-white/5 text-white/75 hover:text-white"
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {filteredHosts.length === 0 ? (
        <TicketCard variant="dark" perforated={false}>
          <p className="font-mono text-xs font-bold uppercase text-white/60">
            No hosts match the current filter.
          </p>
        </TicketCard>
      ) : (
        <div className="space-y-3">
          {filteredHosts.map((host) => {
            const resolvedAccount = host.accountName || host.bankAccount?.accountName;
            const bankMatch = checkBankNameMatch(
              resolvedAccount,
              host.legalName,
              host.displayName,
              host.organisationName
            );
            const stats = getHostStats(host);

            return (
              <TicketCard key={host.id} variant="dark">
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={host.verificationStatus} />
                      <StatusBadge
                        status={bankMatch.label}
                        tone={bankMatch.matches ? "success" : "warning"}
                      />
                      {host.subaccountCode && (
                        <span className="rounded border border-white/15 bg-white/5 px-2 py-0.5 font-mono text-[10px] text-[#9ee04a]">
                          {host.subaccountCode}
                        </span>
                      )}
                    </div>

                    <h2 className="font-mono text-base font-extrabold text-white">
                      {host.displayName}{" "}
                      {host.organisationName ? (
                        <span className="text-xs font-normal text-white/60">
                          ({host.organisationName})
                        </span>
                      ) : null}
                    </h2>

                    <p className="font-mono text-xs text-white/70">
                      Legal Name:{" "}
                      <strong className="text-white">{host.legalName || "Not submitted"}</strong> •
                      Bank Account:{" "}
                      <strong className="text-white">{resolvedAccount || "Unlinked"}</strong> •
                      Phone: <span className="text-white/80">{maskPhone(host.phone)}</span>
                    </p>

                    <p className="font-mono text-[11px] text-white/55">
                      History: {stats.eventsCount} events • {stats.refundsCount} refunds (
                      {formatNairaFromMinor(stats.refundedMinor)}) • {stats.complaintsCount} reports
                      • Tier Cap: {host.maxCapacityPerTicketType ?? "Unlimited"}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {host.verificationStatus === "PENDING" && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleVerifyDecision(host, "APPROVE")}
                          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#9ee04a] px-3.5 py-2 font-mono text-xs font-extrabold uppercase text-black hover:bg-[#b2ee62]"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>Approve</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleVerifyDecision(host, "REJECT")}
                          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 font-mono text-xs font-bold uppercase text-white hover:bg-rose-500"
                        >
                          <XCircle className="h-4 w-4" />
                          <span>Reject</span>
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => handleSuspendHost(host)}
                      className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 font-mono text-xs font-bold uppercase text-rose-300 hover:bg-rose-500/20"
                    >
                      <Ban className="h-3.5 w-3.5" />
                      <span>
                        {host.verificationStatus === "SUSPENDED" ? "Reactivate" : "Suspend"}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedHost(host);
                        setLimitInput(
                          host.maxCapacityPerTicketType != null
                            ? String(host.maxCapacityPerTicketType)
                            : ""
                        );
                      }}
                      className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-3.5 py-2 font-mono text-xs font-bold uppercase text-white hover:border-[#9ee04a] hover:text-[#9ee04a]"
                    >
                      <Eye className="h-4 w-4" />
                      <span>Inspect</span>
                    </button>
                  </div>
                </div>
              </TicketCard>
            );
          })}
        </div>
      )}

      {/* Host Detail Side Drawer */}
      <DetailDrawer
        open={Boolean(selectedHost)}
        title={selectedHost?.displayName || "Host Details"}
        subtitle="Organizer Verification & Risk Profile"
        onClose={() => setSelectedHost(null)}
      >
        {selectedHost && (
          <div className="space-y-5 font-mono text-xs">
            <div className="rounded-xl border border-white/15 bg-[#141414] p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-white/50">Vibe Check Status</span>
                <StatusBadge status={selectedHost.verificationStatus} />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-white/50">Legal Name</span>
                <strong className="text-white">{selectedHost.legalName || "Not submitted"}</strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-white/50">Organisation</span>
                <span className="text-white">{selectedHost.organisationName || "Individual"}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-white/50">Phone (Unmasked)</span>
                <span className="text-white">{selectedHost.phone || "Verified via account"}</span>
              </div>
            </div>

            <div className="rounded-xl border border-white/15 bg-[#141414] p-4 space-y-2">
              <div className="flex items-center gap-2 font-bold uppercase text-[#9ee04a]">
                <Landmark className="h-4 w-4" />
                <span>Settlement Bank &amp; Name Match</span>
              </div>
              <p className="text-white/75">
                Resolved Account Name:{" "}
                <strong className="text-white">
                  {selectedHost.accountName || selectedHost.bankAccount?.accountName || "None"}
                </strong>
              </p>
              <p className="text-white/75">
                Paystack Subaccount:{" "}
                <strong className="text-[#9ee04a]">
                  {selectedHost.subaccountCode ||
                    selectedHost.bankAccount?.subaccountCode ||
                    "Not created"}
                </strong>
              </p>
              {(() => {
                const match = checkBankNameMatch(
                  selectedHost.accountName || selectedHost.bankAccount?.accountName,
                  selectedHost.legalName,
                  selectedHost.displayName,
                  selectedHost.organisationName
                );
                return (
                  <div className="pt-1">
                    <StatusBadge
                      status={match.label}
                      tone={match.matches ? "success" : "danger"}
                    />
                  </div>
                );
              })()}
            </div>

            <div className="rounded-xl border border-white/15 bg-[#141414] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-bold uppercase text-[#9ee04a]">
                  <Sliders className="h-4 w-4" />
                  <span>Ticket Tier Capacity Cap</span>
                </span>
                <MockTag label="Client Policy Preview" />
              </div>
              <p className="text-[11px] text-white/65">
                Limit maximum tickets per tier for new or unverified hosts (leave blank for no cap).
              </p>
              <div className="flex gap-2">
                <label htmlFor="host-tier-cap-input" className="sr-only">
                  Max capacity per ticket tier
                </label>
                <input
                  id="host-tier-cap-input"
                  type="number"
                  min={1}
                  value={limitInput}
                  onChange={(e) => setLimitInput(e.target.value)}
                  placeholder="e.g. 150 (blank = unlimited)"
                  className="min-h-[44px] flex-1 rounded-xl border border-white/20 bg-[#0c0c0c] px-3 text-base text-white"
                />
                <button
                  type="button"
                  onClick={() => handleSaveHostLimit(selectedHost)}
                  className="min-h-[44px] rounded-xl bg-[#9ee04a] px-4 py-2 font-extrabold uppercase text-black hover:bg-[#b2ee62]"
                >
                  Apply Cap
                </button>
              </div>
            </div>

            {selectedHost.socials && (
              <div className="rounded-xl border border-white/15 bg-[#141414] p-4 space-y-1.5">
                <p className="font-bold uppercase text-white/70">Submitted Socials</p>
                <p className="text-white/75">Instagram: {selectedHost.socials.instagram || "—"}</p>
                <p className="text-white/75">X (Twitter): {selectedHost.socials.twitter || "—"}</p>
                <p className="text-white/75">TikTok: {selectedHost.socials.tiktok || "—"}</p>
                <p className="text-white/75">Website: {selectedHost.socials.website || "—"}</p>
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-2">
              {selectedHost.verificationStatus === "PENDING" && (
                <>
                  <button
                    type="button"
                    onClick={() => handleVerifyDecision(selectedHost, "APPROVE")}
                    className="min-h-[44px] flex-1 rounded-xl bg-[#9ee04a] px-4 py-2.5 font-extrabold uppercase text-black"
                  >
                    Approve Vibe Check
                  </button>
                  <button
                    type="button"
                    onClick={() => handleVerifyDecision(selectedHost, "REJECT")}
                    className="min-h-[44px] flex-1 rounded-xl bg-rose-600 px-4 py-2.5 font-bold uppercase text-white"
                  >
                    Reject Host
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => handleSuspendHost(selectedHost)}
                className="min-h-[44px] w-full rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 font-bold uppercase text-rose-300"
              >
                <AlertTriangle className="mr-1.5 inline h-3.5 w-3.5" />
                {selectedHost.verificationStatus === "SUSPENDED"
                  ? "Reactivate Host Account"
                  : "Suspend Host Account"}
              </button>
            </div>
          </div>
        )}
      </DetailDrawer>
    </div>
  );
}