"use client";

import Link from "next/link";
import { Ticket, PlusCircle, User, LogOut, LayoutDashboard } from "lucide-react";
import { useAuth } from "@/components/shared/AuthProvider";

export function Header() {
  const { user, logout } = useAuth();

  return (
    <header className="sticky top-0 z-40 w-full border-b bg-background/95 backdrop-blur">
      <div className="container mx-auto flex h-16 items-center justify-between px-4">
        <Link href="/" className="flex items-center gap-2 font-bold text-xl tracking-tight text-emerald-600">
          <Ticket className="h-6 w-6" />
          <span>Slotty</span>
        </Link>

        <nav className="flex items-center gap-4">
          <Link
            href="/host"
            className="hidden sm:flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            <PlusCircle className="h-4 w-4" />
            <span>Host an Event</span>
          </Link>
<Link
  href="/dashboard"
  className="hidden sm:flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-emerald-600 transition-colors"
>
  <LayoutDashboard className="h-4 w-4" />
  <span>Dashboard</span>
</Link>
          <Link
            href="/tickets"
            className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            <Ticket className="h-4 w-4" />
            <span>My Tickets</span>
          </Link>

          {user ? (
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold text-slate-700 hidden sm:inline">
                {user.email}
              </span>
              <button
                onClick={logout}
                className="flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-700 bg-rose-50 px-3 py-1.5 rounded-full transition-colors"
                title="Log Out"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Exit</span>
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
      </div>
    </header>
  );
}