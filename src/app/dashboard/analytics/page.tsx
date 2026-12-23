"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  BarChart3,
  Download,
  Loader2,
  Ticket,
} from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api-client";
import { downloadProtectedFile } from "@/lib/download-file";
import { formatNairaFromMinor } from "@/types/api";

interface HostEventItem {
  id: string;
  title: string;
  slug?: string;
  status?: string;
  startAt?: string;
  ticketsSold?: number;
  totalCapacity?: number;
}

interface TierBreakdownItem {
  id: string;
  name: string;
  priceMinor: number;
  sold: number;
  capacity: number;
  grossMinor: number;
  netMinor: number | null;
}

interface EventAnalyticsSummary {
  ticketsSold: number;
  totalCapacity: number;
  grossSalesMinor: number;
  feesMinor: number;
  netSettlementMinor: number;
  tiers: TierBreakdownItem[];
}

function asRecord(val: unknown): Record<string, unknown> | null {
  return val && typeof val === "object" && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : null;
}

function toNum(val: unknown, fallback = 0): number {
  const n = typeof val === "number" ? val : Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function toArray(val: unknown, keys: string[]): unknown[] {
  if (Array.isArray(val)) return val;
  const obj = asRecord(val);
  if (!obj) return [];
  for (const key of keys) {
    if (Array.isArray(obj[key])) return obj[key] as unknown[];
  }
  return [];
}

function parseAnalytics(
  rawDashboard: unknown,
  fallbackEvent?: HostEventItem
): EventAnalyticsSummary {
  const d = asRecord(rawDashboard) || {};

  const grossSalesMinor = Math.round(
    toNum(d.grossSalesMinor ?? d.grossRevenueMinor ?? d.totalRevenueMinor, 0)
  );
  const feesMinor = Math.round(
    toNum(d.feeRevenueMinor ?? d.slottyFeeRevenueMinor ?? d.slottyFeesMinor ?? d.platformFeeMinor ?? d.feesMinor, 0)
  );
  const rawNet =
    d.netHostSettlementMinor ?? d.netSettlementMinor ?? d.netSalesMinor ?? d.netRevenueMinor ?? d.netPayoutMinor;
  const netSettlementMinor = Math.round(
    rawNet !== undefined && rawNet !== null
      ? toNum(rawNet, 0)
      : Math.max(0, grossSalesMinor - feesMinor)
  );

  const rawTiers = toArray(d, ["ticketTypes", "tiers", "tierBreakdown", "breakdown"]);
  const tiers: TierBreakdownItem[] = rawTiers.map((entry, idx) => {
    const t = asRecord(entry) || {};
    const priceMinor = Math.round(toNum(t.priceMinor ?? t.unitPriceMinor, 0));
    const sold = Math.round(toNum(t.sold ?? t.ticketsSold ?? t.quantitySold, 0));
    const capacity = Math.round(toNum(t.capacity ?? t.totalCapacity ?? t.quantity, 0));
    const grossMinor = Math.round(
      toNum(t.grossMinor ?? t.grossSalesMinor ?? t.revenueMinor, priceMinor * sold)
    );
    const hasNet =
      t.netMinor !== undefined || t.netSalesMinor !== undefined || t.netRevenueMinor !== undefined;
    const netMinor = hasNet
      ? Math.round(toNum(t.netMinor ?? t.netSalesMinor ?? t.netRevenueMinor, 0))
      : null;

    return {
      id: String(t.id ?? t.ticketTypeId ?? idx),
      name: String(t.name ?? t.tierName ?? `Tier ${idx + 1}`),
      priceMinor,
      sold,
      capacity,
      grossMinor,
      netMinor,
    };
  });

  const summedSold = tiers.reduce((acc, t) => acc + t.sold, 0);
  const summedCap = tiers.reduce((acc, t) => acc + t.capacity, 0);

  const ticketsSold = Math.round(
    toNum(d.ticketsSold ?? d.totalSold ?? d.sold, summedSold || fallbackEvent?.ticketsSold || 0)
  );
  const totalCapacity = Math.round(
    toNum(d.totalCapacity ?? d.capacity, summedCap || fallbackEvent?.totalCapacity || 0)
  );

  return {
    ticketsSold,
    totalCapacity,
    grossSalesMinor,
    feesMinor,
    netSettlementMinor,
    tiers,
  };
}

export default function HostAnalyticsPage() {
  const [events, setEvents] = useState<HostEventItem[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<string>("");
  const [analytics, setAnalytics] = useState<EventAnalyticsSummary | null>(null);

  const [loadingEvents, setLoadingEvents] = useState(true);
  const [loadingStats, setLoadingStats] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingEvents(true);
    setError(null);

    apiRequest<unknown>("/api/v1/host/events")
      .then((res) => {
        if (!active) return;
        const list = toArray(res, ["items", "events"])
          .map((item) => {
            const obj = asRecord(item);
            if (!obj || !obj.id) return null;
            return {
              id: String(obj.id),
              title: String(obj.title ?? "Untitled Event"),
              slug: typeof obj.slug === "string" ? obj.slug : undefined,
              status: typeof obj.status === "string" ? obj.status : undefined,
              startAt: typeof obj.startAt === "string" ? obj.startAt : undefined,
              ticketsSold: toNum(obj.ticketsSold, 0),
              totalCapacity: toNum(obj.totalCapacity, 0),
            } as HostEventItem;
          })
          .filter((x): x is HostEventItem => x !== null);

        setEvents(list);
        if (list.length > 0) setSelectedEventId(list[0].id);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : "Could not load your events.");
      })
      .finally(() => {
        if (active) setLoadingEvents(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const selectedEvent = events.find((e) => e.id === selectedEventId);

  const loadEventAnalytics = useCallback(async (eventId: string, fallback?: HostEventItem) => {
    if (!eventId) return;
    setLoadingStats(true);
    setError(null);
    try {
      const data = await apiRequest<unknown>(
        `/api/v1/host/events/${encodeURIComponent(eventId)}/dashboard`
      );
      setAnalytics(parseAnalytics(data, fallback));
    } catch (err) {
      setAnalytics(null);
      setError(
        err instanceof ApiError ? err.message : "Could not load analytics for this event."
      );
    } finally {
      setLoadingStats(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedEventId) return;
    loadEventAnalytics(selectedEventId, selectedEvent);
  }, [selectedEventId, selectedEvent, loadEventAnalytics]);

  const handleExportCsv = async () => {
    if (!selectedEventId) return;
    setExportingCsv(true);
    setError(null);
    try {
      const label = (selectedEvent?.slug || selectedEventId).replace(/[^a-zA-Z0-9_-]/g, "");
      await downloadProtectedFile(
        `/api/v1/host/events/${encodeURIComponent(selectedEventId)}/attendees.csv`,
        `slotty-attendees-${label}.csv`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not export attendee CSV.");
    } finally {
      setExportingCsv(false);
    }
  };

  const occupancyPct =
    analytics && analytics.totalCapacity > 0
      ? Math.min(100, Math.round((analytics.ticketsSold / analytics.totalCapacity) * 100))
      : 0;

  return (
    <div className="min-h-screen bg-[#070707] text-white py-10 px-4">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="space-y-3">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 text-xs font-mono text-white/60 hover:text-[#9ee04a]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Host Dashboard</span>
          </Link>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-mono uppercase tracking-wider text-[#9ee04a] flex items-center gap-2">
                <BarChart3 className="h-4 w-4" />
                <span>Live Host Analytics</span>
              </p>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight mt-1">
                Event Sales &amp; Attendance Analytics
              </h1>
              <p className="text-xs sm:text-sm text-white/60 mt-1">
                Track live sales, platform fee deductions, tier occupancy, and export attendee manifests.
              </p>
            </div>

            {events.length > 0 && (
              <div className="min-w-[220px]">
                <label
                  htmlFor="analytics-event"
                  className="block text-[10px] font-mono uppercase tracking-wider text-white/50 mb-1"
                >
                  Select Event
                </label>
                <select
                  id="analytics-event"
                  value={selectedEventId}
                  onChange={(e) => setSelectedEventId(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#161616] px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#9ee04a]"
                >
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id} className="bg-[#161616] text-white">
                      {ev.title}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs font-mono text-rose-300 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loadingEvents ? (
          <div className="py-16 flex items-center justify-center gap-2 text-xs font-mono text-white/60">
            <Loader2 className="h-5 w-5 animate-spin text-[#9ee04a]" />
            <span>Loading your events...</span>
          </div>
        ) : events.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-10 text-center space-y-3">
            <Ticket className="h-8 w-8 text-[#9ee04a] mx-auto" />
            <p className="text-sm font-bold">No events found for this host account</p>
            <p className="text-xs text-white/55">
              Publish an event from your Host Dashboard to start tracking sales and attendance here.
            </p>
            <Link
              href="/dashboard"
              className="inline-flex rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] px-4 py-2 text-xs font-mono font-extrabold uppercase text-black"
            >
              Open Host Dashboard
            </Link>
          </div>
        ) : loadingStats ? (
          <div className="py-16 flex items-center justify-center gap-2 text-xs font-mono text-white/60">
            <Loader2 className="h-5 w-5 animate-spin text-[#9ee04a]" />
            <span>Fetching live event figures...</span>
          </div>
        ) : analytics ? (
          <>
            {/* Selected Event Banner */}
            <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-[10px] font-mono uppercase tracking-wider text-[#9ee04a]">
                  Live Event Summary
                </p>
                <h2 className="text-xl font-black tracking-tight">
                  {selectedEvent?.title}
                </h2>
                <p className="text-xs font-mono text-white/60">
                  {analytics.totalCapacity > 0
                    ? `Occupancy: ${occupancyPct}% (${analytics.ticketsSold.toLocaleString("en-NG")} / ${analytics.totalCapacity.toLocaleString("en-NG")} tickets sold)`
                    : `${analytics.ticketsSold.toLocaleString("en-NG")} tickets sold`}
                </p>
              </div>

              <button
                type="button"
                disabled={exportingCsv}
                onClick={handleExportCsv}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] disabled:opacity-50 px-4 py-2.5 text-xs font-mono font-extrabold uppercase text-black shrink-0"
              >
                <Download className="h-4 w-4" />
                <span>{exportingCsv ? "Exporting..." : "Export Attendee CSV"}</span>
              </button>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 space-y-1.5">
                <p className="text-[11px] font-mono uppercase tracking-wider text-white/55">
                  Gross Ticket Sales
                </p>
                <p className="text-2xl font-black tracking-tight">
                  {formatNairaFromMinor(analytics.grossSalesMinor)}
                </p>
                <p className="text-[11px] text-white/45">Total processed revenue</p>
              </div>

              <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 space-y-1.5">
                <p className="text-[11px] font-mono uppercase tracking-wider text-amber-300/90">
                  Slotty Platform Fees
                </p>
                <p className="text-2xl font-black tracking-tight text-amber-300">
                  {formatNairaFromMinor(analytics.feesMinor)}
                </p>
                <p className="text-[11px] text-white/45">Actual fees deducted per order</p>
              </div>

              <div className="rounded-2xl border border-[#9ee04a]/35 bg-[#0f0f0f] p-5 space-y-1.5">
                <p className="text-[11px] font-mono uppercase tracking-wider text-[#9ee04a]">
                  Net Host Settlement
                </p>
                <p className="text-2xl font-black tracking-tight text-[#9ee04a]">
                  {formatNairaFromMinor(analytics.netSettlementMinor)}
                </p>
                <p className="text-[11px] text-white/45">Direct NIBSS payout balance</p>
              </div>
            </div>

            {/* Tier Breakdown */}
            <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-6 space-y-5">
              <h3 className="text-base font-extrabold">Ticket Tier Breakdown</h3>

              {analytics.tiers.length === 0 ? (
                <p className="text-xs font-mono text-white/50">
                  No per-tier breakdown returned for this event yet.
                </p>
              ) : (
                <div className="space-y-4">
                  {analytics.tiers.map((tier) => {
                    const pct =
                      tier.capacity > 0
                        ? Math.min(100, Math.round((tier.sold / tier.capacity) * 100))
                        : 0;
                    return (
                      <div key={tier.id} className="space-y-2">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <div>
                            <p className="text-sm font-bold">{tier.name}</p>
                            <p className="text-xs font-mono text-white/55">
                              {tier.priceMinor === 0
                                ? "Free"
                                : formatNairaFromMinor(tier.priceMinor)}{" "}
                              • Sold: {tier.sold.toLocaleString("en-NG")}
                              {tier.capacity > 0
                                ? ` / ${tier.capacity.toLocaleString("en-NG")} (${pct}%)`
                                : ""}
                            </p>
                          </div>
                          <div className="text-right font-mono">
                            <p className="text-sm font-extrabold">
                              {formatNairaFromMinor(tier.grossMinor)}
                            </p>
                            {tier.netMinor !== null && (
                              <p className="text-[11px] text-[#9ee04a]">
                                Net: {formatNairaFromMinor(tier.netMinor)}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#9ee04a] transition-all"
                            style={{ width: `${tier.capacity > 0 ? pct : 0}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}