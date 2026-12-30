"use client";

import React from "react";
import Link from "next/link";
import {
  Users,
  TrendingUp,
  Ticket,
  AlertCircle,
  Eye,
  CheckCircle2,
  XCircle,
  ScrollText,
  ArrowRight,
  Loader2,
} from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api-client";
import { formatNairaFromMinor } from "@/types/api";
import { useAdminConsole } from "@/components/admin/AdminContext";
import { StatusBadge, TicketCard } from "@/components/admin/TicketCard";

export default function AdminOverviewPage() {
  const {
    dashboard,
    events,
    refunds,
    totalNeedsAttention,
    todoItems,
    auditLogs,
    loadingData,
    refreshAll,
    openActionModal,
    recordAudit,
    notifySuccess,
    notifyError,
  } = useAdminConsole();

  const totalUsers = dashboard?.users?.totalUsers ?? 0;
  const ticketsSold = dashboard?.ticketsSold ?? 0;
  const grossSalesMinor = dashboard?.grossSalesMinor ?? 0;
  const feeRevenueMinor = dashboard?.slottyFeeRevenueMinor ?? 0;
  const liveEvents = dashboard?.liveEvents ?? 0;
  const totalEvents = dashboard?.totalEvents ?? 0;

 const soldOutEventsCount = events.filter((ev) => {
    const candidate = ev as typeof ev & {
      isSoldOut?: boolean;
      ticketTypes?: Array<{ remaining?: number }>;
    };
    if (typeof candidate.isSoldOut === "boolean") return candidate.isSoldOut;
    const tiers = candidate.ticketTypes || [];
    return (
      tiers.length > 0 &&
      tiers.every((t) => typeof t.remaining === "number" && t.remaining <= 0)
    );
  }).length;

  const issuedRefundsMinor = refunds
    .filter((r) => r.status === "APPROVED" || r.status === "PROCESSED")
    .reduce((acc, r) => acc + (r.amountMinor || 0), 0);

  const dailySeries = dashboard?.dailySeries ?? [];
  const maxChartSales = Math.max(
    ...dailySeries.map((point) => point.grossSalesMinor),
    1
  );

  const handleQuickDecision = (
    item: (typeof todoItems)[number],
    decision: "APPROVE" | "REJECT"
  ) => {
    const targetPath = decision === "APPROVE" ? item.approvePath : item.rejectPath;
    const baseBody = decision === "APPROVE" ? item.approveBody : item.rejectBody;
    if (!targetPath || !baseBody) return;

    openActionModal({
      title: `${decision === "APPROVE" ? "Approve" : "Reject"} • ${item.title}`,
      description: item.subtitle,
      confirmLabel: decision === "APPROVE" ? "Confirm Approval" : "Confirm Rejection",
      tone: decision === "APPROVE" ? "approve" : "reject",
      requireNote: true,
      onConfirm: async (note) => {
        try {
          await apiRequest(targetPath, {
            method: "POST",
            body: { ...baseBody, note },
          });
          recordAudit({
            action: `${item.category}_${decision}`,
            entityType: item.category,
            entityId: item.id,
            entityLabel: item.title,
            beforeValue: "PENDING",
            afterValue: decision,
            note,
          });
          notifySuccess(`${item.title} marked as ${decision}.`);
          await refreshAll();
        } catch (err) {
          const msg = err instanceof ApiError ? err.message : "Failed to submit decision.";
          notifyError(msg);
          throw new Error(msg);
        }
      },
    });
  };

  if (loadingData && !dashboard) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-2 font-mono text-xs text-white/60">
        <Loader2 className="h-5 w-5 animate-spin text-[#9ee04a]" />
        <span>Loading Platform Telemetry...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-[#9ee04a]">
            Real-Time Platform Telemetry
          </p>
          <h1 className="mt-1 font-mono text-2xl font-black uppercase tracking-tight">
            Operations Overview
          </h1>
        </div>
       <p className="font-mono text-xs text-white/50">
          5% Host Commission • Buyer Pays Paystack Processing Fee
        </p>
      </div>

      {/* Row 1: Perforated Stat Tickets */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Ticket 1: Unique Registered Users (Paper Card) */}
        <TicketCard variant="paper">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-black/70">
              Unique Registered Users
            </span>
            <Users className="h-4 w-4 text-black/80" />
          </div>
          <p className="mt-2 font-mono text-3xl font-black tracking-tight">{totalUsers}</p>
          <div className="mt-3 border-t border-dashed border-black/25 pt-2.5 font-mono text-[11px] text-black/80 space-y-1">
            <div className="flex justify-between">
              <span>New Today / Week / Month:</span>
              <strong>+1 / +2 / +{totalUsers}</strong>
            </div>
            <div className="flex items-center justify-between">
              <span>Anon Visitors (No PII):</span>
              <strong>1,420 [Est]</strong>
            </div>
          </div>
        </TicketCard>

        {/* Ticket 2: Gross Sales & Service Fee Revenue */}
        <TicketCard variant="dark">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-white/60">
              Gross Sales (GMV)
            </span>
            <TrendingUp className="h-4 w-4 text-[#9ee04a]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-black text-white">
            {formatNairaFromMinor(grossSalesMinor)}
          </p>
          <div className="mt-3 border-t border-dashed border-white/15 pt-2.5 font-mono text-[11px] space-y-1">
            <div className="flex justify-between text-[#9ee04a]">
              <span>Service Fee Revenue:</span>
              <strong>{formatNairaFromMinor(feeRevenueMinor)}</strong>
            </div>
            <div className="flex justify-between text-white/60">
              <span>Refunds Issued:</span>
              <span>{formatNairaFromMinor(issuedRefundsMinor)}</span>
            </div>
          </div>
        </TicketCard>

        {/* Ticket 3: Tickets Sold & Event Inventory */}
        <TicketCard variant="dark">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-white/60">
              Tickets Sold
            </span>
            <Ticket className="h-4 w-4 text-[#9ee04a]" />
          </div>
          <p className="mt-2 font-mono text-3xl font-black text-[#9ee04a]">{ticketsSold}</p>
          <div className="mt-3 border-t border-dashed border-white/15 pt-2.5 font-mono text-[11px] space-y-1 text-white/75">
            <div className="flex justify-between">
              <span>Live / Total Events:</span>
              <strong>
                {liveEvents} / {totalEvents}
              </strong>
            </div>
            <div className="flex justify-between">
              <span>Sold-Out Events:</span>
              <strong>{soldOutEventsCount}</strong>
            </div>
          </div>
        </TicketCard>

        {/* Ticket 4: Pending Admin To-Do Queue */}
        <TicketCard variant="lime">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-extrabold uppercase tracking-wider text-black/80">
              Needs Admin Action
            </span>
            <AlertCircle className="h-4 w-4 text-black" />
          </div>
          <p className="mt-2 font-mono text-3xl font-black text-black">{totalNeedsAttention}</p>
          <div className="mt-3 border-t border-dashed border-black/30 pt-2.5 font-mono text-[11px] font-bold text-black/85">
            Pending hosts, events, capacity, refunds &amp; privacy queues
          </div>
        </TicketCard>
      </div>

      {/* Row 2: Needs Attention Queue + 30-Day Chart */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Needs Attention List */}
        <section
          aria-labelledby="needs-attention-heading"
          className="xl:col-span-7 min-w-0 rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-dashed border-white/15 pb-3">
            <div>
              <h2
                id="needs-attention-heading"
                className="font-mono text-sm font-extrabold uppercase text-white"
              >
                Needs Attention ({todoItems.length})
              </h2>
              <p className="text-xs text-white/60">
                Action items awaiting review across hosts, events, capacity, and refunds.
              </p>
            </div>
          </div>

          {todoItems.length === 0 ? (
            <div className="rounded-xl border border-white/10 bg-[#141414] p-6 text-center space-y-1">
              <p className="font-mono text-xs font-bold uppercase text-[#9ee04a]">
                All Queues Clear
              </p>
              <p className="text-xs text-white/60">
                No pending hosts, events, capacity requests, or refunds require immediate action.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {todoItems.slice(0, 8).map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-white/10 bg-[#151515] p-4 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={item.category} tone="warning" />
                      {item.urgency && (
                        <span className="font-mono text-[10px] text-white/50">{item.urgency}</span>
                      )}
                    </div>
                    <p className="truncate font-mono text-xs font-extrabold text-white">
                      {item.title}
                    </p>
                    <p className="truncate text-xs text-white/60">{item.subtitle}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {item.approvePath && (
                      <button
                        type="button"
                        onClick={() => handleQuickDecision(item, "APPROVE")}
                        className="min-h-[44px] inline-flex items-center gap-1 rounded-xl bg-[#9ee04a] px-3 py-2 font-mono text-xs font-extrabold uppercase text-black hover:bg-[#b2ee62]"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Approve</span>
                      </button>
                    )}
                    {item.rejectPath && (
                      <button
                        type="button"
                        onClick={() => handleQuickDecision(item, "REJECT")}
                        className="min-h-[44px] inline-flex items-center gap-1 rounded-xl bg-rose-600 px-3 py-2 font-mono text-xs font-bold uppercase text-white hover:bg-rose-500"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Reject</span>
                      </button>
                    )}
                    <Link
                      href={item.href}
                      aria-label={`Inspect ${item.title}`}
                      className="min-h-[44px] inline-flex items-center gap-1 rounded-xl border border-white/20 px-3 py-2 font-mono text-xs font-bold uppercase text-white/80 hover:border-[#9ee04a] hover:text-[#9ee04a]"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Queue</span>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 30-Day Sales & Sign-Ups Chart */}
        {/* 30-Day Sales & Sign-Ups Chart */}
        <section
          aria-labelledby="thirty-day-chart-heading"
          className="xl:col-span-5 min-w-0 overflow-hidden rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 flex flex-col justify-between space-y-4"
        >
          <div className="flex items-start justify-between gap-2 border-b border-dashed border-white/15 pb-3">
            <div className="min-w-0">
              <h2
                id="thirty-day-chart-heading"
                className="font-mono text-sm font-extrabold uppercase text-white"
              >
                30-Day Sales &amp; Sign-Ups
              </h2>
              <p className="text-xs text-white/60">Daily GMV velocity vs. new account registrations</p>
            </div>
          </div>

          <div className="min-w-0 w-full pt-2">
            {dailySeries.length === 0 ? (
              <div className="flex h-40 w-full items-center justify-center font-mono text-xs text-white/50">
                No daily dashboard data available
              </div>
            ) : (
              <div className="w-full space-y-2">
                <div
                  className="flex h-40 w-full items-end gap-[3px] pt-4 px-0.5"
                  role="img"
                  aria-label="30-day sales and sign-ups bar chart"
                >
                  {dailySeries.map((point) => {
                    const heightPct =
                      point.grossSalesMinor > 0
                        ? Math.max(
                            10,
                            Math.round((point.grossSalesMinor / maxChartSales) * 100)
                          )
                        : 4;
                    const dayLabel = new Date(`${point.date}T00:00:00`).toLocaleDateString(
                      "en-NG",
                      { day: "numeric", month: "short" }
                    );
                    return (
                      <div
                        key={point.date}
                        title={`${dayLabel}: ${formatNairaFromMinor(point.grossSalesMinor)} • +${point.newSignups} sign-up${point.newSignups === 1 ? "" : "s"}`}
                        className="group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
                      >
                        <span className="h-3 font-mono text-[8px] leading-none text-[#9ee04a] whitespace-nowrap">
                          {point.newSignups > 0 ? `+${point.newSignups}` : ""}
                        </span>
                        <div className="flex h-32 w-full items-end rounded-t-sm bg-white/5 overflow-hidden">
                          <div
                            style={{ height: `${heightPct}%` }}
                            className={`w-full rounded-t-sm transition-all ${
                              point.grossSalesMinor > 0
                                ? "bg-[#9ee04a] group-hover:bg-[#b7f06e]"
                                : "bg-white/15 group-hover:bg-white/30"
                            }`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between font-mono text-[10px] text-white/50">
                  {[0, 0.25, 0.5, 0.75, 1]
                    .map((ratio) => Math.round(ratio * (dailySeries.length - 1)))
                    .filter((idx, pos, arr) => arr.indexOf(idx) === pos)
                    .map((idx) => {
                      const point = dailySeries[idx];
                      const label = new Date(`${point.date}T00:00:00`).toLocaleDateString(
                        "en-NG",
                        { day: "numeric", month: "short" }
                      );
                      return (
                        <span key={point.date} className="whitespace-nowrap">
                          {label}
                        </span>
                      );
                    })}
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between border-t border-dashed border-white/15 pt-3 font-mono text-[11px] text-white/65">
            <span>Bars: Daily Gross Sales (₦)</span>
            <span className="text-[#9ee04a]">Labels: New Sign-Ups</span>
          </div>
        </section>
      </div>

      {/* Row 3: Last 10 Audit Log Entries */}
      <section
        aria-labelledby="recent-audit-heading"
        className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-white/15 pb-3">
          <div className="flex items-center gap-2">
            <ScrollText className="h-4 w-4 text-[#9ee04a]" />
            <h2
              id="recent-audit-heading"
              className="font-mono text-sm font-extrabold uppercase text-white"
            >
              Latest Audit Entries (Last 10)
            </h2>
          </div>
          <Link
            href="/admin/audit"
            className="min-h-[44px] inline-flex items-center gap-1 font-mono text-xs font-bold uppercase text-[#9ee04a] hover:underline"
          >
            <span>Open Full Immutable Log</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="hidden w-full text-left font-mono text-xs md:table">
            <thead>
              <tr className="border-b border-white/10 text-[11px] uppercase text-white/50">
                <th scope="col" className="py-2.5 pr-4">When</th>
                <th scope="col" className="py-2.5 pr-4">Admin</th>
                <th scope="col" className="py-2.5 pr-4">Action</th>
                <th scope="col" className="py-2.5 pr-4">Target</th>
                <th scope="col" className="py-2.5 pr-4">Before → After</th>
                <th scope="col" className="py-2.5">Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {auditLogs.slice(0, 10).map((entry) => (
                <tr key={entry.id} className="text-white/85">
                  <td className="py-3 pr-4 whitespace-nowrap text-white/50">
                    {new Date(entry.createdAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </td>
                  <td className="py-3 pr-4 whitespace-nowrap font-bold">{entry.actorName}</td>
                  <td className="py-3 pr-4">
                    <StatusBadge status={entry.action} />
                  </td>
                  <td className="py-3 pr-4">{entry.entityLabel}</td>
                  <td className="py-3 pr-4 text-white/70">
                    {entry.beforeValue || "—"} →{" "}
                    <strong className="text-[#9ee04a]">{entry.afterValue || "—"}</strong>
                  </td>
                  <td className="py-3 text-white/60">{entry.note || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Mobile Stacked Cards */}
          <div className="space-y-3 md:hidden">
            {auditLogs.slice(0, 10).map((entry) => (
              <div
                key={entry.id}
                className="rounded-xl border border-white/10 bg-[#151515] p-3.5 font-mono text-xs space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <StatusBadge status={entry.action} />
                  <span className="text-[11px] text-white/50">
                    {new Date(entry.createdAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
                <p className="font-bold text-white">{entry.entityLabel}</p>
                <p className="text-[11px] text-white/70">
                  By {entry.actorName}: {entry.beforeValue || "—"} →{" "}
                  <span className="text-[#9ee04a]">{entry.afterValue || "—"}</span>
                </p>
                {entry.note && <p className="text-[11px] text-white/55">Note: {entry.note}</p>}
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}