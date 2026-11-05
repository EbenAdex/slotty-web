import { DollarSign, Ticket, Users, TrendingUp } from "lucide-react";
import { formatCurrency } from "@/lib/utils";

interface HostMetricsProps {
  metrics: {
    totalRevenue: number;
    netEarnings: number;
    totalSold: number;
    totalCapacity: number;
    averageOccupancy: number;
    activeEventsCount: number;
  };
}

export function HostMetrics({ metrics }: HostMetricsProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {/* Gross Revenue */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-500">Gross Ticket Sales</span>
          <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600">
            <DollarSign className="h-4 w-4" />
          </div>
        </div>
        <div>
          <p className="text-2xl font-extrabold text-slate-900">
            {formatCurrency(metrics.totalRevenue)}
          </p>
          <p className="text-[11px] font-medium text-emerald-600 mt-1">
            Est. Net Payout: {formatCurrency(metrics.netEarnings)}
          </p>
        </div>
      </div>

      {/* Tickets Sold */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-500">Total Tickets Issued</span>
          <div className="p-2 rounded-xl bg-blue-50 text-blue-600">
            <Ticket className="h-4 w-4" />
          </div>
        </div>
        <div>
          <p className="text-2xl font-extrabold text-slate-900">
            {metrics.totalSold.toLocaleString()}
          </p>
          <p className="text-[11px] font-medium text-slate-500 mt-1">
            Across {metrics.activeEventsCount} published events
          </p>
        </div>
      </div>

      {/* Venue Occupancy Rate */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-500">Average Capacity Filled</span>
          <div className="p-2 rounded-xl bg-purple-50 text-purple-600">
            <TrendingUp className="h-4 w-4" />
          </div>
        </div>
        <div>
          <p className="text-2xl font-extrabold text-slate-900">
            {metrics.averageOccupancy}%
          </p>
          <div className="w-full bg-slate-100 rounded-full h-1.5 mt-2">
            <div
              className="bg-purple-600 h-1.5 rounded-full transition-all"
              style={{ width: `${Math.min(metrics.averageOccupancy, 100)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Total Capacity Limit */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-500">Total Venue Spots</span>
          <div className="p-2 rounded-xl bg-amber-50 text-amber-600">
            <Users className="h-4 w-4" />
          </div>
        </div>
        <div>
          <p className="text-2xl font-extrabold text-slate-900">
            {metrics.totalCapacity.toLocaleString()}
          </p>
          <p className="text-[11px] font-medium text-slate-500 mt-1">
            Hard capacity lock active
          </p>
        </div>
      </div>
    </div>
  );
}