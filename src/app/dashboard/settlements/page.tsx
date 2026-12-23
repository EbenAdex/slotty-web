"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  Landmark,
  Loader2,
  Ticket,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api-client";
import { formatNairaFromMinor } from "@/types/api";

interface HostEventRow {
  id: string;
  title: string;
  slug?: string;
  status?: string;
  ticketsSold: number;
  totalCapacity: number;
  grossMinor: number | null;
  netMinor: number | null;
}

interface BankSummary {
  bankName?: string;
  accountName?: string;
  accountNumberLast4?: string;
  subaccountCode?: string | null;
}

function asObj(v: unknown): Record<string, unknown> | null {
  return v && typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : null;
}

function toNum(v: unknown, fallback = 0): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function toList(v: unknown, keys: string[]): unknown[] {
  if (Array.isArray(v)) return v;
  const o = asObj(v);
  if (!o) return [];
  for (const k of keys) {
    if (Array.isArray(o[k])) return o[k] as unknown[];
  }
  return [];
}

export default function HostEarningsPage() {
  const [events, setEvents] = useState<HostEventRow[]>([]);
  const [totalTicketsSold, setTotalTicketsSold] = useState(0);
  const [totalGrossMinor, setTotalGrossMinor] = useState(0);
  const [totalNetMinor, setTotalNetMinor] = useState(0);
  const [bank, setBank] = useState<BankSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    Promise.all([
      apiRequest<unknown>("/api/v1/host/dashboard").catch(() => null),
      apiRequest<unknown>("/api/v1/host/events").catch((err) => {
        throw err;
      }),
      apiRequest<unknown>("/api/v1/host/payouts/balance").catch(() => null),
      apiRequest<unknown>("/api/v1/hosts/me").catch(() => null),
    ])
      .then(([dashRes, eventsRes, balanceRes, meRes]) => {
        if (!active) return;

        const dash = asObj(dashRes) || {};
        const bal = asObj(balanceRes) || {};
        const me = asObj(meRes) || {};
        const bankObj = asObj(me.bankDetails);

        const parsedEvents: HostEventRow[] = toList(eventsRes, ["items", "events"])
          .map((item): HostEventRow | null => {
            const e = asObj(item);
            if (!e || !e.id) return null;
            const rawGross = e.grossSalesMinor ?? e.grossRevenueMinor ?? e.revenueMinor;
            const rawNet = e.netSalesMinor ?? e.netRevenueMinor ?? e.netSettlementMinor;
            return {
              id: String(e.id),
              title: String(e.title ?? "Untitled Event"),
              ...(typeof e.slug === "string" ? { slug: e.slug } : {}),
              ...(typeof e.status === "string" ? { status: e.status } : {}),
              ticketsSold: Math.round(toNum(e.ticketsSold ?? e.sold, 0)),
              totalCapacity: Math.round(toNum(e.totalCapacity ?? e.capacity, 0)),
              grossMinor:
                rawGross !== undefined && rawGross !== null ? Math.round(toNum(rawGross, 0)) : null,
              netMinor:
                rawNet !== undefined && rawNet !== null ? Math.round(toNum(rawNet, 0)) : null,
            };
          })
          .filter((x): x is HostEventRow => x !== null);
          
        const summedSold = parsedEvents.reduce((acc, ev) => acc + ev.ticketsSold, 0);
        const summedGross = parsedEvents.reduce((acc, ev) => acc + (ev.grossMinor ?? 0), 0);
        const summedNet = parsedEvents.reduce((acc, ev) => acc + (ev.netMinor ?? 0), 0);

        setEvents(parsedEvents);
        setTotalTicketsSold(
          Math.round(toNum(dash.ticketsSold ?? dash.totalTicketsSold, summedSold))
        );
        setTotalGrossMinor(
          Math.round(
            toNum(
              dash.grossSalesMinor ?? dash.grossRevenueMinor ?? bal.totalGrossMinor,
              summedGross
            )
          )
        );
        setTotalNetMinor(
          Math.round(
            toNum(
              bal.totalNetRevenueMinor ??
                bal.totalNetMinor ??
                bal.totalEarnedMinor ??
                dash.netSalesMinor ??
                dash.netRevenueMinor,
              summedNet || summedGross
            )
          )
        );

        if (bankObj && (bankObj.bankName || bankObj.accountNumberLast4)) {
          setBank({
            bankName: typeof bankObj.bankName === "string" ? bankObj.bankName : undefined,
            accountName: typeof bankObj.accountName === "string" ? bankObj.accountName : undefined,
            accountNumberLast4:
              typeof bankObj.accountNumberLast4 === "string"
                ? bankObj.accountNumberLast4
                : undefined,
            subaccountCode:
              typeof bankObj.subaccountCode === "string" ? bankObj.subaccountCode : null,
          });
        } else {
          setBank(null);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : "Could not load your earnings.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="min-h-screen bg-[#070707] text-white py-10 px-4">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="space-y-2">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 text-xs font-mono text-white/60 hover:text-[#9ee04a]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Host Dashboard</span>
          </Link>

          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
                Earnings &amp; Ticket Sales
              </h1>
              <p className="text-xs sm:text-sm text-white/60 mt-1">
                Live revenue and ticket totals across all your events. Settlements are processed automatically by Paystack.
              </p>
            </div>
            <Link
              href="/dashboard/analytics"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 hover:border-[#9ee04a] px-4 py-2 text-xs font-mono font-bold uppercase"
            >
              <span>Per-Event Breakdown</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs font-mono text-rose-300 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="py-16 flex items-center justify-center gap-2 text-xs font-mono text-white/60">
            <Loader2 className="h-5 w-5 animate-spin text-[#9ee04a]" />
            <span>Loading earnings...</span>
          </div>
        ) : (
          <>
            {/* Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-2xl border border-[#9ee04a]/35 bg-[#0f0f0f] p-5 space-y-1.5">
                <p className="text-[11px] font-mono uppercase tracking-wider text-[#9ee04a] flex items-center gap-1.5">
                  <Wallet className="h-3.5 w-3.5" />
                  <span>Total Earned (Net)</span>
                </p>
                <p className="text-3xl font-black tracking-tight text-[#9ee04a]">
                  {formatNairaFromMinor(totalNetMinor)}
                </p>
                <p className="text-[11px] text-white/45">Your share settled via Paystack</p>
              </div>

              <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 space-y-1.5">
                <p className="text-[11px] font-mono uppercase tracking-wider text-white/55 flex items-center gap-1.5">
                  <TrendingUp className="h-3.5 w-3.5" />
                  <span>Gross Ticket Sales</span>
                </p>
                <p className="text-3xl font-black tracking-tight">
                  {formatNairaFromMinor(totalGrossMinor)}
                </p>
                <p className="text-[11px] text-white/45">Before platform/gateway fees</p>
              </div>

              <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 space-y-1.5">
                <p className="text-[11px] font-mono uppercase tracking-wider text-white/55 flex items-center gap-1.5">
                  <Ticket className="h-3.5 w-3.5" />
                  <span>Tickets Sold</span>
                </p>
                <p className="text-3xl font-black tracking-tight">
                  {totalTicketsSold.toLocaleString("en-NG")}
                </p>
                <p className="text-[11px] text-white/45">
                  Across {events.length} event{events.length === 1 ? "" : "s"}
                </p>
              </div>
            </div>

            {/* Connected Settlement Account (Read-Only) */}
            <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Landmark className="h-5 w-5 text-[#9ee04a] mt-0.5 shrink-0" />
                <div className="space-y-0.5">
                  <p className="text-xs font-mono uppercase tracking-wider text-white/55">
                    Paystack Settlement Account
                  </p>
                  {bank ? (
                    <>
                      <p className="text-sm font-bold">
                        {bank.bankName || "Connected Bank"}
                        {bank.accountNumberLast4 ? ` • •••• ${bank.accountNumberLast4}` : ""}
                      </p>
                      <p className="text-xs text-white/60 flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#9ee04a]" />
                        <span>
                          {bank.accountName ? `${bank.accountName} — ` : ""}
                          {bank.subaccountCode ? "Auto-settlement active" : "Saved on file"}
                        </span>
                      </p>
                    </>
                  ) : (
                    <p className="text-xs text-white/60">
                      No bank account linked yet. Add one in your Host Dashboard so Paystack can settle your ticket revenue.
                    </p>
                  )}
                </div>
              </div>

              <Link
                href="/dashboard"
                className="inline-flex justify-center rounded-xl border border-white/15 bg-white/5 hover:border-[#9ee04a] px-4 py-2 text-xs font-mono font-bold uppercase shrink-0"
              >
                {bank ? "Manage in Dashboard" : "Link Bank Account"}
              </Link>
            </div>

            {/* Sales by Event */}
            <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-6 space-y-4">
              <h2 className="text-base font-extrabold">Sales by Event</h2>

              {events.length === 0 ? (
                <p className="text-xs font-mono text-white/50">
                  No events yet. Once you publish an event and sell tickets, earnings appear here automatically.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-white/10 text-[11px] font-mono uppercase text-white/50">
                        <th className="pb-3 pr-4">Event</th>
                        <th className="pb-3 pr-4">Status</th>
                        <th className="pb-3 pr-4 text-right">Tickets Sold</th>
                        <th className="pb-3 text-right">Earned</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {events.map((ev) => (
                        <tr key={ev.id}>
                          <td className="py-3.5 pr-4 font-bold">{ev.title}</td>
                          <td className="py-3.5 pr-4 text-xs font-mono uppercase text-white/55">
                            {ev.status || "—"}
                          </td>
                          <td className="py-3.5 pr-4 text-right font-mono">
                            {ev.ticketsSold.toLocaleString("en-NG")}
                            {ev.totalCapacity > 0
                              ? ` / ${ev.totalCapacity.toLocaleString("en-NG")}`
                              : ""}
                          </td>
                          <td className="py-3.5 text-right font-mono font-extrabold text-[#9ee04a]">
                            {ev.netMinor !== null
                              ? formatNairaFromMinor(ev.netMinor)
                              : ev.grossMinor !== null
                              ? formatNairaFromMinor(ev.grossMinor)
                              : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}