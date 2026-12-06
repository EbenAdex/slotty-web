"use client";

import React, { useState, useMemo } from "react";
import {
  CheckCircle2,
  PauseCircle,
  PlayCircle,
  Landmark,
  Eye,
  AlertTriangle,
} from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api-client";
import { PayoutDto, formatNairaFromMinor } from "@/types/api";
import { useAdminConsole } from "@/components/admin/AdminContext";
import { DetailDrawer } from "@/components/admin/AdminModals";
import { StatusBadge, TicketCard } from "@/components/admin/TicketCard";

type AdminPayoutRecord = Omit<PayoutDto, "status"> & {
  status: string;
  hostDisplayName?: string;
  bankName?: string;
  accountName?: string;
  accountNumberLast4?: string;
  subaccountCode?: string;
  holdReason?: string;
  createdAt?: string;
};

export default function AdminPayoutsPage() {
  const {
    payouts,
    hosts,
    searchQuery,
    refreshAll,
    openActionModal,
    recordAudit,
    notifySuccess,
    notifyError,
  } = useAdminConsole();

  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [localOverrides, setLocalOverrides] = useState<
    Record<string, { status: string; holdReason?: string }>
  >({});
  const [selectedPayout, setSelectedPayout] = useState<AdminPayoutRecord | null>(null);

  const mergedPayouts = useMemo<AdminPayoutRecord[]>(() => {
    return (payouts as unknown as AdminPayoutRecord[]).map((p) => {
      const ov = localOverrides[p.id];
      return {
        ...p,
        status: ov?.status ?? p.status,
        holdReason: ov?.holdReason ?? p.holdReason,
      };
    });
  }, [payouts, localOverrides]);

  const filteredPayouts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return mergedPayouts.filter((p) => {
      if (statusFilter !== "ALL" && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.hostDisplayName?.toLowerCase().includes(q) ||
        p.reference?.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q)
      );
    });
  }, [mergedPayouts, statusFilter, searchQuery]);

  const getHostBankVerification = (payout: AdminPayoutRecord) => {
    const host = hosts.find(
      (h) => h.id === payout.hostId || h.displayName === payout.hostDisplayName
    ) as
      | (typeof hosts[number] & {
          accountName?: string | null;
          subaccountCode?: string | null;
        })
      | undefined;

    const legalName = host?.legalName || "";
    const bankAccountName = payout.accountName || host?.accountName || "";
    if (!bankAccountName || !legalName) {
      return {
        matches: false,
        legalName: legalName || "Not submitted",
        bankAccountName: bankAccountName || "Unlinked",
        subaccountCode: payout.subaccountCode || host?.subaccountCode || "N/A",
        label: "Verify Legal vs Bank Name",
      };
    }

    const normBank = bankAccountName.toLowerCase().replace(/[^a-z0-9\s]/g, "").trim();
    const normLegal = legalName.toLowerCase().replace(/[^a-z0-9\s]/g, "").trim();
    const matches =
      normBank === normLegal ||
      normLegal.split(/\s+/).filter((w) => w.length > 2).every((w) => normBank.includes(w));

    return {
      matches,
      legalName,
      bankAccountName,
      subaccountCode: payout.subaccountCode || host?.subaccountCode || "N/A",
      label: matches ? "Bank & Legal Name Match" : "Name Mismatch — Hold Check",
    };
  };

  const handleApproveOrRelease = (payout: AdminPayoutRecord, wasHeld: boolean) => {
    const amountFormatted = formatNairaFromMinor(payout.amountMinor || 0);
    const isLarge = (payout.amountMinor || 0) >= 25000000; // >= ₦250,000

    openActionModal({
      title: `${wasHeld ? "Release Held Payout" : "Approve NIBSS Payout"} • ${
        payout.hostDisplayName || payout.hostId
      }`,
      description: `Amount: ${amountFormatted} • Ref: ${payout.reference || payout.id}`,
      confirmLabel: wasHeld ? "Release & Disbursing" : "Approve Payout",
      tone: "approve",
      requireNote: true,
      requireRiskConfirmation: wasHeld || isLarge,
      riskConfirmationText: wasHeld
        ? "Confirm dispute/fraud hold checks are cleared before releasing funds."
        : `Confirm high-value payout approval of ${amountFormatted}.`,
      onConfirm: async (note) => {
        try {
          await apiRequest(`/api/v1/admin/payouts/${payout.id}/approve`, {
            method: "POST",
            body: { note },
          });
          setLocalOverrides((prev) => ({
            ...prev,
            [payout.id]: { status: "APPROVED", holdReason: undefined },
          }));
          recordAudit({
            action: wasHeld ? "PAYOUT_HOLD_RELEASED" : "PAYOUT_APPROVED",
            entityType: "PAYOUT",
            entityId: payout.id,
            entityLabel: `${payout.hostDisplayName || payout.hostId} (${amountFormatted})`,
            beforeValue: payout.status,
            afterValue: "APPROVED",
            note,
          });
          notifySuccess(`Payout of ${amountFormatted} approved for NIBSS settlement.`);
          await refreshAll();
        } catch (err) {
          const msg = err instanceof ApiError ? err.message : "Payout approval failed.";
          notifyError(msg);
          throw new Error(msg);
        }
      },
    });
  };

  const handleHoldPayout = (payout: AdminPayoutRecord) => {
    openActionModal({
      title: `Place Settlement Hold • ${payout.hostDisplayName || payout.hostId}`,
      description:
        "Freezes NIBSS disbursement due to active buyer dispute, bank-name mismatch, or fraud review.",
      confirmLabel: "Place Payout on Hold",
      tone: "danger",
      requireNote: true,
      noteLabel: "Hold Reason (Dispute / Fraud / Bank Verification)",
      notePlaceholder: "e.g. Held pending chargeback DSP-PSK-4410 resolution...",
      onConfirm: async (note) => {
        setLocalOverrides((prev) => ({
          ...prev,
          [payout.id]: { status: "HELD", holdReason: note },
        }));
        recordAudit({
          action: "PAYOUT_HELD",
          entityType: "PAYOUT",
          entityId: payout.id,
          entityLabel: `${payout.hostDisplayName || payout.hostId} (${formatNairaFromMinor(
            payout.amountMinor || 0
          )})`,
          beforeValue: payout.status,
          afterValue: "HELD",
          note,
        });
        notifySuccess(
          `Payout placed on HELD status (awaiting dedicated backend payout-hold endpoint).`
        );
      },
    });
  };

  const totalPendingMinor = mergedPayouts
    .filter((p) => p.status === "REQUESTED" || p.status === "HELD")
    .reduce((sum, p) => sum + (p.amountMinor || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-[#9ee04a]">
            Paystack Subaccount &amp; NIBSS Settlements
          </p>
          <h1 className="mt-1 font-mono text-2xl font-black uppercase">
            Host Payouts ({filteredPayouts.length})
          </h1>
        </div>

        <div className="flex flex-wrap gap-1.5 font-mono text-xs">
          {["ALL", "REQUESTED", "HELD", "APPROVED", "PAID"].map((st) => (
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

      {/* Summary Ticket */}
      <TicketCard variant="paper" className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] font-bold uppercase text-black/70">
            Queued &amp; Held Settlement Balance
          </p>
          <p className="mt-1 font-mono text-2xl font-black text-black">
            {formatNairaFromMinor(totalPendingMinor)}
          </p>
        </div>
        <p className="font-mono text-xs text-black/75">
          Verify bank account name against host legal name before approving NIBSS transfer.
        </p>
      </TicketCard>

      {filteredPayouts.length === 0 ? (
        <TicketCard variant="dark" perforated={false}>
          <p className="font-mono text-xs text-white/60">No payouts match this filter.</p>
        </TicketCard>
      ) : (
        <div className="space-y-3">
          {filteredPayouts.map((payout) => {
            const verification = getHostBankVerification(payout);
            const isHeld = payout.status === "HELD";

            return (
              <TicketCard key={payout.id} variant="dark">
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={payout.status} />
                      <StatusBadge
                        status={verification.label}
                        tone={verification.matches ? "success" : "warning"}
                      />
                    </div>

                    <h2 className="font-mono text-base font-extrabold text-white">
                      {payout.hostDisplayName || payout.hostId} —{" "}
                      <span className="text-[#9ee04a]">
                        {formatNairaFromMinor(payout.amountMinor || 0)}
                      </span>
                    </h2>

                    <p className="font-mono text-xs text-white/70">
                      Legal Name: <strong className="text-white">{verification.legalName}</strong>{" "}
                      • Bank Name:{" "}
                      <strong className="text-white">{verification.bankAccountName}</strong>
                    </p>

                    {isHeld && payout.holdReason && (
                      <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 font-mono text-[11px] text-rose-300">
                        <AlertTriangle className="mr-1 inline h-3.5 w-3.5" />
                        Hold Reason: {payout.holdReason}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {payout.status === "REQUESTED" && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleApproveOrRelease(payout, false)}
                          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#9ee04a] px-3.5 py-2 font-mono text-xs font-extrabold uppercase text-black hover:bg-[#b2ee62]"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>Approve</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleHoldPayout(payout)}
                          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 font-mono text-xs font-bold uppercase text-rose-300 hover:bg-rose-500/20"
                        >
                          <PauseCircle className="h-4 w-4" />
                          <span>Hold</span>
                        </button>
                      </>
                    )}

                    {isHeld && (
                      <button
                        type="button"
                        onClick={() => handleApproveOrRelease(payout, true)}
                        className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#9ee04a] px-3.5 py-2 font-mono text-xs font-extrabold uppercase text-black"
                      >
                        <PlayCircle className="h-4 w-4" />
                        <span>Release Hold</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setSelectedPayout(payout)}
                      className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-3.5 py-2 font-mono text-xs font-bold uppercase text-white hover:border-[#9ee04a]"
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

      {/* Payout Detail Side Drawer */}
      <DetailDrawer
        open={Boolean(selectedPayout)}
        title={selectedPayout?.hostDisplayName || "Payout Details"}
        subtitle="NIBSS Settlement & Name Match Verification"
        onClose={() => setSelectedPayout(null)}
      >
        {selectedPayout && (() => {
          const check = getHostBankVerification(selectedPayout);
          return (
            <div className="space-y-4 font-mono text-xs">
              <div className="rounded-xl border border-white/15 bg-[#141414] p-4 space-y-2">
                <div className="flex justify-between">
                  <span className="text-white/50">Payout Amount</span>
                  <strong className="text-[#9ee04a]">
                    {formatNairaFromMinor(selectedPayout.amountMinor || 0)}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-white/50">Status</span>
                  <StatusBadge status={selectedPayout.status} />
                </div>
                <div className="flex justify-between">
                  <span className="text-white/50">Subaccount</span>
                  <span>{check.subaccountCode}</span>
                </div>
              </div>

              <div className="rounded-xl border border-white/15 bg-[#141414] p-4 space-y-2">
                <div className="flex items-center gap-2 font-bold uppercase text-[#9ee04a]">
                  <Landmark className="h-4 w-4" />
                  <span>Bank vs. Legal Identity Check</span>
                </div>
                <p className="text-white/75">
                  Host Legal Name: <strong className="text-white">{check.legalName}</strong>
                </p>
                <p className="text-white/75">
                  Bank Account Name:{" "}
                  <strong className="text-white">{check.bankAccountName}</strong>
                </p>
                <div className="pt-1">
                  <StatusBadge
                    status={check.label}
                    tone={check.matches ? "success" : "danger"}
                  />
                </div>
              </div>
            </div>
          );
        })()}
      </DetailDrawer>
    </div>
  );
}