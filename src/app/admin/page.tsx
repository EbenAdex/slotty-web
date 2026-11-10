"use client";

import { useEffect, useState } from "react";
import { ShieldCheck, Loader2 } from "lucide-react";
import { SuperAdminDashboard } from "@/components/admin/SuperAdminDashboard";
import { CapacityApprovalQueue } from "@/components/admin/CapacityApprovalQueue";
import { PlatformMetrics, RegisteredUser } from "@/lib/adminStore";


export const dynamic = "force-dynamic";
interface AdminOverviewData {
  metrics: PlatformMetrics;
  users: RegisteredUser[];
}

export default function AdminPage() {
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetch("/api/v1/admin/overview")
      .then((res) => res.json())
      .then((res) => {
        if (res.success) setData(res.data);
      })
      .finally(() => setIsLoading(false));
  }, []);

  if (isLoading) {
    return (
      <div className="py-20 text-center space-y-3">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-600 mx-auto" />
        <p className="text-xs text-slate-500">Loading Super-Admin control suite & system metrics...</p>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-10 py-6 pb-16 px-4">
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-6 w-6 text-emerald-600" />
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Slotty Platform Administration & Safety Portal
          </h1>
        </div>
        <p className="text-xs sm:text-sm text-slate-600">
          Super-Admin master suite for registered user oversight, NDPA compliance tracking, and host capacity expansion approvals.
        </p>
      </div>

      {data && <SuperAdminDashboard initialMetrics={data.metrics} initialUsers={data.users} />}

      {/* Host Capacity Expansion Approval Section */}
      <div className="pt-4 border-t border-slate-200">
        <CapacityApprovalQueue />
      </div>
    </div>
  );
}