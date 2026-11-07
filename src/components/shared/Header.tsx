"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Ticket,
  PlusCircle,
  User,
  LogOut,
  LayoutDashboard,
  QrCode,
  UserCheck,
  Menu,
  X,
  Landmark
} from "lucide-react";
import { useAuth } from "@/components/shared/AuthProvider";

export function Header() {
  const { user, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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

        {/* Desktop Navigation */}
        <nav className="hidden md:flex items-center gap-5">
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

          <Link
            href="/profile"
            className="flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-emerald-600 transition-colors"
          >
            <UserCheck className="h-4 w-4" />
            <span>Profile & Receipts</span>
          </Link>

          <Link
            href="/scanner"
            className="flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-emerald-600 transition-colors"
          >
            <QrCode className="h-4 w-4" />
            <span>Gate Scanner</span>
          </Link>

          <Link
  href="/dashboard/payouts"
  className="flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-emerald-600 transition-colors"
>
  <Landmark className="h-4 w-4" />
  <span>Payouts</span>
</Link>

          {user ? (
            <div className="flex items-center gap-3 pl-2 border-l border-slate-200">
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-full bg-emerald-100 text-emerald-700 font-bold text-xs flex items-center justify-center border border-emerald-200">
                  {getInitial(user.email)}
                </div>
                <span className="text-xs font-semibold text-slate-700 truncate max-w-[140px]">
                  {user.email}
                </span>
              </div>
              <button
                onClick={logout}
                className="flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-700 bg-rose-50 px-3 py-1.5 rounded-full transition-colors"
                title="Log Out"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Exit</span>
              </button>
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

        {/* Mobile Header Controls */}
        <div className="flex items-center gap-2 md:hidden">
          {user && (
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

          <Link
            href="/profile"
            onClick={() => setMobileMenuOpen(false)}
            className="flex items-center gap-2.5 text-sm font-semibold text-slate-700 py-2 border-b border-slate-50"
          >
            <UserCheck className="h-4 w-4 text-emerald-600" />
            <span>Profile & Receipts</span>
          </Link>

          <Link
            href="/scanner"
            onClick={() => setMobileMenuOpen(false)}
            className="flex items-center gap-2.5 text-sm font-semibold text-slate-700 py-2 border-b border-slate-50"
          >
            <QrCode className="h-4 w-4 text-emerald-600" />
            <span>Gate Scanner</span>
          </Link>
           
           

          {user ? (
            <div className="pt-2 flex items-center justify-between">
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