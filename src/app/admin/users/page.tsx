"use client";

import React, { useState, useMemo } from "react";
import {
  Users,
  Eye,
  Ban,
  CheckCircle2,
  Ticket,
  ShoppingBag,
  ShieldAlert,
} from "lucide-react";
import { formatNairaFromMinor } from "@/types/api";
import { useAdminConsole } from "@/components/admin/AdminContext";
import { maskEmail, maskPhone } from "@/components/admin/admin-types";
import { DetailDrawer } from "@/components/admin/AdminModals";
import { MockTag, StatusBadge, TicketCard } from "@/components/admin/TicketCard";

type JoinSource = "DIRECT_SIGNUP" | "TICKET_PURCHASE" | "HOST_SIGNUP";

interface AdminUserRecord {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  joinSource: JoinSource;
  status: "ACTIVE" | "SUSPENDED";
  joinedAt: string;
  ticketsCount: number;
  ordersCount: number;
  totalSpentMinor: number;
  recentOrders: Array<{
    reference: string;
    eventTitle: string;
    amountMinor: number;
    status: string;
    date: string;
  }>;
}

const SIMULATED_USERS: AdminUserRecord[] = [
  {
    id: "usr-101",
    fullName: "Chidinma Okafor",
    email: "chidinma.okafor@example.ng",
    phone: "+2348031122334",
    joinSource: "TICKET_PURCHASE",
    status: "ACTIVE",
    joinedAt: "2026-11-18T14:20:00Z",
    ticketsCount: 4,
    ordersCount: 2,
    totalSpentMinor: 1850000,
    recentOrders: [
      {
        reference: "SLT-ORD-9921",
        eventTitle: "Lagos Alté Night Live",
        amountMinor: 1200000,
        status: "PAID",
        date: "2026-11-28",
      },
      {
        reference: "SLT-ORD-9810",
        eventTitle: "Mainland Comedy Jam",
        amountMinor: 650000,
        status: "PAID",
        date: "2026-11-18",
      },
    ],
  },
  {
    id: "usr-102",
    fullName: "Tunde Bakare",
    email: "tunde.bakare@eventsng.com",
    phone: "+2348095544332",
    joinSource: "HOST_SIGNUP",
    status: "ACTIVE",
    joinedAt: "2026-11-10T09:15:00Z",
    ticketsCount: 1,
    ordersCount: 1,
    totalSpentMinor: 500000,
    recentOrders: [
      {
        reference: "SLT-ORD-9402",
        eventTitle: "Tech Founders Mixer",
        amountMinor: 500000,
        status: "PAID",
        date: "2026-11-12",
      },
    ],
  },
  {
    id: "usr-103",
    fullName: "Zainab Musa",
    email: "zainab.musa@abujamail.ng",
    phone: "+2347069988776",
    joinSource: "DIRECT_SIGNUP",
    status: "SUSPENDED",
    joinedAt: "2026-10-29T18:45:00Z",
    ticketsCount: 2,
    ordersCount: 2,
    totalSpentMinor: 900000,
    recentOrders: [
      {
        reference: "SLT-ORD-9115",
        eventTitle: "Abuja Rooftop Sessions",
        amountMinor: 900000,
        status: "DISPUTED",
        date: "2026-11-02",
      },
    ],
  },
];

const JOIN_SOURCE_LABELS: Record<JoinSource, string> = {
  DIRECT_SIGNUP: "Sign-Up",
  TICKET_PURCHASE: "Ticket Purchase",
  HOST_SIGNUP: "Host Sign-Up",
};

export default function AdminUsersPage() {
  const {
    searchQuery,
    loadingData,
    openActionModal,
    recordAudit,
    notifySuccess,
  } = useAdminConsole();

  const [users, setUsers] = useState<AdminUserRecord[]>(SIMULATED_USERS);
  const [localSearch, setLocalSearch] = useState("");
  const [sourceFilter, setSourceFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [selectedUser, setSelectedUser] = useState<AdminUserRecord | null>(null);

  const filteredUsers = useMemo(() => {
    const q = (localSearch || searchQuery).trim().toLowerCase();
    return users.filter((u) => {
      if (sourceFilter !== "ALL" && u.joinSource !== sourceFilter) return false;
      if (statusFilter !== "ALL" && u.status !== statusFilter) return false;
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q)
      );
    });
  }, [users, localSearch, searchQuery, sourceFilter, statusFilter]);

  const handleInspectFullProfile = (user: AdminUserRecord) => {
    // NDPA 2023 compliance: every unmasked PII profile view is written to the immutable audit log
    recordAudit({
      action: "USER_FULL_PROFILE_OPENED",
      entityType: "USER",
      entityId: user.id,
      entityLabel: `${user.fullName} (${maskEmail(user.email)})`,
      beforeValue: "Masked List View",
      afterValue: "Full Profile Viewed",
      note: "Admin opened full user profile, unmasked contact details, and order history",
    });
    setSelectedUser(user);
  };

  const handleToggleSuspend = (user: AdminUserRecord) => {
    const isSuspended = user.status === "SUSPENDED";
    const nextStatus: "ACTIVE" | "SUSPENDED" = isSuspended ? "ACTIVE" : "SUSPENDED";

    openActionModal({
      title: `${isSuspended ? "Reactivate" : "Suspend"} User Account • ${maskEmail(user.email)}`,
      description: isSuspended
        ? "Restores sign-in, ticket wallet access, and checkout privileges."
        : "Suspending blocks login and new ticket purchases for this user account.",
      confirmLabel: isSuspended ? "Reactivate Account" : "Suspend Account",
      tone: isSuspended ? "approve" : "danger",
      requireNote: true,
      requireRiskConfirmation: !isSuspended,
      riskConfirmationText: `Confirm account suspension for ${user.fullName} (${maskEmail(
        user.email
      )}).`,
      onConfirm: async (note) => {
        setUsers((prev) =>
          prev.map((item) => (item.id === user.id ? { ...item, status: nextStatus } : item))
        );
        if (selectedUser?.id === user.id) {
          setSelectedUser({ ...user, status: nextStatus });
        }
        recordAudit({
          action: isSuspended ? "USER_REACTIVATED" : "USER_SUSPENDED",
          entityType: "USER",
          entityId: user.id,
          entityLabel: `${user.fullName} (${maskEmail(user.email)})`,
          beforeValue: user.status,
          afterValue: nextStatus,
          note,
        });
        notifySuccess(
          `User ${maskEmail(user.email)} is now ${nextStatus} (awaiting backend admin-users endpoint).`
        );
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-[#9ee04a]">
            Attendee &amp; Account Directory
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <h1 className="font-mono text-2xl font-black uppercase">
              Users ({filteredUsers.length})
            </h1>
            <MockTag label="Admin Users Endpoint Needed" />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 font-mono text-xs">
          {["ALL", "DIRECT_SIGNUP", "TICKET_PURCHASE", "HOST_SIGNUP"].map((src) => (
            <button
              key={src}
              type="button"
              onClick={() => setSourceFilter(src)}
              className={`min-h-[44px] rounded-xl px-3 py-2 font-bold uppercase transition-colors ${
                sourceFilter === src
                  ? "bg-[#9ee04a] text-black"
                  : "border border-white/15 bg-white/5 text-white/75 hover:text-white"
              }`}
            >
              {src === "ALL" ? "All Sources" : JOIN_SOURCE_LABELS[src as JoinSource]}
            </button>
          ))}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-white/15 bg-[#0f0f0f] p-4 sm:flex-row sm:items-center">
        <div className="flex-1">
          <label htmlFor="admin-users-search" className="sr-only">
            Search users by name, email, or user ID
          </label>
          <input
            id="admin-users-search"
            type="search"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Search by name, email, or user ID..."
            className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#161616] px-3.5 text-base text-white placeholder:text-white/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9ee04a]"
          />
        </div>

        <div className="flex items-center gap-2 font-mono text-xs">
          <label htmlFor="admin-users-status" className="text-white/60">
            Status:
          </label>
          <select
            id="admin-users-status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="min-h-[44px] rounded-xl border border-white/15 bg-[#161616] px-3 text-base text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9ee04a]"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="SUSPENDED">Suspended</option>
          </select>
        </div>
      </div>

      {/* Privacy Notice */}
      <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 font-mono text-xs text-amber-200">
        <ShieldAlert className="h-4 w-4 shrink-0" />
        <span>
          Emails and phone numbers are masked by default. Opening a full profile records an
          NDPA audit trail entry.
        </span>
      </div>

      {/* Desktop Table & Mobile Stacked Cards */}
      {loadingData && users.length === 0 ? (
        <TicketCard variant="dark" perforated={false}>
          <p className="font-mono text-xs text-white/60">Loading user directory...</p>
        </TicketCard>
      ) : filteredUsers.length === 0 ? (
        <TicketCard variant="dark" perforated={false}>
          <p className="font-mono text-xs text-white/60">No user accounts match your search.</p>
        </TicketCard>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden overflow-x-auto rounded-2xl border border-white/15 bg-[#0f0f0f] md:block">
            <table className="w-full text-left font-mono text-xs">
              <thead>
                <tr className="border-b border-white/15 text-[11px] uppercase text-white/55">
                  <th scope="col" className="px-4 py-3.5">
                    User &amp; Masked Contact
                  </th>
                  <th scope="col" className="px-4 py-3.5">
                    Joined Via
                  </th>
                  <th scope="col" className="px-4 py-3.5">
                    Tickets / Orders
                  </th>
                  <th scope="col" className="px-4 py-3.5">
                    Status
                  </th>
                  <th scope="col" className="px-4 py-3.5 text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {filteredUsers.map((u) => (
                  <tr key={u.id} className="hover:bg-white/[0.03]">
                    <td className="px-4 py-3.5">
                      <p className="font-bold text-white">{u.fullName}</p>
                      <p className="text-[11px] text-white/60">
                        {maskEmail(u.email)} • {maskPhone(u.phone)}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={JOIN_SOURCE_LABELS[u.joinSource]} tone="neutral" />
                    </td>
                    <td className="px-4 py-3.5 text-white/80">
                      {u.ticketsCount} tickets / {u.ordersCount} orders
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={u.status} />
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => handleInspectFullProfile(u)}
                          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-3 py-2 font-bold uppercase text-white hover:border-[#9ee04a] hover:text-[#9ee04a]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Full Profile</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleSuspend(u)}
                          className={`min-h-[44px] inline-flex items-center gap-1.5 rounded-xl px-3 py-2 font-bold uppercase ${
                            u.status === "SUSPENDED"
                              ? "bg-[#9ee04a] text-black"
                              : "border border-rose-500/40 bg-rose-500/10 text-rose-300"
                          }`}
                        >
                          {u.status === "SUSPENDED" ? (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>Reactivate</span>
                            </>
                          ) : (
                            <>
                              <Ban className="h-3.5 w-3.5" />
                              <span>Suspend</span>
                            </>
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Stacked Cards */}
          <div className="space-y-3 md:hidden">
            {filteredUsers.map((u) => (
              <TicketCard key={u.id} variant="dark">
                <div className="space-y-3 font-mono text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <StatusBadge status={u.status} />
                    <StatusBadge status={JOIN_SOURCE_LABELS[u.joinSource]} tone="neutral" />
                  </div>
                  <div>
                    <h2 className="text-sm font-extrabold text-white">{u.fullName}</h2>
                    <p className="text-[11px] text-white/60">
                      {maskEmail(u.email)} • {maskPhone(u.phone)}
                    </p>
                  </div>
                  <p className="text-[11px] text-white/75">
                    {u.ticketsCount} tickets • {u.ordersCount} orders (
                    {formatNairaFromMinor(u.totalSpentMinor)})
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleInspectFullProfile(u)}
                      className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-3 py-2 font-bold uppercase text-white"
                    >
                      <Eye className="h-4 w-4" />
                      <span>Full Profile</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleSuspend(u)}
                      className={`min-h-[44px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 font-bold uppercase ${
                        u.status === "SUSPENDED"
                          ? "bg-[#9ee04a] text-black"
                          : "border border-rose-500/40 bg-rose-500/10 text-rose-300"
                      }`}
                    >
                      <span>{u.status === "SUSPENDED" ? "Reactivate" : "Suspend"}</span>
                    </button>
                  </div>
                </div>
              </TicketCard>
            ))}
          </div>
        </>
      )}

      {/* Full Profile Detail Side Drawer (Audit Logged on Open) */}
      <DetailDrawer
        open={Boolean(selectedUser)}
        title={selectedUser?.fullName || "User Profile"}
        subtitle="Audit-Logged Full Account View"
        onClose={() => setSelectedUser(null)}
      >
        {selectedUser && (
          <div className="space-y-5 font-mono text-xs">
            <div className="rounded-xl border border-white/15 bg-[#141414] p-4 space-y-2">
              <div className="flex justify-between">
                <span className="text-white/50">User ID</span>
                <span className="text-white">{selectedUser.id}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/50">Full Email</span>
                <strong className="text-[#9ee04a]">{selectedUser.email}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-white/50">Phone Number</span>
                <span className="text-white">{selectedUser.phone}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/50">Acquisition Source</span>
                <span>{JOIN_SOURCE_LABELS[selectedUser.joinSource]}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/50">Account Status</span>
                <StatusBadge status={selectedUser.status} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-white/15 bg-[#141414] p-3.5">
                <div className="flex items-center gap-1.5 text-white/55">
                  <Ticket className="h-3.5 w-3.5 text-[#9ee04a]" />
                  <span>Tickets Owned</span>
                </div>
                <p className="mt-1 text-xl font-black text-white">{selectedUser.ticketsCount}</p>
              </div>
              <div className="rounded-xl border border-white/15 bg-[#141414] p-3.5">
                <div className="flex items-center gap-1.5 text-white/55">
                  <ShoppingBag className="h-3.5 w-3.5 text-[#9ee04a]" />
                  <span>Total Orders</span>
                </div>
                <p className="mt-1 text-xl font-black text-white">{selectedUser.ordersCount}</p>
              </div>
            </div>

            <div className="space-y-2">
              <p className="font-bold uppercase text-[#9ee04a]">Order &amp; Ticket History</p>
              {selectedUser.recentOrders.map((ord) => (
                <div
                  key={ord.reference}
                  className="rounded-xl border border-white/10 bg-[#151515] p-3.5 space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white">{ord.reference}</span>
                    <StatusBadge status={ord.status} />
                  </div>
                  <p className="text-white/75">{ord.eventTitle}</p>
                  <p className="text-[11px] text-white/55">
                    {formatNairaFromMinor(ord.amountMinor)} • {ord.date}
                  </p>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => handleToggleSuspend(selectedUser)}
              className={`min-h-[44px] w-full rounded-xl py-3 font-extrabold uppercase ${
                selectedUser.status === "SUSPENDED"
                  ? "bg-[#9ee04a] text-black"
                  : "bg-rose-600 text-white"
              }`}
            >
              <Users className="mr-1.5 inline h-4 w-4" />
              {selectedUser.status === "SUSPENDED"
                ? "Reactivate User Account"
                : "Suspend User Account"}
            </button>
          </div>
        )}
      </DetailDrawer>
    </div>
  );
}