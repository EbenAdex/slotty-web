"use client";

import { useEffect, useState } from "react";
import { ShieldCheck, Lock, Users, Activity, Loader2 } from "lucide-react";
import { CapacityApprovalQueue } from "@/components/admin/CapacityApprovalQueue";
import { CapacityRequest } from "@/lib/expansionsStore";

export default function AdminPage() {
  const [requests, setRequests] = useState<CapacityRequest[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetch("/api/v1/admin/expansions")
      .then((res) => res.json())
      .then((data) => {
        if (data.success) setRequests(data.data);
      })
      .finally(() => setIsLoading(false));
  }, []);

  if (isLoading) {
    return (
      <div className="py-20 text-center space-y-3">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-600 mx-auto" />
        <p className="text-xs text-slate-500">Loading Slotty Admin Compliance Console...</p>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-8 py-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-6 w-6 text-emerald-600" />
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
              Admin Compliance & Safety Portal
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-600">
            Enforce capacity limits, review expansion requests, and oversee NDPA user counter metrics.
          </p>
        </div>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Active Capacity Locks</span>
            <Lock className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900">Enforced</p>
          <p className="text-[11px] text-slate-500">Auto-blocked ticket overselling</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">NDPA Data Compliance</span>
            <Users className="h-4 w-4 text-blue-600" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900">100% Verified</p>
          <p className="text-[11px] text-slate-500">Unique login/purchase counter active</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Pending Review</span>
            <Activity className="h-4 w-4 text-amber-600" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900">
            {requests.filter((r) => r.status === "PENDING").length} Requests
          </p>
          <p className="text-[11px] text-slate-500">Capacity expansion queue</p>
        </div>
      </div>

      {/* Approval Queue */}
      <CapacityApprovalQueue initialRequests={requests} />
    </div>
  );
}