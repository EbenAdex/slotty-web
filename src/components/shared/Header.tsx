"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Menu, X, Settings, LogIn, UserPlus, LogOut } from "lucide-react";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { useAuth } from "@/components/shared/AuthProvider";
import { apiRequest, getStoredTokens, setStoredTokens } from "@/lib/api-client";

const NAV_LINKS = [
  { label: "Explore Events", href: "/events" },
  { label: "Host Vibe Check", href: "/host" },
  { label: "My Tickets", href: "/tickets" },
  { label: "Gate Scanner", href: "/scanner" },
  { label: "Host Dashboard", href: "/dashboard" },
];

export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, hasAccount, isLoading } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onAdminShortcut = (e: KeyboardEvent) => {
      if (
        e.altKey &&
        e.ctrlKey &&
        !e.shiftKey &&
        !e.metaKey &&
        (e.code === "KeyL" || e.key.toLowerCase() === "l")
      ) {
        e.preventDefault();
        if (pathname === "/admin") {
          router.push("/");
          return;
        }
        try {
          window.sessionStorage.setItem("slotty_admin_trigger", "1");
        } catch {
          // Ignore storage restrictions
        }
        router.push("/admin");
      }
    };

    window.addEventListener("keydown", onAdminShortcut);
    return () => window.removeEventListener("keydown", onAdminShortcut);
  }, [pathname, router]);

  useEffect(() => {
    if (!mobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileOpen]);

  const handleSignOut = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
     
      const { refreshToken } = getStoredTokens();
    if (refreshToken) {
      await apiRequest("/api/v1/auth/logout", {
        method: "POST",
        body: { refreshToken },
      }).catch(() => {});
    }
  } finally {
    setStoredTokens(null, null);
    router.replace("/login?mode=signin");
    router.refresh();
  }
};

  const displayName =
    user?.fullName?.trim() || user?.email?.split("@")[0] || user?.phone || "Account";

  const isHostVerified = user?.hostProfile?.verificationStatus === "VERIFIED";
  const navLinks = NAV_LINKS.map((item) =>
    item.href === "/host"
      ? { ...item, label: isHostVerified ? "Host Events" : "Host Vibe Check" }
      : item
  );

  return (
    <>
      <header
        className={`sticky top-0 z-40 w-full text-white transition-colors duration-200 ${
          scrolled || mobileOpen
            ? "bg-[#070707]/95 backdrop-blur-md border-b border-white/10"
            : "bg-transparent border-b border-transparent"
        }`}
      >
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          {/* Brand Logo */}
          <Link href="/" aria-label="Slotty home" className="inline-flex items-center shrink-0">
            <Logo className="h-9 w-auto" />
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-6">
            {navLinks.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`text-xs font-mono uppercase tracking-wider transition-colors ${
                    isActive
                      ? "text-[#9ee04a] font-bold"
                      : "text-white/80 hover:text-[#9ee04a]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Right Controls: Auth State (Log In / Sign Up / User Full Name, Settings & Sign Out) + Hamburger */}
          <div className="flex items-center gap-2.5">
            {isLoading ? (
              <div className="h-8 w-24 rounded-full bg-white/5 animate-pulse" />
            ) : user ? (
              <>
                <Link
                  href="/profile"
                  aria-label="User Profile"
                  title={user.fullName || user.email || "User Profile"}
                  className="inline-flex items-center gap-2 rounded-full border border-[#9ee04a]/60 bg-[#9ee04a]/10 px-3.5 py-1.5 font-mono text-xs font-bold text-[#9ee04a] transition-colors hover:bg-[#9ee04a] hover:text-black"
                >
                  <span className="h-2 w-2 rounded-full bg-current shrink-0" />
                  <span className="max-w-[120px] sm:max-w-[180px] truncate">{displayName}</span>
                </Link>

                <Link
                  href="/settings"
                  aria-label="Settings"
                  title="Settings & Workspace Tools"
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-colors ${
                    pathname === "/settings"
                      ? "border-[#9ee04a] bg-[#9ee04a] text-black"
                      : "border-white/20 bg-white/5 text-white hover:border-[#9ee04a] hover:text-[#9ee04a]"
                  }`}
                >
                  <Settings className="h-4 w-4" />
                </Link>

                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={loggingOut}
                  aria-label="Sign Out"
                  title="Sign Out"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/5 text-white transition-colors hover:border-rose-500/60 hover:bg-rose-500/10 hover:text-rose-400 disabled:opacity-50"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </>
            ) : hasAccount ? (
              <Link
                href="/login?mode=signin"
                aria-label="Log In"
                title="Log In to Your Account"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#9ee04a]/60 bg-[#9ee04a]/15 px-3.5 py-1.5 font-mono text-xs font-bold uppercase tracking-wider text-[#9ee04a] transition-colors hover:bg-[#9ee04a] hover:text-black"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Log In</span>
              </Link>
            ) : (
              <Link
                href="/login?mode=signup"
                aria-label="Sign Up"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#9ee04a] px-3.5 py-1.5 font-mono text-xs font-extrabold uppercase tracking-wider text-black transition-colors hover:bg-[#b2ee62]"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Sign Up</span>
              </Link>
            )}

            <div className="hidden md:block">
              <ThemeToggle />
            </div>

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileOpen}
              className="inline-flex items-center justify-center rounded-lg p-2 text-white hover:bg-white/10 hover:text-[#9ee04a] md:hidden"
            >
              {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
          </div>
        </div>
      </header>

      {/* Full-Viewport Blurred Backdrop Overlay */}
      <div
        onClick={() => setMobileOpen(false)}
        aria-hidden="true"
        className={`fixed inset-0 z-50 bg-black/65 backdrop-blur-md transition-opacity duration-300 md:hidden ${
          mobileOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        }`}
      />

      {/* Side Slide-In Navigation Drawer (Does Not Push Page Content) */}
      <aside
        aria-label="Mobile Navigation"
        className={`fixed inset-y-0 right-0 z-50 flex w-72 max-w-[82vw] flex-col justify-between border-l border-white/10 bg-[#0b0b0b]/95 p-5 text-white shadow-2xl backdrop-blur-xl transition-transform duration-300 ease-out md:hidden ${
          mobileOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <div className="space-y-6">
          {/* Drawer Header */}
          <div className="flex items-center justify-between border-b border-white/10 pb-4">
            <Link href="/" onClick={() => setMobileOpen(false)} className="inline-flex items-center">
              <Logo className="h-8 w-auto" />
            </Link>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close sidebar"
              className="rounded-lg p-1.5 text-white/70 hover:bg-white/10 hover:text-[#9ee04a]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Primary Navigation Links */}
          <nav className="flex flex-col space-y-1.5">
            {navLinks.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`rounded-lg px-3 py-2.5 text-xs font-mono uppercase tracking-wider transition-colors ${
                    isActive
                      ? "bg-[#9ee04a] text-black font-bold"
                      : "text-white/85 hover:bg-white/10 hover:text-[#9ee04a]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Account & Secondary Links */}
          <div className="border-t border-white/10 pt-4 space-y-1.5">
            {user ? (
              <>
                <Link
                  href="/profile"
                  title={user.fullName || user.email || "My Profile"}
                  className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-xs font-mono font-bold text-[#9ee04a] hover:bg-white/10"
                >
                  <span className="h-2 w-2 rounded-full bg-[#9ee04a] shrink-0" />
                  <span className="truncate">{displayName}</span>
                </Link>
                <Link
                  href="/settings"
                  className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-xs font-mono font-bold uppercase tracking-wider text-[#9ee04a] hover:bg-white/10"
                >
                  <Settings className="h-4 w-4" />
                  <span>Settings &amp; More Tools</span>
                </Link>
                  <Link
              href="/dashboard/settlements"
              className="block rounded-lg px-3 py-2 text-xs font-mono uppercase tracking-wider text-white/75 hover:bg-white/10 hover:text-[#9ee04a]"
            >
              Earnings & Sales
            </Link>
            <Link
              href="/contact"
              className="block rounded-lg px-3 py-2 text-xs font-mono uppercase tracking-wider text-white/75 hover:bg-white/10 hover:text-[#9ee04a]"
            >
              Contact Support
            </Link>
            
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={loggingOut}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-xs font-mono font-bold uppercase tracking-wider text-rose-400 hover:bg-rose-500/10 disabled:opacity-50"
                >
                  <LogOut className="h-4 w-4" />
                  <span>{loggingOut ? "Signing Out..." : "Sign Out"}</span>
                </button>
              </>
            ) : hasAccount ? (
              <Link
                href="/login?mode=signin"
                className="flex items-center justify-center gap-2 rounded-xl border border-[#9ee04a] bg-[#9ee04a]/15 px-3 py-2.5 text-xs font-mono font-extrabold uppercase tracking-wider text-[#9ee04a] hover:bg-[#9ee04a] hover:text-black"
              >
                <LogIn className="h-4 w-4" />
                <span>Log In</span>
              </Link>
            ) : (
              <Link
                href="/login?mode=signup"
                className="flex items-center justify-center gap-2 rounded-xl bg-[#9ee04a] px-3 py-2.5 text-xs font-mono font-extrabold uppercase tracking-wider text-black hover:bg-[#b2ee62]"
              >
                <UserPlus className="h-4 w-4" />
                <span>Sign Up</span>
              </Link>
            )}

            <ThemeToggle showLabel className="w-full justify-center py-2.5" />
          </div>
        </div>

        {/* Drawer Footer */}
        <p className="border-t border-white/10 pt-3 text-[11px] font-mono text-white/40">
          Slotty Africa • NDPA 2023 Protected
        </p>
      </aside>
    </>
  );
}