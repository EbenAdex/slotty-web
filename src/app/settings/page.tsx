"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  LogIn,
  LogOut,
  User,
  Building2,
  Lock,
  Save,
  Palette,
  Users,
  Layers,
  Tag,
  Webhook,
  Landmark,
  ArrowUpRight,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import { useAuth } from "@/components/shared/AuthProvider";
import { ApiError } from "@/lib/api-client";

const EXTRA_ROUTES = [
  {
    title: "Custom Branding & White-Label",
    description: "Configure vanity .slotty.africa subdomains, brand accent palettes, and receipt logos.",
    href: "/dashboard/branding",
    icon: Palette,
    badge: "Organizer",
  },
  {
    title: "Organization & Staff RBAC",
    description: "Invite gate scanners, finance managers, and event coordinators with role permissions.",
    href: "/dashboard/organization",
    icon: Users,
    badge: "Team",
  },
  {
    title: "Sub-Account Workspaces",
    description: "Switch between event brands or spin up isolated sub-account workspaces.",
    href: "/dashboard/workspaces",
    icon: Layers,
    badge: "Multi-Brand",
  },
  {
    title: "Promo & Discount Codes",
    description: "Create percentage or flat NGN discount codes and track redemption limits.",
    href: "/dashboard/promos",
    icon: Tag,
    badge: "Marketing",
  },
  {
    title: "Webhooks & Push Notifications",
    description: "Inspect Paystack charge.success webhook logs and configure real-time alerts.",
    href: "/dashboard/webhooks",
    icon: Webhook,
    badge: "Developer",
  },
  {
    title: "Bank Verification & Payout Exports",
    description: "Verify NUBAN bank details and download historical payout CSV statements.",
    href: "/dashboard/payouts",
    icon: Landmark,
    badge: "Finance",
  },
];

export default function SettingsPage() {
  const router = useRouter();
  const { user, updateUserDetails, changePassword, logout } = useAuth();

  const [preferredName, setPreferredName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setPreferredName(user.fullName || "");
      setCompanyName(user.companyName || "");
    }
  }, [user]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);
    setStatusBanner(null);

    if (!preferredName.trim()) {
      setErrorBanner("Preferred Name is compulsory and cannot be empty.");
      return;
    }

    setSavingProfile(true);
    try {
      await updateUserDetails({
        fullName: preferredName.trim(),
        companyName: companyName.trim(),
      });
      setStatusBanner("Preferred name and company details saved to your Slotty account.");
    } catch (err) {
      setErrorBanner(err instanceof ApiError ? err.message : "Could not update profile details.");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);
    setStatusBanner(null);

    if (newPassword.length < 8) {
      setErrorBanner("New password must be at least 8 characters long.");
      return;
    }

    setSavingPassword(true);
    try {
      await changePassword({
        ...(user?.hasPassword && currentPassword ? { currentPassword } : {}),
        newPassword,
      });
      setCurrentPassword("");
      setNewPassword("");
      setStatusBanner("Password updated successfully.");
    } catch (err) {
      setErrorBanner(err instanceof ApiError ? err.message : "Could not change password.");
    } finally {
      setSavingPassword(false);
    }
  };

  const handleLogout = async (allDevices = false) => {
    await logout(allDevices);
    router.push("/login");
    router.refresh();
  };

  return (
    <div className="min-h-screen bg-[#070707] text-white py-10 px-4">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="border-b border-white/10 pb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-mono uppercase tracking-widest text-[#9ee04a]">
              Account &amp; Workspace Hub
            </p>
            <h1 className="text-3xl font-extrabold tracking-tight text-white mt-1">Settings</h1>
            <p className="text-xs sm:text-sm text-white/65 mt-1">
              Manage your preferred name, optional company name, password, and organizer modules.
            </p>
          </div>

          <Link
            href="/profile"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/15 bg-white/5 hover:border-[#9ee04a] text-xs font-mono font-bold uppercase text-white transition-colors"
          >
            <User className="h-4 w-4 text-[#9ee04a]" />
            <span>Back to Profile</span>
          </Link>
        </div>

        {statusBanner && (
          <div className="p-4 rounded-xl border border-[#9ee04a] bg-[#9ee04a]/15 text-[#9ee04a] text-xs font-mono font-bold flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{statusBanner}</span>
          </div>
        )}

        {errorBanner && (
          <div className="p-4 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-300 text-xs font-mono">
            {errorBanner}
          </div>
        )}

        {/* Session Controls */}
        <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono uppercase text-white/50">Session Status</span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase ${
                  user ? "bg-[#9ee04a]/20 text-[#9ee04a]" : "bg-amber-500/20 text-amber-300"
                }`}
              >
                {user ? "Signed In" : "Not Signed In"}
              </span>
            </div>
            <h2 className="text-xl font-bold text-white">{user?.fullName || "No Active Account"}</h2>
            <p className="text-xs font-mono text-white/60">
              {user?.email || user?.phone || "Sign up or sign in to sync your account."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/login"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] text-black text-xs font-mono font-extrabold uppercase tracking-wider transition-colors"
            >
              <LogIn className="h-4 w-4" />
              <span>{user ? "Switch Account" : "Sign Up / Sign In"}</span>
            </Link>

            {user && (
              <>
                <button
                  type="button"
                  onClick={() => handleLogout(false)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 hover:bg-rose-600 hover:text-white text-rose-300 text-xs font-mono font-extrabold uppercase tracking-wider transition-colors"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Log Out</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleLogout(true)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/15 bg-white/5 hover:border-rose-400 text-white/70 hover:text-rose-300 text-xs font-mono uppercase transition-colors"
                >
                  <span>Log Out All Devices</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Edit Profile Details */}
        {user && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form
              onSubmit={handleSaveProfile}
              className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-6 space-y-4"
            >
              <h2 className="text-lg font-extrabold text-white">Edit Profile Details</h2>

              <div>
                <label className="flex items-center justify-between text-xs font-mono font-bold text-white mb-1.5">
                  <span>Preferred Name</span>
                  <span className="text-[#9ee04a] text-[10px] uppercase">Compulsory *</span>
                </label>
                <div className="relative">
                  <User className="h-4 w-4 text-white/40 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    required
                    value={preferredName}
                    onChange={(e) => setPreferredName(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white focus:outline-none focus:border-[#9ee04a]"
                  />
                </div>
              </div>

              <div>
                <label className="flex items-center justify-between text-xs font-mono font-bold text-white mb-1.5">
                  <span>Company / Brand Name</span>
                  <span className="text-white/45 text-[10px] uppercase">Optional</span>
                </label>
                <div className="relative">
                  <Building2 className="h-4 w-4 text-white/40 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Optional company or event brand"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[#9ee04a]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] disabled:opacity-60 text-black text-xs font-mono font-extrabold uppercase tracking-wider"
              >
                {savingProfile ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                <span>Save Name &amp; Company</span>
              </button>
            </form>

            {/* Set or Change Password */}
            <form
              onSubmit={handleUpdatePassword}
              className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-6 space-y-4"
            >
              <h2 className="text-lg font-extrabold text-white">
                {user.hasPassword ? "Change Password" : "Set Account Password"}
              </h2>

              {user.hasPassword && (
                <div>
                  <label className="block text-xs font-mono font-bold text-white mb-1.5">
                    Current Password *
                  </label>
                  <div className="relative">
                    <Lock className="h-4 w-4 text-white/40 absolute left-3.5 top-3" />
                    <input
                      type="password"
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Enter current password"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[#9ee04a]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-mono font-bold text-white mb-1.5">
                  New Password *
                </label>
                <div className="relative">
                  <Lock className="h-4 w-4 text-white/40 absolute left-3.5 top-3" />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[#9ee04a]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingPassword}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white text-black hover:bg-[#9ee04a] disabled:opacity-60 text-xs font-mono font-extrabold uppercase tracking-wider transition-colors"
              >
                {savingPassword ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
                <span>Update Password</span>
              </button>
            </form>
          </div>
        )}

        {/* Workspace & Platform Modules */}
        <div className="space-y-4">
          <div>
            <h2 className="text-lg font-extrabold text-white">Workspace &amp; Platform Modules</h2>
            <p className="text-xs text-white/60">
              Direct access to organizer configuration, branding, team permissions, and developer tools.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {EXTRA_ROUTES.map((route) => {
              const IconComponent = route.icon;
              return (
                <Link
                  key={route.href}
                  href={route.href}
                  className="group rounded-2xl border border-white/10 bg-[#0f0f0f] hover:border-[#9ee04a] p-5 transition-colors flex items-start justify-between gap-4"
                >
                  <div className="flex items-start gap-3.5">
                    <div className="p-2.5 rounded-xl bg-[#9ee04a]/10 text-[#9ee04a] shrink-0 mt-0.5">
                      <IconComponent className="h-5 w-5" />
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-white group-hover:text-[#9ee04a] transition-colors">
                          {route.title}
                        </h3>
                        <span className="px-2 py-0.5 rounded bg-white/10 text-[10px] font-mono text-white/70">
                          {route.badge}
                        </span>
                      </div>
                      <p className="text-xs text-white/60 leading-relaxed">{route.description}</p>
                    </div>
                  </div>
                  <ArrowUpRight className="h-4 w-4 text-white/40 group-hover:text-[#9ee04a] shrink-0 mt-1" />
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}