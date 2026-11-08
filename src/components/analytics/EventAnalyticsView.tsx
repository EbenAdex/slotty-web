"use client";

import { useState } from "react";
import { BarChart3, Download, TrendingUp, DollarSign, Users, PieChart, FileSpreadsheet, CheckCircle2, Loader2 } from "lucide-react";
import { EventAnalyticsData, AttendeeRecord } from "@/services/analytics";
import { formatCurrency, formatDate } from "@/lib/utils";

interface EventAnalyticsViewProps {
  analytics: EventAnalyticsData;
  attendees: AttendeeRecord[];
}

export function EventAnalyticsView({ analytics, attendees }: EventAnalyticsViewProps) {
  const [isExporting, setIsExporting] = useState(false);

  const handleExportCSV = () => {
    setIsExporting(true);
    try {
      const headers = ["Order Ref", "Full Name", "Email", "Phone", "Ticket Tier", "Price (NGN)", "Purchase Date", "Status", "Check-in Time"];
      const rows = attendees.map((a) => [
        a.orderReference,
        `"${a.fullName}"`,
        a.email,
        a.phone,
        `"${a.tierName}"`,
        a.ticketPrice,
        a.purchaseDate,
        a.status,
        a.checkInTime || "N/A",
      ]);

      const csvContent = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `Slotty_Attendees_${analytics.eventId}_${Date.now()}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Top Header Banner & CSV Export Button */}
      <div className="bg-slate-900 text-white p-6 sm:p-8 rounded-3xl shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-400 px-3 py-1 rounded-full border border-emerald-500/30">
            Real-Time Event Intelligence
          </span>
          <h2 className="text-2xl font-black text-white tracking-tight mt-1">{analytics.eventTitle}</h2>
          <p className="text-xs text-slate-400">
            Overall Occupancy: {analytics.occupancyPercentage}% ({analytics.totalTicketsSold.toLocaleString()} / {analytics.totalCapacity.toLocaleString()} tickets sold)
          </p>
        </div>

        <button
          onClick={handleExportCSV}
          disabled={isExporting}
          className="inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-3.5 px-6 rounded-xl text-xs transition-colors shadow-lg self-start sm:self-auto"
        >
          {isExporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />}
          <span>Export Attendee Manifest (CSV)</span>
        </button>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-2">
          <div className="flex justify-between items-center text-slate-500 text-xs font-semibold">
            <span>Gross Ticket Sales</span>
            <DollarSign className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-black text-slate-900">{formatCurrency(analytics.totalGrossRevenue)}</p>
          <p className="text-[10px] text-slate-400">Total processed revenue</p>
        </div>

        <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-2">
          <div className="flex justify-between items-center text-slate-500 text-xs font-semibold">
            <span>Slotty Fees (0.5% + ₦50)</span>
            <PieChart className="h-4 w-4 text-amber-500" />
          </div>
          <p className="text-2xl font-black text-amber-600">{formatCurrency(analytics.totalSlottyFees)}</p>
          <p className="text-[10px] text-slate-400">Transparent platform fee</p>
        </div>

        <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-2">
          <div className="flex justify-between items-center text-slate-500 text-xs font-semibold">
            <span>Net Host Settlement</span>
            <TrendingUp className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-black text-emerald-600">{formatCurrency(analytics.totalNetPayout)}</p>
          <p className="text-[10px] text-slate-400">NIBSS direct account payout</p>
        </div>
      </div>

      {/* Ticket Tier Revenue Breakdown */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm space-y-0">
        <div className="p-5 border-b border-slate-100">
          <h3 className="font-bold text-slate-900 text-base">Ticket Tier Financial Breakdown</h3>
        </div>

        <div className="divide-y divide-slate-100">
          {analytics.tierBreakdown.map((tier) => {
            const soldPercent = Math.round((tier.soldCount / tier.totalQuantity) * 100);

            return (
              <div key={tier.tierId} className="p-5 space-y-3 hover:bg-slate-50/50 transition-colors">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div>
                    <h4 className="font-bold text-slate-900 text-sm">{tier.tierName}</h4>
                    <p className="text-slate-500 text-[11px]">
                      Price: {formatCurrency(tier.price)} • Sold: {tier.soldCount} / {tier.totalQuantity} ({soldPercent}%)
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="font-extrabold text-slate-900 text-sm">{formatCurrency(tier.grossRevenue)}</p>
                    <p className="text-[10px] text-slate-400">
                      Net: <strong className="text-emerald-600">{formatCurrency(tier.netRevenue)}</strong>
                    </p>
                  </div>
                </div>

                <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                  <div className="h-full bg-emerald-600 transition-all" style={{ width: `${soldPercent}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Attendee Manifest Table Preview */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <h3 className="font-bold text-slate-900 text-base">Attendee Manifest Preview ({attendees.length})</h3>
          <span className="text-xs text-slate-500 font-semibold">Real-time Check-in Sync</span>
        </div>

        <div className="divide-y divide-slate-100 text-xs">
          {attendees.map((a) => (
            <div key={a.orderReference} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/50">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <strong className="text-slate-900">{a.fullName}</strong>
                  <span className="bg-slate-100 font-mono text-[10px] px-2 py-0.5 rounded-md text-slate-600">{a.orderReference}</span>
                </div>
                <p className="text-slate-500 text-[11px]">{a.email} • {a.phone}</p>
              </div>

              <div className="flex items-center gap-4 text-right">
                <div>
                  <span className="font-bold text-slate-900">{a.tierName}</span>
                  <span className="block text-[10px] text-slate-400">{formatCurrency(a.ticketPrice)}</span>
                </div>
                <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${a.status === "CHECKED_IN" ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-700"}`}>
                  {a.status}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}