"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  UserCheck,
  Calendar,
  ArrowUpRight,
  Users,
  CreditCard,
  Landmark,
  Sliders,
  ShieldCheck,
  LifeBuoy,
  ScrollText,
  Lock,
  Search,
  Bell,
  Menu,
  X,
  RefreshCw,
  KeyRound,
} from "lucide-react";
import { AdminNavItem, StaffRole } from "./admin-types";
import { useAdminConsole } from "./AdminContext";

export const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  {
    id: "overview",
    label: "Overview",
    href: "/admin",
    allowedRoles: ["SUPER_ADMIN", "FINANCE", "SUPPORT", "MODERATOR"],
  },
  {
    id: "hosts",
    label: "Hosts",
    href: "/admin/hosts",
    allowedRoles: ["SUPER_ADMIN", "MODERATOR"],
  },
  {
    id: "director-codes",
    label: "Director Codes",
    href: "/admin/director-codes",
    allowedRoles: ["SUPER_ADMIN"],
  },
  {
    id: "events",
    label: "Events",
    href: "/admin/events",
    allowedRoles: ["SUPER_ADMIN", "MODERATOR"],
  },
  {
    id: "capacity",
    label: "Capacity requests",
    href: "/admin/capacity",
    allowedRoles: ["SUPER_ADMIN", "MODERATOR"],
  },
  {
    id: "users",
    label: "Users",
    href: "/admin/users",
    allowedRoles: ["SUPER_ADMIN", "SUPPORT"],
  },
  {
    id: "orders",
    label: "Orders and refunds",
    href: "/admin/orders",
    allowedRoles: ["SUPER_ADMIN", "FINANCE", "SUPPORT"],
  },
  {
    id: "payouts",
    label: "Payouts",
    href: "/admin/payouts",
    allowedRoles: ["SUPER_ADMIN", "FINANCE"],
  },
  {
    id: "fees",
    label: "Fees and settings",
    href: "/admin/fees",
    allowedRoles: ["SUPER_ADMIN", "FINANCE"],
  },
  {
    id: "privacy",
    label: "Privacy and compliance",
    href: "/admin/privacy",
    allowedRoles: ["SUPER_ADMIN", "SUPPORT"],
  },
  {
    id: "support",
    label: "Support",
    href: "/admin/support",
    allowedRoles: ["SUPER_ADMIN", "SUPPORT", "MODERATOR"],
  },
  {
    id: "audit",
    label: "Audit log",
    href: "/admin/audit",
    allowedRoles: ["SUPER_ADMIN", "FINANCE", "SUPPORT", "MODERATOR"],
  },
  {
    id: "security",
    label: "Team and security",
    href: "/admin/security",
    allowedRoles: ["SUPER_ADMIN"],
  },
];

const NAV_ICONS: Record<AdminNavItem["id"], React.ComponentType<{ className?: string }>> = {
  overview: LayoutDashboard,
  hosts: UserCheck,
  "director-codes": KeyRound,
  events: Calendar,
  capacity: ArrowUpRight,
  users: Users,
  orders: CreditCard,
  payouts: Landmark,
  fees: Sliders,
  privacy: ShieldCheck,
  support: LifeBuoy,
  audit: ScrollText,
  security: Lock,
};

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const {
    adminName,
    staffRole,
    setStaffRole,
    canAccessSection,
    searchQuery,
    setSearchQuery,
    pendingCounts,
    totalNeedsAttention,
    loadingData,
    refreshAll,
  } = useAdminConsole();


  const pendingSections = ADMIN_NAV_ITEMS.filter(
    (item) =>
      item.href !== "/admin" &&
      canAccessSection(item.id) &&
      (pendingCounts[item.id] || 0) > 0
  );
  const nextPendingSection =
    pendingSections.find((item) => !pathname.startsWith(item.href)) ??
    pendingSections[0];
  const needsAttentionHref = nextPendingSection?.href ?? "/admin";
  const needsAttentionTitle = nextPendingSection
    ? `Go to ${nextPendingSection.id.replace(/-/g, " ")} (${pendingCounts[nextPendingSection.id]} pending)`
    : "No pending admin items";


  const renderSidebarLinks = (onNavigate?: () => void) => (
    <nav aria-label="Admin Console Sections" className="space-y-1">
      {ADMIN_NAV_ITEMS.map((item) => {
        const Icon = NAV_ICONS[item.id];
        const allowed = canAccessSection(item.id);
        const isActive =
          item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
        const count = pendingCounts[item.id] || 0;

        if (!allowed) {
          return (
            <div
              key={item.id}
              aria-disabled="true"
              title={`Restricted for ${staffRole}`}
              className="flex min-h-[44px] cursor-not-allowed items-center justify-between rounded-xl px-3 py-2 font-mono text-xs text-white/30"
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              <Lock className="h-3.5 w-3.5 shrink-0" />
            </div>
          );
        }

        return (
          <Link
            key={item.id}
            href={item.href}
            aria-current={isActive ? "page" : undefined}
            onClick={onNavigate}
            className={`flex min-h-[44px] items-center justify-between rounded-xl px-3 py-2 font-mono text-xs uppercase tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9ee04a] ${
              isActive
                ? "bg-[#9ee04a] font-extrabold text-black"
                : "text-white/80 hover:bg-white/10 hover:text-[#9ee04a]"
            }`}
          >
            <span className="flex items-center gap-2.5 truncate">
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </span>
            {count > 0 && (
              <span
                className={`ml-2 inline-flex min-w-[22px] items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                  isActive ? "bg-black text-[#9ee04a]" : "bg-[#9ee04a]/20 text-[#9ee04a]"
                }`}
              >
                {count}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#070707] text-white">
      {/* Top Bar */}
      <div className="sticky top-16 z-30 border-b border-white/10 bg-[#0a0a0a]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open admin navigation drawer"
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white hover:border-[#9ee04a] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-widest text-[#9ee04a]">
                Slotty Governance • Alt+Ctrl+L
              </p>
              <p className="font-mono text-sm font-extrabold uppercase">Admin Console</p>
            </div>
          </div>

          {/* Search Input */}
          <div className="order-3 w-full sm:order-2 sm:max-w-xs md:max-w-sm">
            <label htmlFor="admin-global-search" className="sr-only">
              Search users, events, hosts, orders, or references
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/45" />
              <input
                id="admin-global-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search hosts, events, refs..."
                className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#141414] pl-10 pr-3 text-base text-white placeholder:text-white/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9ee04a]"
              />
            </div>
          </div>

          {/* Right Controls: Needs Attention, Role Preview, Refresh, Admin Name */}
          <div className="order-2 flex items-center gap-2 sm:order-3">
            <Link
              href={needsAttentionHref}
              title={needsAttentionTitle}
              aria-label={`Needs Attention: ${totalNeedsAttention}. ${needsAttentionTitle}`}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-400/10 px-3 py-2 font-mono text-xs font-bold text-amber-300 hover:bg-amber-400/20"
            >
              <Bell className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Needs Attention:</span>
              <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-extrabold text-black">
                {totalNeedsAttention}
              </span>
            </Link>

            <label htmlFor="admin-role-switcher" className="sr-only">
              Active Staff Role View
            </label>
            <select
              id="admin-role-switcher"
              value={staffRole}
              onChange={(e) => setStaffRole(e.target.value as StaffRole)}
              title="Staff Role Permission Scope"
              className="hidden min-h-[44px] rounded-xl border border-white/15 bg-[#141414] px-2.5 font-mono text-xs text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9ee04a] xl:block"
            >
              <option value="SUPER_ADMIN">Role: SUPER_ADMIN</option>
              <option value="FINANCE">Role: FINANCE</option>
              <option value="SUPPORT">Role: SUPPORT</option>
              <option value="MODERATOR">Role: MODERATOR</option>
            </select>

            <button
              type="button"
              onClick={() => refreshAll()}
              disabled={loadingData}
              aria-label="Refresh admin data"
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white hover:border-[#9ee04a] hover:text-[#9ee04a] disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${loadingData ? "animate-spin" : ""}`} />
            </button>

            <span className="hidden rounded-xl border border-[#9ee04a]/40 bg-[#9ee04a]/10 px-3 py-2.5 font-mono text-xs font-bold text-[#9ee04a] sm:inline-block">
              {adminName}
            </span>
          </div>
        </div>
      </div>

      {/* Main Layout Grid */}
      <div className="mx-auto flex max-w-7xl gap-6 px-4 py-6">
        {/* Desktop Left Sidebar */}
        <aside className="hidden w-64 shrink-0 lg:block">
          <div className="sticky top-36 rounded-2xl border border-white/10 bg-[#0d0d0d] p-3">
            {renderSidebarLinks()}
          </div>
        </aside>

        {/* Active Section Viewport */}
        <main className="min-w-0 flex-1 space-y-6">{children}</main>
      </div>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
          />
          <aside
            aria-label="Mobile Admin Sidebar"
            className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col justify-between border-r border-white/15 bg-[#0b0b0b] p-4"
          >
            <div className="space-y-4 overflow-y-auto">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div>
                  <p className="font-mono text-[10px] uppercase text-[#9ee04a]">Signed in</p>
                  <p className="font-mono text-xs font-extrabold">{adminName}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close admin sidebar"
                  className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              {renderSidebarLinks(() => setDrawerOpen(false))}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}