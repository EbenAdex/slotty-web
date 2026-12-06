"use client";

import React, { useState } from "react";
import { Sliders, ShieldAlert, History, CheckCircle2, Lock } from "lucide-react";
import { useAdminConsole } from "@/components/admin/AdminContext";
import { MockTag, StatusBadge, TicketCard } from "@/components/admin/TicketCard";

interface PlatformFeePolicy {
  buyerFeePercent: number;
  buyerFeeFlatNaira: number;
  hostCommissionPercent: number;
  maxTicketsPerOrder: number;
  checkoutHoldMinutes: number;
  effectiveFrom: string;
}

interface PolicyChangeRecord {
  id: string;
  changedBy: string;
  changedAt: string;
  effectiveFrom: string;
  summary: string;
  beforeSnapshot: string;
  afterSnapshot: string;
  note: string;
}

const INITIAL_POLICY: PlatformFeePolicy = {
  buyerFeePercent: 2.5,
  buyerFeeFlatNaira: 100,
  hostCommissionPercent: 0,
  maxTicketsPerOrder: 10,
  checkoutHoldMinutes: 10,
  effectiveFrom: new Date().toISOString().slice(0, 16),
};

export default function AdminFeesAndSettingsPage() {
  const {
    adminName,
    staffRole,
    canAccessSection,
    openActionModal,
    recordAudit,
    notifySuccess,
  } = useAdminConsole();

  const [currentPolicy, setCurrentPolicy] = useState<PlatformFeePolicy>(INITIAL_POLICY);
  const [draft, setDraft] = useState<PlatformFeePolicy>(INITIAL_POLICY);
  const [history, setHistory] = useState<PolicyChangeRecord[]>([
    {
      id: "pol-init-1",
      changedBy: "System Policy Engine",
      changedAt: "2026-11-01T00:00:00Z",
      effectiveFrom: "2026-11-01T00:00",
      summary: "Model 3 Buyer-Paid Service Fee Baseline",
      beforeSnapshot: "3.5% + ₦100 | Host Comm: 0% | Order Cap: 10 | Hold: 10m",
      afterSnapshot: "2.5% + ₦100 | Host Comm: 0% | Order Cap: 10 | Hold: 10m",
      note: "Free tickets (₦0) remain ₦0 service fee.",
    },
  ]);

  if (!canAccessSection("fees")) {
    return (
      <TicketCard variant="dark" perforated={false}>
        <div className="flex items-center gap-3 font-mono text-xs text-rose-300">
          <Lock className="h-5 w-5 shrink-0" />
          <span>
            Role <strong>{staffRole}</strong> does not have permission to view or modify platform
            fee settings.
          </span>
        </div>
      </TicketCard>
    );
  }

  const formatSnapshot = (p: PlatformFeePolicy) =>
    `${p.buyerFeePercent}% + ₦${p.buyerFeeFlatNaira} | Host Comm: ${p.hostCommissionPercent}% | Order Cap: ${p.maxTicketsPerOrder} | Hold: ${p.checkoutHoldMinutes}m`;

  const hasChanges =
    draft.buyerFeePercent !== currentPolicy.buyerFeePercent ||
    draft.buyerFeeFlatNaira !== currentPolicy.buyerFeeFlatNaira ||
    draft.hostCommissionPercent !== currentPolicy.hostCommissionPercent ||
    draft.maxTicketsPerOrder !== currentPolicy.maxTicketsPerOrder ||
    draft.checkoutHoldMinutes !== currentPolicy.checkoutHoldMinutes ||
    draft.effectiveFrom !== currentPolicy.effectiveFrom;

  const handleSavePolicy = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasChanges) return;

    const beforeStr = formatSnapshot(currentPolicy);
    const afterStr = formatSnapshot(draft);

    openActionModal({
      title: "Confirm Fee & Checkout Policy Update",
      description: `Effective From: ${draft.effectiveFrom.replace(
        "T",
        " "
      )} • Old: [${beforeStr}] → New: [${afterStr}]`,
      confirmLabel: "Apply Policy Change",
      tone: "danger",
      requireNote: true,
      noteLabel: "Reason for Fee / Limit Change (Logged)",
      requireRiskConfirmation: true,
      riskConfirmationText:
        "I confirm these fee percentages, order caps, and effective-from timestamps are accurate for Paystack split calculations.",
      onConfirm: async (note) => {
        const applied: PlatformFeePolicy = { ...draft };
        setCurrentPolicy(applied);

        const entry: PolicyChangeRecord = {
          id: `pol-${Date.now()}`,
          changedBy: adminName,
          changedAt: new Date().toISOString(),
          effectiveFrom: applied.effectiveFrom,
          summary: "Platform Fee & Checkout Settings Updated",
          beforeSnapshot: beforeStr,
          afterSnapshot: afterStr,
          note,
        };
        setHistory((prev) => [entry, ...prev]);

        recordAudit({
          action: "PLATFORM_FEE_POLICY_UPDATED",
          entityType: "PLATFORM_CONFIG",
          entityId: "fees-checkout",
          entityLabel: `Effective ${applied.effectiveFrom.replace("T", " ")}`,
          beforeValue: beforeStr,
          afterValue: afterStr,
          note,
        });

        notifySuccess(
          `Fee & checkout policy saved (effective ${applied.effectiveFrom.replace(
            "T",
            " "
          )} — awaiting backend platform-config endpoint).`
        );
      },
    });
  };

  // Live Example Calculation for a ₦10,000 ticket
  const sampleTicketNaira = 10000;
  const sampleBuyerFee =
    Math.round(sampleTicketNaira * (draft.buyerFeePercent / 100)) + draft.buyerFeeFlatNaira;
  const sampleHostNet =
    sampleTicketNaira - Math.round(sampleTicketNaira * (draft.hostCommissionPercent / 100));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-[#9ee04a]">
            Monetization &amp; Checkout Guardrails
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <h1 className="font-mono text-2xl font-black uppercase">Fees &amp; Settings</h1>
            <MockTag label="Platform Config Endpoint Needed" />
          </div>
        </div>
      </div>

      {/* Active Policy Paper Ticket */}
      <TicketCard variant="paper">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <p className="font-mono text-[11px] font-bold uppercase text-black/70">
              Active Buyer Service Fee (Model 3)
            </p>
            <p className="mt-1 font-mono text-2xl font-black text-black">
              {currentPolicy.buyerFeePercent}% + ₦{currentPolicy.buyerFeeFlatNaira} / paid order
            </p>
            <p className="mt-1 font-mono text-xs text-black/75">
              Free tickets (₦0) incur ₦0 fee • Effective from:{" "}
              <strong>{currentPolicy.effectiveFrom.replace("T", " ")}</strong>
            </p>
          </div>

          <div className="rounded-xl border border-black/20 bg-black/5 p-3 font-mono text-xs text-black">
            <p className="font-bold uppercase">₦10,000 Ticket Preview (Draft)</p>
            <p className="mt-1">Buyer Pays: ₦{(sampleTicketNaira + sampleBuyerFee).toLocaleString()}</p>
            <p>Host Receives: ₦{sampleHostNet.toLocaleString()}</p>
          </div>
        </div>
      </TicketCard>

      {/* Edit Form */}
      <form
        onSubmit={handleSavePolicy}
        className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 space-y-5"
      >
        <div className="flex items-center gap-2 border-b border-dashed border-white/15 pb-3 font-mono text-xs font-extrabold uppercase text-[#9ee04a]">
          <Sliders className="h-4 w-4" />
          <span>Modify Platform Fee Schedule &amp; Checkout Limits</span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 font-mono">
          <div>
            <label
              htmlFor="fee-buyer-percent"
              className="mb-1.5 block text-xs font-bold uppercase text-white/80"
            >
              Buyer Service Fee (%)
            </label>
            <input
              id="fee-buyer-percent"
              type="number"
              step="0.1"
              min={0}
              max={25}
              required
              value={draft.buyerFeePercent}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, buyerFeePercent: Number(e.target.value) }))
              }
              className="min-h-[44px] w-full rounded-xl border border-white/20 bg-[#161616] px-3.5 text-base text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9ee04a]"
            />
          </div>

          <div>
            <label
              htmlFor="fee-buyer-flat"
              className="mb-1.5 block text-xs font-bold uppercase text-white/80"
            >
              Buyer Flat Fee (₦)
            </label>
            <input
              id="fee-buyer-flat"
              type="number"
              step="10"
              min={0}
              required
              value={draft.buyerFeeFlatNaira}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, buyerFeeFlatNaira: Number(e.target.value) }))
              }
              className="min-h-[44px] w-full rounded-xl border border-white/20 bg-[#161616] px-3.5 text-base text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9ee04a]"
            />
          </div>

          <div>
            <label
              htmlFor="fee-host-comm"
              className="mb-1.5 block text-xs font-bold uppercase text-white/80"
            >
              Host Commission (%)
            </label>
            <input
              id="fee-host-comm"
              type="number"
              step="0.1"
              min={0}
              max={30}
              required
              value={draft.hostCommissionPercent}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, hostCommissionPercent: Number(e.target.value) }))
              }
              className="min-h-[44px] w-full rounded-xl border border-white/20 bg-[#161616] px-3.5 text-base text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9ee04a]"
            />
          </div>

          <div>
            <label
              htmlFor="fee-order-limit"
              className="mb-1.5 block text-xs font-bold uppercase text-white/80"
            >
              Max Tickets Per Order
            </label>
            <input
              id="fee-order-limit"
              type="number"
              min={1}
              max={100}
              required
              value={draft.maxTicketsPerOrder}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, maxTicketsPerOrder: Number(e.target.value) }))
              }
              className="min-h-[44px] w-full rounded-xl border border-white/20 bg-[#161616] px-3.5 text-base text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9ee04a]"
            />
          </div>

          <div>
            <label
              htmlFor="fee-hold-minutes"
              className="mb-1.5 block text-xs font-bold uppercase text-white/80"
            >
              Checkout Hold Time (Minutes)
            </label>
            <input
              id="fee-hold-minutes"
              type="number"
              min={3}
              max={60}
              required
              value={draft.checkoutHoldMinutes}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, checkoutHoldMinutes: Number(e.target.value) }))
              }
              className="min-h-[44px] w-full rounded-xl border border-white/20 bg-[#161616] px-3.5 text-base text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9ee04a]"
            />
          </div>

          <div>
            <label
              htmlFor="fee-effective-from"
              className="mb-1.5 block text-xs font-bold uppercase text-white/80"
            >
              Effective From Date &amp; Time
            </label>
            <input
              id="fee-effective-from"
              type="datetime-local"
              required
              value={draft.effectiveFrom}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, effectiveFrom: e.target.value }))
              }
              className="min-h-[44px] w-full rounded-xl border border-white/20 bg-[#161616] px-3.5 text-base text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9ee04a]"
            />
          </div>
        </div>

        {/* Before / After Diff Preview */}
        {hasChanges && (
          <div className="rounded-xl border border-amber-400/40 bg-amber-400/10 p-4 font-mono text-xs space-y-1.5">
            <p className="font-bold uppercase text-amber-300">
              <ShieldAlert className="mr-1.5 inline h-4 w-4" />
              Pending Diff Preview
            </p>
            <p className="text-white/70">Before: {formatSnapshot(currentPolicy)}</p>
            <p className="text-[#9ee04a]">After: {formatSnapshot(draft)}</p>
            <p className="text-white/75">
              Effective From: <strong>{draft.effectiveFrom.replace("T", " ")}</strong>
            </p>
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          {hasChanges && (
            <button
              type="button"
              onClick={() => setDraft(currentPolicy)}
              className="min-h-[44px] rounded-xl border border-white/20 px-4 py-2 font-mono text-xs font-bold uppercase text-white/80 hover:bg-white/10"
            >
              Reset Draft
            </button>
          )}
          <button
            type="submit"
            disabled={!hasChanges}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#9ee04a] px-5 py-2.5 font-mono text-xs font-extrabold uppercase text-black hover:bg-[#b2ee62] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>Review &amp; Save Policy</span>
          </button>
        </div>
      </form>

      {/* Change Log History */}
      <section className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 space-y-4">
        <div className="flex items-center gap-2 font-mono text-xs font-extrabold uppercase text-white">
          <History className="h-4 w-4 text-[#9ee04a]" />
          <span>Fee &amp; Policy Change History ({history.length})</span>
        </div>

        <div className="space-y-3">
          {history.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-white/10 bg-[#151515] p-4 font-mono text-xs space-y-1.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="text-white">{item.summary}</strong>
                <StatusBadge
                  status={`Effective: ${item.effectiveFrom.replace("T", " ")}`}
                  tone="success"
                />
              </div>
              <p className="text-white/60">Old: {item.beforeSnapshot}</p>
              <p className="text-[#9ee04a]">New: {item.afterSnapshot}</p>
              <p className="text-[11px] text-white/50">
                By {item.changedBy} on {new Date(item.changedAt).toLocaleString()} • Note:{" "}
                {item.note}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}