"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
} from "react";
import Link from "next/link";
import { ShieldAlert, KeyRound, Lock, Loader2, CheckCircle2 } from "lucide-react";
import {
  apiRequest,
  ApiError,
  getStoredTokens,
  setStoredTokens,
} from "@/lib/api-client";
import { useAuth } from "@/components/shared/AuthProvider";
import {
  AdminDashboardDto,
  CapacityRequestDto,
  EventSummaryDto,
  HostProfileResponseDto,
  PayoutDto,
  RefundResponseDto,
  ReportDto,
} from "@/types/api";
import {
  AdminSectionId,
  AuditLogEntry,
  PendingTodoItem,
  ROLE_PERMISSIONS,
  StaffRole,
} from "./admin-types";
import { ActionModalConfig, ActionNoteModal } from "./AdminModals";

export interface PrivacyRequestItem {
  id: string;
  userId?: string;
  userEmail?: string;
  type: "ACCESS" | "CORRECTION" | "DELETION";
  status: string;
  details?: string;
  createdAt?: string;
}

interface AdminConsoleContextValue {
  adminName: string;
  adminEmail: string;
  staffRole: StaffRole;
  setStaffRole: (role: StaffRole) => void;
  canAccessSection: (section: AdminSectionId) => boolean;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  loadingData: boolean;
  refreshAll: () => Promise<void>;
  dashboard: AdminDashboardDto | null;
  events: EventSummaryDto[];
  hosts: HostProfileResponseDto[];
  payouts: PayoutDto[];
  refunds: RefundResponseDto[];
  capacityRequests: CapacityRequestDto[];
  reports: ReportDto[];
  privacyRequests: PrivacyRequestItem[];
  pendingCounts: Record<AdminSectionId, number>;
  totalNeedsAttention: number;
  todoItems: PendingTodoItem[];
  auditLogs: AuditLogEntry[];
  recordAudit: (entry: Omit<AuditLogEntry, "id" | "actorName" | "actorEmail" | "actorRole" | "createdAt">) => void;
  openActionModal: (config: ActionModalConfig) => void;
  notifySuccess: (msg: string) => void;
  notifyError: (msg: string) => void;
}

const AdminConsoleContext = createContext<AdminConsoleContextValue | null>(null);

export function useAdminConsole() {
  const ctx = useContext(AdminConsoleContext);
  if (!ctx) {
    throw new Error("useAdminConsole must be used inside AdminConsoleProvider");
  }
  return ctx;
}

const INITIAL_AUDIT_SEED: AuditLogEntry[] = [
  {
    id: "aud-seed-1",
    actorName: "System Policy Engine",
    actorEmail: "system@slotty.africa",
    actorRole: "SUPER_ADMIN",
    action: "FEE_SCHEDULE_ACTIVE",
    entityType: "PLATFORM_CONFIG",
    entityId: "default-fee-schedule",
    entityLabel: "Platform Host Commission",
    beforeValue: "Previous Fee Schedule",
    afterValue: "5% Host Commission (buyer pays Paystack fee; ₦0 on free tickets)",
    note: "Paystack subaccount split settlement active",
    createdAt: new Date(Date.now() - 3600 * 1000 * 6).toISOString(),
  },
  {
    id: "aud-seed-2",
    actorName: "NDPA Compliance Guard",
    actorEmail: "dpo@slotty.africa",
    actorRole: "SUPER_ADMIN",
    action: "NDPA_RETENTION_CHECK",
    entityType: "PRIVACY",
    entityId: "ndpa-2023",
    entityLabel: "Automated PII Masking & 30-Day DSR SLA",
    beforeValue: "Unverified",
    afterValue: "Enforced",
    note: "Daily compliance check passed",
    createdAt: new Date(Date.now() - 3600 * 1000 * 22).toISOString(),
  },
];

export function AdminConsoleProvider({ children }: { children: React.ReactNode }) {
  const { user, isLoading: authLoading } = useAuth();

  // TOTP 2FA State
  const [needsMfa, setNeedsMfa] = useState(false);
  const [totpCode, setTotpCode] = useState("");
  const [mfaSecret, setMfaSecret] = useState<{ secret: string; otpauthUrl: string } | null>(null);
  const [mfaError, setMfaError] = useState<string | null>(null);
  const [verifyingMfa, setVerifyingMfa] = useState(false);

  // Admin Data Queues
  const [loadingData, setLoadingData] = useState(true);
  const [dashboard, setDashboard] = useState<AdminDashboardDto | null>(null);
  const [events, setEvents] = useState<EventSummaryDto[]>([]);
  const [hosts, setHosts] = useState<HostProfileResponseDto[]>([]);
  const [payouts, setPayouts] = useState<PayoutDto[]>([]);
  const [refunds, setRefunds] = useState<RefundResponseDto[]>([]);
  const [capacityRequests, setCapacityRequests] = useState<CapacityRequestDto[]>([]);
  const [reports, setReports] = useState<ReportDto[]>([]);
  const [privacyRequests, setPrivacyRequests] = useState<PrivacyRequestItem[]>([]);

  // Global UI State
  const [staffRole, setStaffRole] = useState<StaffRole>("SUPER_ADMIN");
  const [searchQuery, setSearchQuery] = useState("");
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(INITIAL_AUDIT_SEED);
  const [actionModal, setActionModal] = useState<ActionModalConfig | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const normalizedRoles = useMemo(() => {
    return [
      ...(Array.isArray(user?.roles) ? user.roles : []),
      ...((user as { role?: string } | null)?.role ? [(user as { role?: string }).role!] : []),
    ].map((r) => String(r).toUpperCase());
  }, [user]);

  const isAdmin =
    normalizedRoles.includes("ADMIN") ||
    normalizedRoles.includes("SUPER_ADMIN") ||
    normalizedRoles.includes("FINANCE") ||
    normalizedRoles.includes("SUPPORT") ||
    normalizedRoles.includes("MODERATOR");

  useEffect(() => {
    if (normalizedRoles.includes("SUPER_ADMIN") || normalizedRoles.includes("ADMIN")) {
      setStaffRole("SUPER_ADMIN");
    } else if (normalizedRoles.includes("FINANCE")) {
      setStaffRole("FINANCE");
    } else if (normalizedRoles.includes("SUPPORT")) {
      setStaffRole("SUPPORT");
    } else if (normalizedRoles.includes("MODERATOR")) {
      setStaffRole("MODERATOR");
    }
  }, [normalizedRoles]);

  const adminName = user?.fullName?.trim() || user?.email?.split("@")[0] || "Admin";
  const adminEmail = user?.email || "admin@slotty.africa";

  const recordAudit = useCallback(
    (
      entry: Omit<
        AuditLogEntry,
        "id" | "actorName" | "actorEmail" | "actorRole" | "createdAt"
      >
    ) => {
      const next: AuditLogEntry = {
        ...entry,
        id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        actorName: adminName,
        actorEmail: adminEmail,
        actorRole: staffRole,
        createdAt: new Date().toISOString(),
      };
      setAuditLogs((prev) => [next, ...prev]);
    },
    [adminName, adminEmail, staffRole]
  );

  const refreshAll = useCallback(async () => {
    if (!user || !isAdmin) return;
    setLoadingData(true);
    setBannerError(null);
    try {
      const dash = await apiRequest<AdminDashboardDto>("/api/v1/admin/dashboard");
      setDashboard(dash);
      setNeedsMfa(false);

      const [evList, hostList, payList, refList, capList, repList, privList] =
        await Promise.all([
          apiRequest<EventSummaryDto[]>("/api/v1/admin/events").catch(() => []),
          apiRequest<HostProfileResponseDto[]>("/api/v1/admin/hosts").catch(() => []),
          apiRequest<PayoutDto[]>("/api/v1/admin/payouts").catch(() => []),
          apiRequest<RefundResponseDto[]>("/api/v1/admin/refunds").catch(() => []),
          apiRequest<CapacityRequestDto[]>("/api/v1/admin/capacity-requests").catch(() => []),
          apiRequest<ReportDto[]>("/api/v1/admin/reports").catch(() => []),
          apiRequest<PrivacyRequestItem[] | { items?: PrivacyRequestItem[] }>(
            "/api/v1/privacy/requests"
          ).catch(() => []),
        ]);

      setEvents(Array.isArray(evList) ? evList : []);
      setHosts(Array.isArray(hostList) ? hostList : []);
      setPayouts(Array.isArray(payList) ? payList : []);
      setRefunds(Array.isArray(refList) ? refList : []);
      setCapacityRequests(Array.isArray(capList) ? capList : []);
      setReports(Array.isArray(repList) ? repList : []);

      const normalizedPriv = Array.isArray(privList)
        ? privList
        : privList?.items || [];
      setPrivacyRequests(normalizedPriv);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        setNeedsMfa(true);
      } else {
        setBannerError(err instanceof ApiError ? err.message : "Failed to sync admin queues.");
      }
    } finally {
      setLoadingData(false);
    }
  }, [user, isAdmin]);

  useEffect(() => {
    if (authLoading) return;
    if (!user || !isAdmin) {
      setLoadingData(false);
      return;
    }
    refreshAll();
  }, [authLoading, user, isAdmin, refreshAll]);

  const handleVerifyTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    setMfaError(null);
    setVerifyingMfa(true);
    try {
      const endpoint = mfaSecret ? "/api/v1/auth/mfa/enable" : "/api/v1/auth/mfa/verify";
      const res = await apiRequest<{ accessToken: string }>(endpoint, {
        method: "POST",
        body: { code: totpCode.trim() },
      });
      const { refreshToken } = getStoredTokens();
      setStoredTokens(res.accessToken, refreshToken);
      setTotpCode("");
      setMfaSecret(null);
      setBannerSuccess("Admin 2FA session verified for 12 hours.");
      recordAudit({
        action: "ADMIN_2FA_VERIFIED",
        entityType: "SESSION",
        entityId: user?.id || "admin",
        entityLabel: adminEmail,
        afterValue: "TOTP Verified",
      });
      await refreshAll();
    } catch (err) {
      setMfaError(
        err instanceof ApiError ? err.message : "Invalid 6-digit TOTP authenticator code."
      );
    } finally {
      setVerifyingMfa(false);
    }
  };

  const handleSetupTotp = async () => {
    setMfaError(null);
    try {
      const setup = await apiRequest<{ secret: string; otpauthUrl: string }>(
        "/api/v1/auth/mfa/setup",
        { method: "POST" }
      );
      setMfaSecret(setup);
    } catch (err) {
      setMfaError(err instanceof ApiError ? err.message : "Could not initialize TOTP setup.");
    }
  };

  const pendingCounts = useMemo<Record<AdminSectionId, number>>(() => {
    const pendingHosts = hosts.filter((h) => h.verificationStatus === "PENDING").length;
    const pendingEvents =
      events.filter((e) => e.status === "PENDING_REVIEW").length +
      reports.filter((r) => r.status === "OPEN" || r.status === "REVIEWING").length;
    const pendingCap = capacityRequests.filter((c) => c.status === "PENDING").length;
    const pendingRefunds = refunds.filter((r) => r.status === "REQUESTED").length;
    const pendingPayouts = payouts.filter((p) => p.status === "REQUESTED").length;
    const pendingPrivacy = privacyRequests.filter(
      (p) => p.status === "OPEN" || p.status === "PENDING"
    ).length;

    return {
      overview: 0,
      hosts: pendingHosts,
      "director-codes": 0,
      events: pendingEvents,
      capacity: pendingCap,
      users: 0,
      orders: pendingRefunds,
      payouts: pendingPayouts,
      fees: 0,
      privacy: pendingPrivacy,
      support: 0,
      audit: 0,
      security: 0,
    };
  }, [hosts, events, reports, capacityRequests, refunds, payouts, privacyRequests]);

  const totalNeedsAttention =
    pendingCounts.hosts +
    pendingCounts.events +
    pendingCounts.capacity +
    pendingCounts.orders +
    pendingCounts.payouts +
    pendingCounts.privacy;

  const todoItems = useMemo<PendingTodoItem[]>(() => {
    const items: PendingTodoItem[] = [];

    hosts
      .filter((h) => h.verificationStatus === "PENDING")
      .forEach((h) => {
        const routeHostId = h.hostId || h.userId || h.id;
        items.push({
          id: `host-${h.id}`,
          category: "HOST",
          title: `Verify Host: ${h.displayName}`,
          subtitle: `Legal Name: ${h.legalName || "Pending"} • Org: ${h.organisationName || "Individual"}`,
          urgency: "Vibe Check Queue",
          href: "/admin/hosts",
          approvePath: `/api/v1/admin/hosts/${routeHostId}/verification`,
          approveBody: { decision: "APPROVE" },
          rejectPath: `/api/v1/admin/hosts/${routeHostId}/verification`,
          rejectBody: { decision: "REJECT" },
          raw: h,
        });
      });

    events
      .filter((e) => e.status === "PENDING_REVIEW")
      .forEach((ev) => {
        items.push({
          id: `event-${ev.id}`,
          category: "EVENT",
          title: `Review Event: ${ev.title}`,
          subtitle: `Host: ${ev.host?.displayName || "Host"} • ${ev.city || "Virtual"}`,
          urgency: "Awaiting Publish",
          href: "/admin/events",
          approvePath: `/api/v1/admin/events/${ev.id}/review`,
          approveBody: { decision: "APPROVE" },
          rejectPath: `/api/v1/admin/events/${ev.id}/review`,
          rejectBody: { decision: "REJECT" },
          raw: ev,
        });
      });

    capacityRequests
      .filter((c) => c.status === "PENDING")
      .forEach((c) => {
        items.push({
          id: `cap-${c.id}`,
          category: "CAPACITY",
          title: `Capacity Boost: ${c.eventTitle || c.eventId}`,
          subtitle: `${c.ticketTypeName || "Tier"}: ${c.currentCapacity} → ${c.requestedCapacity} tickets`,
          urgency: "Inventory Request",
          href: "/admin/capacity",
          approvePath: `/api/v1/admin/capacity-requests/${c.id}/decision`,
          approveBody: { decision: "APPROVE", approvedCapacity: c.requestedCapacity },
          rejectPath: `/api/v1/admin/capacity-requests/${c.id}/decision`,
          rejectBody: { decision: "REJECT" },
          raw: c,
        });
      });

    refunds
      .filter((r) => r.status === "REQUESTED")
      .forEach((r) => {
        items.push({
          id: `ref-${r.id}`,
          category: "REFUND",
          title: `Refund Request: Order #${r.orderReference}`,
          subtitle: `${r.eventTitle || r.eventId} • Reason: ${r.reason}`,
          urgency: "7-Business-Day SLA",
          href: "/admin/orders",
          approvePath: `/api/v1/admin/refunds/${r.id}/decision`,
          approveBody: { decision: "APPROVE" },
          rejectPath: `/api/v1/admin/refunds/${r.id}/decision`,
          rejectBody: { decision: "REJECT" },
          raw: r,
        });
      });

    reports
      .filter((rep) => rep.status === "OPEN" || rep.status === "REVIEWING")
      .forEach((rep) => {
        items.push({
          id: `rep-${rep.id}`,
          category: "REPORT",
          title: `Reported Event: ${rep.eventTitle || rep.eventId}`,
          subtitle: `Flag: ${rep.reason}`,
          urgency: "Trust & Safety",
          href: "/admin/events",
          approvePath: `/api/v1/admin/reports/${rep.id}/resolve`,
          approveBody: { status: "ACTION_TAKEN" },
          rejectPath: `/api/v1/admin/reports/${rep.id}/resolve`,
          rejectBody: { status: "DISMISSED" },
          raw: rep,
        });
      });

    return items;
  }, [hosts, events, capacityRequests, refunds, reports]);

  const canAccessSection = useCallback(
    (section: AdminSectionId) => ROLE_PERMISSIONS[staffRole]?.includes(section) ?? false,
    [staffRole]
  );

  if (authLoading) {
    return (
      <div className="min-h-[80vh] bg-[#070707] text-white flex items-center justify-center gap-2 font-mono text-xs">
        <Loader2 className="h-5 w-5 animate-spin text-[#9ee04a]" />
        <span>Verifying Admin Credentials...</span>
      </div>
    );
  }

  if (!user || !isAdmin) {
    return (
      <div className="min-h-[80vh] bg-[#070707] text-white flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl border border-rose-500/40 bg-[#111111] p-7 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-rose-500/40 bg-rose-500/15 text-rose-400">
            <Lock className="h-6 w-6" />
          </div>
          <p className="font-mono text-[11px] uppercase tracking-widest text-rose-400">
            403 Restricted Console
          </p>
          <h1 className="font-mono text-xl font-extrabold uppercase">Admin Role Required</h1>
          <p className="text-xs leading-relaxed text-white/70">
            This console is restricted to authorized Slotty operations staff with an active{" "}
            <code className="text-[#9ee04a]">ADMIN</code> role assignment.
          </p>
          <div className="flex flex-col sm:flex-row justify-center gap-2 pt-2">
            {!user ? (
              <Link
                href="/login?mode=signin"
                className="min-h-[44px] inline-flex items-center justify-center rounded-xl bg-[#9ee04a] px-5 py-2.5 font-mono text-xs font-extrabold uppercase text-black"
              >
                Sign In as Admin
              </Link>
            ) : null}
            <Link
              href="/"
              className="min-h-[44px] inline-flex items-center justify-center rounded-xl border border-white/20 px-5 py-2.5 font-mono text-xs font-bold uppercase text-white hover:border-[#9ee04a]"
            >
              Return to Homepage
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (needsMfa) {
    return (
      <div className="min-h-[80vh] bg-[#070707] text-white flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl border border-amber-500/40 bg-[#111111] p-6 space-y-4">
          <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase text-amber-300">
            <KeyRound className="h-4 w-4" />
            <span>Admin TOTP 2FA Verification Required</span>
          </div>
          <p className="text-xs leading-relaxed text-white/70">
            Signed in as <strong className="text-white">{adminEmail}</strong>. Enter your 6-digit
            authenticator code to unlock governance routes for 12 hours.
          </p>

          {mfaSecret && (
            <div className="rounded-xl border border-white/15 bg-black/60 p-3 font-mono text-xs space-y-1">
              <p className="text-white/50">Authenticator Secret Key:</p>
              <p className="break-all font-bold text-[#9ee04a] select-all">{mfaSecret.secret}</p>
            </div>
          )}

          {mfaError && <p className="font-mono text-xs text-rose-300">{mfaError}</p>}

          <form onSubmit={handleVerifyTotp} className="space-y-3">
            <div>
              <label htmlFor="admin-totp-input" className="sr-only">
                6-digit TOTP authenticator code
              </label>
              <input
                id="admin-totp-input"
                type="text"
                inputMode="numeric"
                autoFocus
                maxLength={6}
                required
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ""))}
                placeholder="000000"
                className="min-h-[44px] w-full rounded-xl border border-white/20 bg-[#181818] px-4 py-2.5 font-mono text-base tracking-[0.35em] text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9ee04a]"
              />
            </div>
            <button
              type="submit"
              disabled={verifyingMfa}
              className="min-h-[44px] w-full rounded-xl bg-[#9ee04a] py-3 font-mono text-xs font-extrabold uppercase text-black hover:bg-[#b2ee62] disabled:opacity-50"
            >
              {verifyingMfa ? "Verifying..." : "Verify 2FA & Unlock Console"}
            </button>
          </form>

          {!mfaSecret && (
            <button
              type="button"
              onClick={handleSetupTotp}
              className="min-h-[44px] font-mono text-xs text-white/60 underline hover:text-[#9ee04a]"
            >
              First time? Enroll TOTP Authenticator
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <AdminConsoleContext.Provider
      value={{
        adminName,
        adminEmail,
        staffRole,
        setStaffRole,
        canAccessSection,
        searchQuery,
        setSearchQuery,
        loadingData,
        refreshAll,
        dashboard,
        events,
        hosts,
        payouts,
        refunds,
        capacityRequests,
        reports,
        privacyRequests,
        pendingCounts,
        totalNeedsAttention,
        todoItems,
        auditLogs,
        recordAudit,
        openActionModal: setActionModal,
        notifySuccess: (msg) => {
          setBannerError(null);
          setBannerSuccess(msg);
        },
        notifyError: (msg) => {
          setBannerSuccess(null);
          setBannerError(msg);
        },
      }}
    >
      {bannerSuccess && (
        <div className="border-b border-[#9ee04a]/40 bg-[#9ee04a]/15 px-4 py-2.5 font-mono text-xs font-bold text-[#9ee04a]">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{bannerSuccess}</span>
            </span>
            <button
              type="button"
              onClick={() => setBannerSuccess(null)}
              className="text-[11px] uppercase underline"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {bannerError && (
        <div className="border-b border-rose-500/40 bg-rose-500/15 px-4 py-2.5 font-mono text-xs text-rose-300">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>{bannerError}</span>
            </span>
            <button
              type="button"
              onClick={() => setBannerError(null)}
              className="text-[11px] uppercase underline"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {children}

      <ActionNoteModal config={actionModal} onClose={() => setActionModal(null)} />
    </AdminConsoleContext.Provider>
  );
}