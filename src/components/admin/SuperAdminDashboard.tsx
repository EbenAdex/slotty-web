"use client";

import { useState } from "react";
import { Users, ShieldAlert, DollarSign, Activity, Search, ShieldCheck, UserX, UserCheck, Eye, Lock, Sparkles, XCircle } from "lucide-react";
import { RegisteredUser, PlatformMetrics, VibeCheckStatus } from "@/lib/adminStore";
import { formatCurrency, formatDate } from "@/lib/utils";

interface SuperAdminDashboardProps {
  initialMetrics: PlatformMetrics;
  initialUsers: RegisteredUser[];
}

export function SuperAdminDashboard({ initialMetrics, initialUsers }: SuperAdminDashboardProps) {
  const [metrics] = useState<PlatformMetrics>(initialMetrics);
  const [users, setUsers] = useState<RegisteredUser[]>(initialUsers);
  const [searchQuery, setSearchQuery] = useState("");
  const [vibeFilter, setVibeFilter] = useState<"ALL" | "PENDING_REVIEW" | "APPROVED" | "UNSUBMITTED">("ALL");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const filteredUsers = users.filter((u) => {
    const matchesSearch =
      u.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.id.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesFilter = vibeFilter === "ALL" || u.vibeCheckStatus === vibeFilter;
    return matchesSearch && matchesFilter;
  });

  const handleAdminAction = async (userId: string, action: "TOGGLE_SUSPEND" | "APPROVE_VIBE_CHECK" | "REJECT_VIBE_CHECK") => {
    setUpdatingId(userId);
    setFeedback(null);

    try {
      const res = await fetch("/api/v1/admin/overview", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, action }),
      });

      const data = await res.json();
      if (data.success) {
        setUsers((prev) => prev.map((u) => (u.id === userId ? data.data : u)));
        setFeedback(data.message);
      }
    } finally {
      setUpdatingId(null);
    }
  };

  const renderVibeBadge = (status: VibeCheckStatus) => {
    switch (status) {
      case "APPROVED":
        return (
          <span className="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2.5 py-0.5 rounded-full flex items-center gap-1">
            <Sparkles className="h-3 w-3 text-emerald-600" /> Vibe Check Approved
          </span>
        );
      case "PENDING_REVIEW":
        return (
          <span className="bg-amber-100 text-amber-800 text-[10px] font-bold px-2.5 py-0.5 rounded-full flex items-center gap-1 animate-pulse">
            <Activity className="h-3 w-3 text-amber-600" /> Vibe Check Pending Review
          </span>
        );
      case "REJECTED":
        return (
          <span className="bg-rose-100 text-rose-800 text-[10px] font-bold px-2.5 py-0.5 rounded-full">
            Vibe Check Rejected
          </span>
        );
      default:
        return (
          <span className="bg-slate-100 text-slate-500 text-[10px] font-semibold px-2 py-0.5 rounded-full">
            Attendee (No Vibe Check)
          </span>
        );
    }
  };

  return (
    <div className="space-y-8">
      {/* Platform Level KPI Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-900 text-white p-6 rounded-3xl shadow-xl space-y-2 relative overflow-hidden">
          <div className="flex justify-between items-center text-slate-400 text-xs font-semibold">
            <span>Registered Platform Accounts</span>
            <Users className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="text-3xl font-black text-white">{metrics.totalRegisteredUsers.toLocaleString()}</p>
          <p className="text-[10px] text-slate-400">
            Unified Account Model • Unique NDPA sequence assigned
          </p>
        </div>

        <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-2">
          <div className="flex justify-between items-center text-slate-500 text-xs font-semibold">
            <span>Pending Vibe Checks</span>
            <Sparkles className="h-4 w-4 text-amber-500" />
          </div>
          <p className="text-3xl font-black text-amber-600">{metrics.pendingVibeChecksCount}</p>
          <p className="text-[10px] text-slate-400">Users requesting host event verification</p>
        </div>

        <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-2">
          <div className="flex justify-between items-center text-slate-500 text-xs font-semibold">
            <span>Gross Ticket Sales</span>
            <DollarSign className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="text-3xl font-black text-emerald-600">{formatCurrency(metrics.totalGrossSales)}</p>
          <p className="text-[10px] text-slate-400">Slotty Platform Revenue: {formatCurrency(metrics.totalSlottyRevenue)}</p>
        </div>

        <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-2">
          <div className="flex justify-between items-center text-slate-500 text-xs font-semibold">
            <span>NDPA Cookie Visitors</span>
            <Eye className="h-4 w-4 text-purple-600" />
          </div>
          <p className="text-3xl font-black text-slate-900">{metrics.ndpaAnonymousVisitorCount.toLocaleString()}</p>
          <p className="text-[10px] text-slate-400">Anonymous visitor consent banner count</p>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs text-emerald-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-600 flex-shrink-0" />
            <span>{feedback}</span>
          </div>
          <button onClick={() => setFeedback(null)} className="text-slate-400 hover:text-slate-600">
            ×
          </button>
        </div>
      )}

      {/* Directory & Vibe Check Queue */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm space-y-0">
        <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-bold text-slate-900 text-base">User Directory & Host Vibe Check Queue ({filteredUsers.length})</h3>
            <p className="text-xs text-slate-500">
              Review users requesting event creation privileges ("Vibe Check") and manage account safety locks.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search name or email..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 pr-4 py-2 bg-slate-50 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <select
              value={vibeFilter}
              onChange={(e) => setVibeFilter(e.target.value as any)}
              className="px-3 py-2 bg-slate-50 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <option value="ALL">All User Statuses</option>
              <option value="PENDING_REVIEW">Pending Vibe Check</option>
              <option value="APPROVED">Verified Hosts</option>
              <option value="UNSUBMITTED">Attendees Only</option>
            </select>
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {filteredUsers.map((user) => (
            <div
              key={user.id}
              className={`p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors text-xs ${
                user.isSuspended ? "bg-rose-50/40" : user.vibeCheckStatus === "PENDING_REVIEW" ? "bg-amber-50/30" : "hover:bg-slate-50/50"
              }`}
            >
              <div className="flex items-start gap-3">
                <div className="h-10 w-10 rounded-full bg-slate-100 text-slate-700 font-bold text-xs flex items-center justify-center border border-slate-200 flex-shrink-0">
                  #{user.ndpaUserCounterId}
                </div>
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <h4 className="font-bold text-slate-900 text-sm">{user.fullName}</h4>
                    {renderVibeBadge(user.vibeCheckStatus)}
                    {user.isSuspended && (
                      <span className="bg-rose-100 text-rose-800 text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                        <Lock className="h-3 w-3" /> Suspended
                      </span>
                    )}
                  </div>
                  <p className="text-slate-500 text-xs">
                    {user.email} • Registered {formatDate(user.registeredAt)}
                    {user.vibeCheckSubmittedAt && ` • Vibe Check submitted ${formatDate(user.vibeCheckSubmittedAt)}`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 self-end sm:self-auto">
                <div className="text-right mr-2 hidden sm:block">
                  <p className="font-bold text-slate-900">{user.eventsCreated} hosted • {user.ticketsPurchased} bought</p>
                  <p className="text-[10px] text-slate-400">{formatCurrency(user.totalSpent)} total spent</p>
                </div>

                {/* Vibe Check Decision Buttons */}
                {user.vibeCheckStatus === "PENDING_REVIEW" && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleAdminAction(user.id, "APPROVE_VIBE_CHECK")}
                      disabled={updatingId === user.id}
                      className="inline-flex items-center gap-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-3.5 py-1.5 rounded-xl text-xs transition-colors disabled:opacity-50"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      <span>Approve Vibe Check</span>
                    </button>

                    <button
                      onClick={() => handleAdminAction(user.id, "REJECT_VIBE_CHECK")}
                      disabled={updatingId === user.id}
                      className="inline-flex items-center gap-1 bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 font-bold px-3 py-1.5 rounded-xl text-xs transition-colors disabled:opacity-50"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      <span>Reject</span>
                    </button>
                  </div>
                )}

                <button
                  onClick={() => handleAdminAction(user.id, "TOGGLE_SUSPEND")}
                  disabled={updatingId === user.id}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors disabled:opacity-50 ${
                    user.isSuspended
                      ? "bg-slate-900 text-white hover:bg-slate-800"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  <UserX className="h-3.5 w-3.5" />
                  <span>{user.isSuspended ? "Unsuspend" : "Suspend"}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}