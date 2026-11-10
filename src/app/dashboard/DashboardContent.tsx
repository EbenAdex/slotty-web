"use client";

import { useAuth } from "@/components/shared/AuthProvider";
import { formatCurrency } from "@/lib/utils";

export default function DashboardContent() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-slate-950 text-white p-6 max-w-6xl mx-auto space-y-6">
      <div className="border-b border-stone-800 pb-4">
        <h1 className="text-2xl font-bold font-serif">Host Dashboard</h1>
        <p className="text-xs font-mono text-stone-400">
          Welcome back, {user?.fullName || "Organizer"}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-stone-900 border border-stone-800 p-5 rounded-2xl">
          <span className="text-[10px] font-mono text-stone-400 uppercase font-bold block">Gross Sales</span>
          <span className="text-2xl font-black font-mono text-emerald-400">{formatCurrency(43250000)}</span>
        </div>
        <div className="bg-stone-900 border border-stone-800 p-5 rounded-2xl">
          <span className="text-[10px] font-mono text-stone-400 uppercase font-bold block">Tickets Sold</span>
          <span className="text-2xl font-black font-mono text-white">3,450 / 5,000</span>
        </div>
        <div className="bg-stone-900 border border-stone-800 p-5 rounded-2xl">
          <span className="text-[10px] font-mono text-stone-400 uppercase font-bold block">Platform Fee Rate</span>
          <span className="text-2xl font-black font-mono text-stone-300">0.5% + ₦50</span>
        </div>
      </div>
    </div>
  );
}