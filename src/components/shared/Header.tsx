"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import {
  Ticket,
  PlusCircle,
  User,
  LogOut,
  LayoutDashboard,
  QrCode,
  UserCheck,
  Landmark,
  Building2,
  Settings,
  FolderKanban,
  Tag,
  Webhook,
  Palette,
  ChevronDown,
  ChevronRight,
  Menu,
  X,
  BarChart3,
  RefreshCcw,
} from "lucide-react";
import { useAuth } from "@/components/shared/AuthProvider";

export function Header() {
  const { user, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [settingsSubMenuOpen, setSettingsSubMenuOpen] = useState(false);
  const [mobileSettingsOpen, setMobileSettingsOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setAccountMenuOpen(false);
        setSettingsSubMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const getInitial = (email: string) => {
    return email.charAt(0).toUpperCase();
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="container mx-auto flex h-16 items-center justify-between px-4">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-2 font-extrabold text-xl tracking-tight text-emerald-600">
          <Ticket className="h-6 w-6" />
          <span>Slotty</span>
        </Link>

        {/* Primary Desktop Navigation */}
        <nav className="hidden md:flex items-center gap-6">
          <Link
            href="/dashboard"
            className="flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-emerald-600 transition-colors"
          >
            <LayoutDashboard className="h-4 w-4" />
            <span>Dashboard</span>
          </Link>

          <Link
            href="/host"
            className="flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-emerald-600 transition-colors"
          >
            <PlusCircle className="h-4 w-4" />
            <span>Host an Event</span>
          </Link>

          <Link
            href="/tickets"
            className="flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-emerald-600 transition-colors"
          >
            <Ticket className="h-4 w-4" />
            <span>My Tickets</span>
          </Link>

          {/* Account Dropdown with Nested Settings Sub-Dropdown */}
          {mounted && user ? (
            <div className="relative pl-2 border-l border-slate-200" ref={dropdownRef}>
              <button
                onClick={() => setAccountMenuOpen(!accountMenuOpen)}
                className="flex items-center gap-2 p-1.5 rounded-full hover:bg-slate-100 transition-colors focus:outline-none"
              >
                <div className="h-8 w-8 rounded-full bg-emerald-100 text-emerald-700 font-bold text-xs flex items-center justify-center border border-emerald-200">
                  {getInitial(user.email)}
                </div>
                <span className="text-xs font-semibold text-slate-700 truncate max-w-[120px]">
                  {user.email}
                </span>
                <ChevronDown className={`h-3.5 w-3.5 text-slate-500 transition-transform duration-200 ${accountMenuOpen ? "rotate-180" : ""}`} />
              </button>

              {accountMenuOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-white border border-slate-200 shadow-xl py-2 z-50 animate-in fade-in zoom-in-95 duration-150">
                  <div className="px-4 py-2 border-b border-slate-100">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Signed In As</p>
                    <p className="text-xs font-bold text-slate-900 truncate">{user.email}</p>
                  </div>

                  {/* Settings & Tools Nested Sub-Menu */}
                  <div className="px-1 py-1">
                    <button
                      onClick={() => setSettingsSubMenuOpen(!settingsSubMenuOpen)}
                      className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-emerald-600 rounded-xl transition-colors"
                    >
                      <div className="flex items-center gap-2">
                        <Settings className="h-4 w-4 text-emerald-600" />
                        <span>Settings & Tools</span>
                      </div>
                      <ChevronRight className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-200 ${settingsSubMenuOpen ? "rotate-90" : ""}`} />
                    </button>

                    {settingsSubMenuOpen && (
                      <div className="ml-3 pl-3 my-1 border-l-2 border-emerald-100 space-y-0.5 animate-in fade-in duration-150">
                        <Link
                          href="/profile"
                          onClick={() => {
                            setAccountMenuOpen(false);
                            setSettingsSubMenuOpen(false);
                          }}
                          className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-emerald-50 hover:text-emerald-700 rounded-lg transition-colors"
                        >
                          <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                          <span>Profile & Receipts</span>
                        </Link>

                        <Link
                          href="/dashboard/payouts"
                          onClick={() => {
                            setAccountMenuOpen(false);
                            setSettingsSubMenuOpen(false);
                          }}
                          className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-emerald-50 hover:text-emerald-700 rounded-lg transition-colors"
                        >
                          <Landmark className="h-3.5 w-3.5 text-emerald-600" />
                          <span>Payouts & Settlements</span>
                        </Link>

                        <Link
                          href="/scanner"
                          onClick={() => {
                            setAccountMenuOpen(false);
                            setSettingsSubMenuOpen(false);
                          }}
                          className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-emerald-50 hover:text-emerald-700 rounded-lg transition-colors"
                        >
                          <QrCode className="h-3.5 w-3.5 text-emerald-600" />
                          <span>Gate Scanner App</span>
                        </Link>

                        <Link
                          href="/dashboard/organization"
                          onClick={() => {
                            setAccountMenuOpen(false);
                            setSettingsSubMenuOpen(false);
                          }}
                          className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-emerald-50 hover:text-emerald-700 rounded-lg transition-colors"
                        >
                          <Building2 className="h-3.5 w-3.5 text-emerald-600" />
                          <span>Team Workspace</span>
                        </Link>

                        <Link
                          href="/dashboard/workspaces"
                          onClick={() => {
                            setAccountMenuOpen(false);
                            setSettingsSubMenuOpen(false);
                          }}
                          className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-emerald-50 hover:text-emerald-700 rounded-lg transition-colors"
                        >
                          <FolderKanban className="h-3.5 w-3.5 text-emerald-600" />
                          <span>Workspaces & Brands</span>
                        </Link>

                        <Link
                          href="/dashboard/promos"
                          onClick={() => {
                            setAccountMenuOpen(false);
                            setSettingsSubMenuOpen(false);
                          }}
                          className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-emerald-50 hover:text-emerald-700 rounded-lg transition-colors"
                        >
                          <Tag className="h-3.5 w-3.5 text-emerald-600" />
                          <span>Promo & Discount Codes</span>
                        </Link>

                        <Link
                          href="/dashboard/webhooks"
                          onClick={() => {
                            setAccountMenuOpen(false);
                            setSettingsSubMenuOpen(false);
                          }}
                          className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-emerald-50 hover:text-emerald-700 rounded-lg transition-colors"
                        >
                          <Webhook className="h-3.5 w-3.5 text-emerald-600" />
                          <span>Webhooks & Push Alerts</span>
                        </Link>

                        <Link
                          href="/dashboard/branding"
                          onClick={() => {
                            setAccountMenuOpen(false);
                            setSettingsSubMenuOpen(false);
                          }}
                          className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-emerald-50 hover:text-emerald-700 rounded-lg transition-colors"
                        >
                          <Palette className="h-3.5 w-3.5 text-emerald-600" />
                          <span>Custom Branding & Logos</span>
                        </Link>

                        <Link
  href="/dashboard/analytics"
  onClick={() => {
    setAccountMenuOpen(false);
    setSettingsSubMenuOpen(false);
  }}
  className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-emerald-50 hover:text-emerald-700 rounded-lg transition-colors"
>
  <BarChart3 className="h-3.5 w-3.5 text-emerald-600" />
  <span>Sales Analytics & Reports</span>
</Link>

                      </div>
                    )}
                  </div>

                  <div className="border-t border-slate-100 pt-1 px-1">
                    <button
                      onClick={() => {
                        logout();
                        setAccountMenuOpen(false);
                        setSettingsSubMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-xl transition-colors"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Log Out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <Link
              href="/login"
              className="flex items-center gap-1.5 rounded-full bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 transition-colors"
            >
              <User className="h-4 w-4" />
              <span>Sign In</span>
            </Link>
          )}
        </nav>

        {/* Mobile Header Trigger */}
        <div className="flex items-center gap-2 md:hidden">
          {mounted && user && (
            <div className="h-7 w-7 rounded-full bg-emerald-100 text-emerald-700 font-bold text-xs flex items-center justify-center border border-emerald-200">
              {getInitial(user.email)}
            </div>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-2 text-slate-600 hover:text-slate-900 focus:outline-none"
            aria-label="Toggle menu"
          >
            {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-b border-slate-200 bg-white px-4 py-4 space-y-3 shadow-lg animate-in slide-in-from-top-2">
          <Link
            href="/dashboard"
            onClick={() => setMobileMenuOpen(false)}
            className="flex items-center gap-2.5 text-sm font-semibold text-slate-700 py-2 border-b border-slate-50"
          >
            <LayoutDashboard className="h-4 w-4 text-emerald-600" />
            <span>Host Dashboard</span>
          </Link>

          <Link
            href="/host"
            onClick={() => setMobileMenuOpen(false)}
            className="flex items-center gap-2.5 text-sm font-semibold text-slate-700 py-2 border-b border-slate-50"
          >
            <PlusCircle className="h-4 w-4 text-emerald-600" />
            <span>Host an Event</span>
          </Link>

          <Link
            href="/tickets"
            onClick={() => setMobileMenuOpen(false)}
            className="flex items-center gap-2.5 text-sm font-semibold text-slate-700 py-2 border-b border-slate-50"
          >
            <Ticket className="h-4 w-4 text-emerald-600" />
            <span>My Tickets</span>
          </Link>

          {/* Full Settings & Tools Sub-Menu in Mobile */}
          <div className="pt-2 pb-1 border-t border-slate-100">
            <button
              onClick={() => setMobileSettingsOpen(!mobileSettingsOpen)}
              className="w-full flex items-center justify-between py-2 text-sm font-semibold text-slate-700 border-b border-slate-50"
            >
              <div className="flex items-center gap-2.5">
                <Settings className="h-4 w-4 text-emerald-600" />
                <span>Settings & Tools</span>
              </div>
              <ChevronRight className={`h-4 w-4 text-slate-400 transition-transform duration-200 ${mobileSettingsOpen ? "rotate-90" : ""}`} />
            </button>

            {mobileSettingsOpen && (
              <div className="pl-6 space-y-2 py-2">
                <Link
                  href="/profile"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2 text-xs font-semibold text-slate-600 py-1"
                >
                  <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Profile & Receipts</span>
                </Link>

                <Link
                  href="/dashboard/payouts"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2 text-xs font-semibold text-slate-600 py-1"
                >
                  <Landmark className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Payouts & Settlements</span>
                </Link>

                <Link
                  href="/scanner"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2 text-xs font-semibold text-slate-600 py-1"
                >
                  <QrCode className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Gate Scanner App</span>
                </Link>

                <Link
                  href="/dashboard/organization"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2 text-xs font-semibold text-slate-600 py-1"
                >
                  <Building2 className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Team Workspace</span>
                </Link>

                <Link
                  href="/dashboard/workspaces"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2 text-xs font-semibold text-slate-600 py-1"
                >
                  <FolderKanban className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Workspaces & Brands</span>
                </Link>

                <Link
                  href="/dashboard/promos"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2 text-xs font-semibold text-slate-600 py-1"
                >
                  <Tag className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Promo & Discount Codes</span>
                </Link>

                <Link
                  href="/dashboard/webhooks"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2 text-xs font-semibold text-slate-600 py-1"
                >
                  <Webhook className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Webhooks & Push Alerts</span>
                </Link>

                <Link
                  href="/dashboard/branding"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2 text-xs font-semibold text-slate-600 py-1"
                >
                  <Palette className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Custom Branding & Logos</span>
                </Link>

                <Link
  href="/dashboard/analytics"
  onClick={() => {
    setMobileMenuOpen(false);
  }}
  className="flex items-center gap-2 text-xs font-semibold text-slate-600 py-1"
>
  <BarChart3 className="h-3.5 w-3.5 text-emerald-600" />
  <span>Sales Analytics & Reports</span>
</Link>
              </div>
            )}
          </div>

          {mounted && user ? (
            <div className="pt-2 flex items-center justify-between border-t border-slate-100">
              <span className="text-xs text-slate-500 truncate max-w-[200px]">{user.email}</span>
              <button
                onClick={() => {
                  logout();
                  setMobileMenuOpen(false);
                }}
                className="flex items-center gap-1 text-xs font-semibold text-rose-600 bg-rose-50 px-3 py-1.5 rounded-full"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Log Out</span>
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center justify-center gap-2 w-full bg-emerald-600 text-white font-bold py-2.5 rounded-xl text-sm"
            >
              <User className="h-4 w-4" />
              <span>Sign In / Register</span>
            </Link>
          )}
        </div>
      )}
    </header>
  );
}