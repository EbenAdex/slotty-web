"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ShieldAlert,
  KeyRound,
  CheckCircle2,
  XCircle,
  Star,
  Loader2,
  Users,
  Calendar,
  Landmark,
  AlertTriangle,
  Lock,
} from "lucide-react";
import { apiRequest, ApiError, getStoredTokens, setStoredTokens } from "@/lib/api-client";
import { useAuth } from "@/components/shared/AuthProvider";
import {
  AdminDashboardDto,
  CapacityRequestDto,
  EventSummaryDto,
  HostProfileResponseDto,
  PayoutDto,
  RefundResponseDto,
  ReportDto,
  formatNairaFromMinor,
} from "@/types/api";

export default function SuperAdminConsolePage() {
  const router = useRouter();
  const { user, isLoading: authLoading } = useAuth();

  // TOTP 2FA state
  const [totpCode, setTotpCode] = useState("");
  const [mfaSecret, setMfaSecret] = useState<{ secret: string; otpauthUrl: string } | null>(null);
  const [mfaError, setMfaError] = useState<string | null>(null);
  const [verifyingMfa, setVerifyingMfa] = useState(false);

  // Admin queues
  const [tab, setTab] = useState<"EVENTS" | "HOSTS" | "PAYOUTS" | "REFUNDS" | "CAPACITY" | "REPORTS">("EVENTS");
  const [dashboard, setDashboard] = useState<AdminDashboardDto | null>(null);
  const [events, setEvents] = useState<EventSummaryDto[]>([]);
  const [hosts, setHosts] = useState<HostProfileResponseDto[]>([]);
  const [payouts, setPayouts] = useState<PayoutDto[]>([]);
  const [refunds, setRefunds] = useState<RefundResponseDto[]>([]);
  const [capacityReqs, setCapacityReqs] = useState<CapacityRequestDto[]>([]);
  const [reports, setReports] = useState<ReportDto[]>([]);

  const [loading, setLoading] = useState(true);
  const [needsMfa, setNeedsMfa] = useState(false);
  const [shortcutTriggered, setShortcutTriggered] = useState(false);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const normalizedRoles = [
    ...(Array.isArray(user?.roles) ? user.roles : []),
    ...((user as { role?: string } | null)?.role
      ? [(user as { role?: string }).role!]
      : []),
  ].map((r) => String(r).toUpperCase());

  const isAdmin =
    normalizedRoles.includes("ADMIN") || normalizedRoles.includes("SUPER_ADMIN");

  const loadAdminQueues = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const dash = await apiRequest<AdminDashboardDto>("/api/v1/admin/dashboard");
      setDashboard(dash);
      setNeedsMfa(false);

      const [evList, hostList, payList, refList, capList, repList] = await Promise.all([
        apiRequest<EventSummaryDto[]>("/api/v1/admin/events").catch(() => []),
        apiRequest<HostProfileResponseDto[]>("/api/v1/admin/hosts").catch(() => []),
        apiRequest<PayoutDto[]>("/api/v1/admin/payouts").catch(() => []),
        apiRequest<RefundResponseDto[]>("/api/v1/admin/refunds").catch(() => []),
        apiRequest<CapacityRequestDto[]>("/api/v1/admin/capacity-requests").catch(() => []),
        apiRequest<ReportDto[]>("/api/v1/admin/reports").catch(() => []),
      ]);

      setEvents(Array.isArray(evList) ? evList : []);
      setHosts(Array.isArray(hostList) ? hostList : []);
      setPayouts(Array.isArray(payList) ? payList : []);
      setRefunds(Array.isArray(refList) ? refList : []);
      setCapacityReqs(Array.isArray(capList) ? capList : []);
      setReports(Array.isArray(repList) ? repList : []);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        setNeedsMfa(true);
      } else {
        setErrorMsg(err instanceof ApiError ? err.message : "Failed to load admin console.");
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (authLoading) return;

    let triggered = false;
    try {
      triggered = window.sessionStorage.getItem("slotty_admin_trigger") === "1";
      window.sessionStorage.removeItem("slotty_admin_trigger");
    } catch {
      // Ignore storage restrictions
    }

    if (triggered) {
      setShortcutTriggered(true);
    }

    if (!user) {
      if (triggered) {
        router.replace("/login?mode=signin");
        return;
      }
      setLoading(false);
      return;
    }

    if (!isAdmin) {
      setLoading(false);
      return;
    }

    loadAdminQueues();
  }, [authLoading, user, isAdmin, loadAdminQueues, router]);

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
      setBannerMsg("Admin 2FA session verified.");
      await loadAdminQueues();
    } catch (err) {
      setMfaError(err instanceof ApiError ? err.message : "Invalid 6-digit TOTP authenticator code.");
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

  const runDecision = async (path: string, body: Record<string, unknown>, message: string) => {
    setErrorMsg(null);
    try {
      await apiRequest(path, { method: "POST", body });
      setBannerMsg(message);
      await loadAdminQueues();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Action failed.");
    }
  };

  if (authLoading || loading) {
    return (
      <div className="min-h-screen bg-[#070707] text-white flex items-center justify-center gap-2 font-mono text-xs">
        <Loader2 className="h-5 w-5 animate-spin text-[#9ee04a]" />
        <span>Loading Super-Admin Console...</span>
      </div>
    );
  }

  if (!user || !isAdmin) {
    if (user && shortcutTriggered) {
      return (
        <div className="min-h-[80vh] bg-[#070707] text-white flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-2xl border border-amber-500/40 bg-[#0f0f0f] p-6 space-y-4">
            <div className="flex items-center gap-2 text-amber-300 text-xs font-mono font-bold uppercase">
              <Lock className="h-4 w-4" />
              <span>Admin Role Required</span>
            </div>
            <p className="text-xs text-white/75 leading-relaxed">
              Signed in as <strong className="text-white">{user.email || user.fullName}</strong>,
              but this account does not have the <code className="text-[#9ee04a]">ADMIN</code> role
              assigned on the backend yet.
            </p>
            <div className="rounded-xl border border-white/10 bg-black/50 p-3 text-xs font-mono text-white/60">
              Current roles: <span className="text-white">{normalizedRoles.join(", ") || "USER"}</span>
            </div>
            <p className="text-[11px] text-white/55">
              Grant <code className="text-[#9ee04a]">"ADMIN"</code> to your user record in MongoDB
              (or via your backend seed/admin script), then log out and back in to refresh your JWT.
            </p>
            <Link
              href="/"
              className="inline-flex px-5 py-2.5 rounded-xl bg-[#9ee04a] text-black text-xs font-mono font-extrabold uppercase"
            >
              Return to Homepage
            </Link>
          </div>
        </div>
      );
    }

    return (
      <div className="min-h-[80vh] bg-[#070707] text-white flex items-center justify-center p-4">
        <div className="max-w-md w-full text-center space-y-4">
          <p className="text-xs font-mono uppercase tracking-widest text-white/40">404</p>
          <h1 className="text-2xl font-extrabold">Page Not Found</h1>
          <p className="text-xs text-white/60">
            The page you requested does not exist or has been moved.
          </p>
          <Link
            href="/"
            className="inline-flex px-5 py-2.5 rounded-xl bg-[#9ee04a] text-black text-xs font-mono font-extrabold uppercase"
          >
            Return to Homepage
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#070707] text-white py-10 px-4">
      <div className="max-w-6xl mx-auto space-y-8">
        <div className="border-b border-white/10 pb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-widest text-[#9ee04a]">
              <ShieldAlert className="h-3.5 w-3.5" />
              <span>Platform Governance &amp; Risk Engine</span>
            </p>
            <h1 className="text-3xl font-black tracking-tight mt-1">Super-Admin Console</h1>
          </div>

          <span className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-mono text-white/60">
            Shortcut: <strong className="text-[#9ee04a]">ALT + CTRL + L</strong>
          </span>
        </div>

        {bannerMsg && (
          <div className="p-4 rounded-xl border border-[#9ee04a] bg-[#9ee04a]/15 text-[#9ee04a] text-xs font-mono font-bold">
            {bannerMsg}
          </div>
        )}

        {errorMsg && (
          <div className="p-4 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-300 text-xs font-mono">
            {errorMsg}
          </div>
        )}

        {/* TOTP 2FA GATE FOR ADMIN ROUTES */}
        {needsMfa ? (
          <div className="max-w-md mx-auto rounded-2xl border border-amber-500/40 bg-[#0f0f0f] p-6 space-y-4">
            <div className="flex items-center gap-2 text-amber-300 text-xs font-mono font-bold uppercase">
              <KeyRound className="h-4 w-4" />
              <span>Admin TOTP 2FA Verification Required</span>
            </div>
            <p className="text-xs text-white/70">
              Enter your 6-digit authenticator app code to unlock admin oversight routes for 12 hours.
            </p>

            {mfaSecret && (
              <div className="p-3 rounded-xl bg-black/60 border border-white/10 text-xs font-mono space-y-1">
                <p className="text-white/50">Authenticator Secret Key:</p>
                <p className="text-[#9ee04a] font-bold select-all break-all">{mfaSecret.secret}</p>
              </div>
            )}

            {mfaError && (
              <p className="text-xs font-mono text-rose-300">{mfaError}</p>
            )}

            <form onSubmit={handleVerifyTotp} className="space-y-3">
              <input
                type="text"
                inputMode="numeric"
                autoFocus
                maxLength={6}
                required
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ""))}
                placeholder="6-digit TOTP code"
                className="w-full px-4 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm font-mono tracking-widest text-white"
              />
              <button
                type="submit"
                disabled={verifyingMfa}
                className="w-full py-3 rounded-xl bg-[#9ee04a] text-black text-xs font-mono font-extrabold uppercase"
              >
                {verifyingMfa ? "Verifying..." : "Verify 2FA & Unlock Admin"}
              </button>
            </form>

            {!mfaSecret && (
              <button
                type="button"
                onClick={handleSetupTotp}
                className="text-xs font-mono text-white/60 hover:text-[#9ee04a] underline"
              >
                First time? Enroll TOTP Authenticator
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Platform Metrics */}
            {dashboard && (
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-4">
                  <p className="text-[11px] font-mono text-white/50">Registered Users</p>
                  <p className="text-2xl font-black mt-1">{dashboard.users.totalUsers}</p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-4">
                  <p className="text-[11px] font-mono text-white/50">Live Events</p>
                  <p className="text-2xl font-black mt-1">
                    {dashboard.liveEvents} / {dashboard.totalEvents}
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-4">
                  <p className="text-[11px] font-mono text-white/50">Tickets Sold</p>
                  <p className="text-2xl font-black text-[#9ee04a] mt-1">{dashboard.ticketsSold}</p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-4">
                  <p className="text-[11px] font-mono text-white/50">Gross GMV</p>
                  <p className="text-xl font-black mt-1">
                    {formatNairaFromMinor(dashboard.grossSalesMinor)}
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-4">
                  <p className="text-[11px] font-mono text-white/50">Slotty Fee Revenue</p>
                  <p className="text-xl font-black text-[#9ee04a] mt-1">
                    {formatNairaFromMinor(dashboard.slottyFeeRevenueMinor)}
                  </p>
                </div>
              </div>
            )}

            {/* Admin Queue Tabs */}
            <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3 text-xs font-mono">
              {[
                { id: "EVENTS", label: `Events (${events.length})`, icon: Calendar },
                { id: "HOSTS", label: `Hosts (${hosts.length})`, icon: Users },
                { id: "PAYOUTS", label: `Payouts (${payouts.length})`, icon: Landmark },
                { id: "REFUNDS", label: `Refunds (${refunds.length})`, icon: XCircle },
                { id: "CAPACITY", label: `Capacity (${capacityReqs.length})`, icon: CheckCircle2 },
                { id: "REPORTS", label: `Reports (${reports.length})`, icon: AlertTriangle },
              ].map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id as typeof tab)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold uppercase ${
                      tab === t.id
                        ? "bg-[#9ee04a] text-black"
                        : "bg-white/5 text-white/75 hover:text-white"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {/* EVENTS QUEUE */}
            {tab === "EVENTS" && (
              <div className="space-y-3">
                {events.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div>
                      <p className="text-xs font-mono text-[#9ee04a]">{ev.status}</p>
                      <h3 className="text-base font-extrabold">{ev.title}</h3>
                      <p className="text-xs text-white/60">
                        Host: {ev.host?.displayName || "Host"} • City: {ev.city || "Virtual"}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {ev.status === "PENDING_REVIEW" && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              runDecision(
                                `/api/v1/admin/events/${ev.id}/review`,
                                { decision: "APPROVE" },
                                "Event approved."
                              )
                            }
                            className="px-3.5 py-2 rounded-xl bg-[#9ee04a] text-black text-xs font-mono font-bold uppercase"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              runDecision(
                                `/api/v1/admin/events/${ev.id}/review`,
                                { decision: "REJECT", note: "Requires policy review" },
                                "Event rejected."
                              )
                            }
                            className="px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-mono font-bold uppercase"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          runDecision(
                            `/api/v1/admin/events/${ev.id}/feature`,
                            { isFeatured: true, featuredRank: 1 },
                            "Event featured on homepage."
                          )
                        }
                        className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-white/20 text-xs font-mono uppercase hover:border-[#9ee04a]"
                      >
                        <Star className="h-3.5 w-3.5 text-[#9ee04a]" />
                        <span>Feature</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* HOSTS QUEUE */}
            {tab === "HOSTS" && (
              <div className="space-y-3">
                {hosts.map((h) => (
                  <div
                    key={h.id}
                    className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div>
                      <p className="text-xs font-mono text-[#9ee04a]">{h.verificationStatus}</p>
                      <h3 className="text-base font-extrabold">{h.displayName}</h3>
                      <p className="text-xs text-white/60">
                        Legal Name: {h.legalName || "Not submitted"} • Org:{" "}
                        {h.organisationName || "Individual"}
                      </p>
                    </div>
                    {h.verificationStatus === "PENDING" && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            runDecision(
                              `/api/v1/admin/hosts/${h.id}/verification`,
                              { decision: "APPROVE" },
                              "Host verified."
                            )
                          }
                          className="px-3.5 py-2 rounded-xl bg-[#9ee04a] text-black text-xs font-mono font-bold uppercase"
                        >
                          Verify Badge
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            runDecision(
                              `/api/v1/admin/hosts/${h.id}/verification`,
                              { decision: "REJECT", note: "Legal name mismatch" },
                              "Host verification rejected."
                            )
                          }
                          className="px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-mono font-bold uppercase"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* PAYOUTS QUEUE */}
            {tab === "PAYOUTS" && (
              <div className="space-y-3">
                {payouts.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div>
                      <p className="text-xs font-mono text-[#9ee04a]">
                        {p.status} • Ref #{p.reference}
                      </p>
                      <h3 className="text-base font-extrabold">
                        {formatNairaFromMinor(p.amountMinor)} → {p.accountName}
                      </h3>
                      <p className="text-xs text-white/60">
                        {p.bankName} (••••{p.accountNumberLast4})
                      </p>
                    </div>
                    {p.status === "REQUESTED" && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            runDecision(
                              `/api/v1/admin/payouts/${p.id}/decision`,
                              { decision: "APPROVE" },
                              "Payout approved and transfer triggered."
                            )
                          }
                          className="px-3.5 py-2 rounded-xl bg-[#9ee04a] text-black text-xs font-mono font-bold uppercase"
                        >
                          Approve Transfer
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            runDecision(
                              `/api/v1/admin/payouts/${p.id}/decision`,
                              { decision: "REJECT", note: "Hold review" },
                              "Payout rejected."
                            )
                          }
                          className="px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-mono font-bold uppercase"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* REFUNDS QUEUE */}
            {tab === "REFUNDS" && (
              <div className="space-y-3">
                {refunds.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div>
                      <p className="text-xs font-mono text-amber-300">
                        {r.status} • Order #{r.orderReference}
                      </p>
                      <h3 className="text-base font-extrabold">
                        {formatNairaFromMinor(r.amountMinor)} — {r.eventTitle || r.eventId}
                      </h3>
                      <p className="text-xs text-white/60">Reason: {r.reason}</p>
                    </div>
                    {r.status === "REQUESTED" && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            runDecision(
                              `/api/v1/admin/refunds/${r.id}/decision`,
                              { decision: "APPROVE" },
                              "Refund approved."
                            )
                          }
                          className="px-3.5 py-2 rounded-xl bg-[#9ee04a] text-black text-xs font-mono font-bold uppercase"
                        >
                          Approve Refund
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            runDecision(
                              `/api/v1/admin/refunds/${r.id}/decision`,
                              { decision: "REJECT", note: "Outside event refund policy" },
                              "Refund rejected."
                            )
                          }
                          className="px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-mono font-bold uppercase"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* CAPACITY REQUESTS QUEUE */}
            {tab === "CAPACITY" && (
              <div className="space-y-3">
                {capacityReqs.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div>
                      <p className="text-xs font-mono text-[#9ee04a]">{c.status}</p>
                      <h3 className="text-base font-extrabold">
                        {c.eventTitle || c.eventId} ({c.ticketTypeName || "Tier"})
                      </h3>
                      <p className="text-xs text-white/60">
                        Current: {c.currentCapacity} → Requested: {c.requestedCapacity} • Reason:{" "}
                        {c.reason}
                      </p>
                    </div>
                    {c.status === "PENDING" && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            runDecision(
                              `/api/v1/admin/capacity-requests/${c.id}/decision`,
                              { decision: "APPROVE", approvedCapacity: c.requestedCapacity },
                              "Capacity increase approved."
                            )
                          }
                          className="px-3.5 py-2 rounded-xl bg-[#9ee04a] text-black text-xs font-mono font-bold uppercase"
                        >
                          Approve ({c.requestedCapacity})
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            runDecision(
                              `/api/v1/admin/capacity-requests/${c.id}/decision`,
                              { decision: "REJECT", note: "Venue capacity limit reached" },
                              "Capacity request rejected."
                            )
                          }
                          className="px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-mono font-bold uppercase"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* REPORTS QUEUE */}
            {tab === "REPORTS" && (
              <div className="space-y-3">
                {reports.map((rep) => (
                  <div
                    key={rep.id}
                    className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div>
                      <p className="text-xs font-mono text-rose-300">
                        {rep.status} • {rep.reason}
                      </p>
                      <h3 className="text-base font-extrabold">{rep.eventTitle || rep.eventId}</h3>
                      {rep.details && <p className="text-xs text-white/60">{rep.details}</p>}
                    </div>
                    {(rep.status === "OPEN" || rep.status === "REVIEWING") && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            runDecision(
                              `/api/v1/admin/reports/${rep.id}/resolve`,
                              { status: "ACTION_TAKEN", note: "Resolved by admin" },
                              "Report marked as action taken."
                            )
                          }
                          className="px-3.5 py-2 rounded-xl bg-[#9ee04a] text-black text-xs font-mono font-bold uppercase"
                        >
                          Mark Action Taken
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            runDecision(
                              `/api/v1/admin/reports/${rep.id}/resolve`,
                              { status: "DISMISSED", note: "No policy violation" },
                              "Report dismissed."
                            )
                          }
                          className="px-3.5 py-2 rounded-xl bg-white/10 text-white text-xs font-mono font-bold uppercase"
                        >
                          Dismiss
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}