"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  BarChart3,
  Users,
  Landmark,
  ShieldCheck,
  Download,
  Send,
  Plus,
  Trash2,
  Loader2,
  CheckCircle2,
  Rocket,
  Search,
} from "lucide-react";
import {
  
  apiRequest,
  apiRequestBlob,
  ApiError,
  formatApiError,
} from "@/lib/api-client";

import { useAuth } from "@/components/shared/AuthProvider";
import { EventOperationsPanel } from "@/components/host/EventOperationsPanel";
import {
  AttendeeDto,
  BankDto,
  EventDashboardDto,
  EventSummaryDto,
  GateStaffDto,
  HostBalanceDto,
  HostOverviewDto,
  PayoutDto,
  formatNairaFromMinor,
} from "@/types/api";
import { getEffectiveEventStatus, getEffectiveTicketStatus } from "@/lib/event-expiry";
import { SlottyVerifiedBadge } from "@/components/shared/SlottyVerifiedBadge";
import { useQueryClient } from "@tanstack/react-query";
import { normalizeSocialPayload } from "@/lib/socials";

export default function HostDashboardPage() {
  const { user, isLoading: authLoading, refreshUser } = useAuth();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<"OVERVIEW" | "ATTENDEES" | "GATE_STAFF" | "PAYOUTS">("OVERVIEW");

  // Overview & Events
  const [overview, setOverview] = useState<HostOverviewDto | null>(null);
  const [events, setEvents] = useState<EventSummaryDto[]>([]);
  const [selectedEventId, setSelectedEventId] = useState("");
  const [eventDash, setEventDash] = useState<EventDashboardDto | null>(null);

  // Attendees & Messaging
  const [attendees, setAttendees] = useState<AttendeeDto[]>([]);
  const [attendeeQuery, setAttendeeQuery] = useState("");
  const [msgSubject, setMsgSubject] = useState("");
  const [msgBody, setMsgBody] = useState("");
  const [sendingMsg, setSendingMsg] = useState(false);

  // Gate Staff
  const [gateStaff, setGateStaff] = useState<GateStaffDto[]>([]);
  const [staffIdentifier, setStaffIdentifier] = useState("");
  const [staffLabel, setStaffLabel] = useState("");
  const [addingStaff, setAddingStaff] = useState(false);

  // Payouts & Bank Setup
  const [balance, setBalance] = useState<HostBalanceDto | null>(null);
  const [payouts, setPayouts] = useState<PayoutDto[]>([]);
  const [banks, setBanks] = useState<BankDto[]>([]);
  const [bankCode, setBankCode] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [legalName, setLegalName] = useState("");
  const [verificationInstagram, setVerificationInstagram] = useState("");
  const [verificationTwitter, setVerificationTwitter] = useState("");
  const [verificationTiktok, setVerificationTiktok] = useState("");
  const [verificationWebsite, setVerificationWebsite] = useState("");
  const [payoutAmountNaira, setPayoutAmountNaira] = useState("");

  const [loading, setLoading] = useState(true);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadBaseDashboard = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [ov, evList, staffList, bal, payList, bankList] = await Promise.all([
        apiRequest<HostOverviewDto>("/api/v1/host/dashboard").catch(() => null),
        apiRequest<EventSummaryDto[]>("/api/v1/host/events").catch(() => []),
        apiRequest<GateStaffDto[]>("/api/v1/host/gate-staff").catch(() => []),
        apiRequest<HostBalanceDto>("/api/v1/host/payouts/balance").catch(() => null),
        apiRequest<PayoutDto[]>("/api/v1/host/payouts").catch(() => []),
        apiRequest<BankDto[]>("/api/v1/hosts/banks").catch(() => []),
      ]);

      setOverview(ov);
      const safeEvents = Array.isArray(evList) ? evList : [];
      setEvents(safeEvents);
      if (safeEvents.length > 0 && !selectedEventId) {
        setSelectedEventId(safeEvents[0].id);
      }
      setGateStaff(Array.isArray(staffList) ? staffList : []);
      setBalance(bal);
      setPayouts(Array.isArray(payList) ? payList : []);
      const safeBanks = Array.isArray(bankList) ? bankList : [];
      setBanks(safeBanks);
      if (safeBanks.length > 0 && !bankCode) {
        setBankCode(safeBanks[0].code);
      }
    } finally {
      setLoading(false);
    }
  }, [user, selectedEventId, bankCode]);

  useEffect(() => {
    if (!authLoading && user) {
      loadBaseDashboard();
    } else if (!authLoading) {
      setLoading(false);
    }
  }, [authLoading, user, loadBaseDashboard]);

  useEffect(() => {
    const socials = user?.hostProfile?.socials;
    if (!socials) return;
    setVerificationInstagram((current) => current || socials.instagram || "");
    setVerificationTwitter((current) => current || socials.twitter || "");
    setVerificationTiktok((current) => current || socials.tiktok || "");
    setVerificationWebsite((current) => current || socials.website || "");
  }, [user]);

  const loadSelectedEventDetails = useCallback(async () => {
    if (!selectedEventId || !user) return;
    const params = new URLSearchParams();
    if (attendeeQuery.trim()) params.set("q", attendeeQuery.trim());

    const [dash, attList] = await Promise.all([
      apiRequest<EventDashboardDto>(
        `/api/v1/host/events/${encodeURIComponent(selectedEventId)}/dashboard`
      ).catch(() => null),
      apiRequest<AttendeeDto[]>(
        `/api/v1/host/events/${encodeURIComponent(selectedEventId)}/attendees?${params.toString()}`
      ).catch(() => []),
    ]);
    setEventDash(dash);
    setAttendees(Array.isArray(attList) ? attList : []);
  }, [selectedEventId, attendeeQuery, user]);

  useEffect(() => {
    loadSelectedEventDetails();
  }, [loadSelectedEventDetails]);

  const handlePublishSelected = async () => {
    if (!selectedEventId) return;
    setErrorMsg(null);
    try {
      await apiRequest(`/api/v1/host/events/${encodeURIComponent(selectedEventId)}/publish`, {
        method: "POST",
      });
      setBannerMsg("Event published live.");
      await loadBaseDashboard();
      await loadSelectedEventDetails();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Could not publish event.");
    }
  };

  const handleDownloadAttendeesCsv = async () => {
    if (!selectedEventId) return;
    setErrorMsg(null);
    try {
      const blob = await apiRequestBlob(
        `/api/v1/host/events/${encodeURIComponent(selectedEventId)}/attendees.csv`
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `slotty-attendees-${selectedEventId}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setErrorMsg(formatApiError(err, "Could not download attendee CSV."));
    }
  };


  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEventId) return;
    setSendingMsg(true);
    setErrorMsg(null);
    try {
      const res = await apiRequest<{ recipients: number; skippedUnsubscribed: number }>(
        `/api/v1/host/events/${encodeURIComponent(selectedEventId)}/messages`,
        {
          method: "POST",
          body: { subject: msgSubject.trim(), body: msgBody.trim() },
        }
      );
      setMsgSubject("");
      setMsgBody("");
      setBannerMsg(
        `Broadcast sent to ${res.recipients} ticket holder(s) (${res.skippedUnsubscribed} unsubscribed skipped).`
      );
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Failed to send message.");
    } finally {
      setSendingMsg(false);
    }
  };

  const handleAddGateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddingStaff(true);
    setErrorMsg(null);
    try {
      await apiRequest<GateStaffDto>("/api/v1/host/gate-staff", {
        method: "POST",
        body: {
          identifier: staffIdentifier.trim(),
          ...(staffLabel.trim() ? { label: staffLabel.trim() } : {}),
          allEvents: true,
        },
      });
      setStaffIdentifier("");
      setStaffLabel("");
      setBannerMsg("Gate scanner staff member added.");
      await loadBaseDashboard();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Could not add gate staff.");
    } finally {
      setAddingStaff(false);
    }
  };

  const handleRevokeStaff = async (staffId: string) => {
    try {
      await apiRequest(`/api/v1/host/gate-staff/${encodeURIComponent(staffId)}`, {
        method: "DELETE",
      });
      await loadBaseDashboard();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Failed to revoke staff access.");
    }
  };

  const handleSubmitVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      await apiRequest("/api/v1/hosts/me/verification", {
        method: "POST",
        body: {
          legalName: legalName.trim(),
          socials: normalizeSocialPayload({
            instagram: verificationInstagram,
            twitter: verificationTwitter,
            tiktok: verificationTiktok,
            website: verificationWebsite,
          }),
        },
      });
      setLegalName("");
      await refreshUser();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["auth"] }),
        queryClient.invalidateQueries({ queryKey: ["hosts"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
      ]);
      setBannerMsg("Legal identity submitted for verified badge review.");
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Verification submission failed.");
    }
  };

  const handleSaveBankAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      const res = await apiRequest<{ bankName: string; accountName: string; status: string }>(
        "/api/v1/hosts/me/bank-account",
        {
          method: "POST",
          body: { bankCode, accountNumber: accountNumber.trim() },
        }
      );
      setAccountNumber("");
      setBannerMsg(
        `NUBAN resolved: ${res.accountName} (${res.bankName}) • Status: ${res.status}.`
      );
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Bank account verification failed.");
    }
  };

  const handleRequestPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const minor = Math.round(Number(payoutAmountNaira || 0) * 100);
    if (minor <= 0) return;
    try {
      await apiRequest<PayoutDto>("/api/v1/host/payouts", {
        method: "POST",
        body: { amountMinor: minor },
      });
      setPayoutAmountNaira("");
      setBannerMsg("Payout request submitted.");
      await loadBaseDashboard();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Payout request failed.");
    }
  };

  if (authLoading || loading) {
    return (
      <div className="min-h-screen bg-[#070707] text-white flex items-center justify-center gap-2 font-mono text-xs">
        <Loader2 className="h-5 w-5 animate-spin text-[#9ee04a]" />
        <span>Loading Host Command Center...</span>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#070707] text-white flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-2xl border border-white/10 bg-[#0f0f0f] p-8 text-center space-y-4">
          <h1 className="text-xl font-extrabold">Sign In to Access Host Dashboard</h1>
          <Link
            href="/login"
            className="inline-flex px-6 py-3 rounded-xl bg-[#9ee04a] text-black text-xs font-mono font-extrabold uppercase"
          >
            Sign In
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#070707] text-white py-10 px-4">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Header */}
        <div className="border-b border-white/10 pb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-mono uppercase tracking-widest text-[#9ee04a]">
              Organizer Telemetry &amp; Settlement
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2.5">
              <h1 className="text-3xl font-black tracking-tight">
                {user.hostProfile?.displayName || user.fullName || "Host Dashboard"}
              </h1>
              {user.hostProfile && (
                <SlottyVerifiedBadge
                  variant="tag"
                  status={user.hostProfile.isVerified ? "verified" : "pending"}
                />
              )}
            </div>
          </div>

          <Link
            href="/host"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#9ee04a] text-black text-xs font-mono font-extrabold uppercase"
          >
            <Plus className="h-4 w-4" />
            <span>Create New Event</span>
          </Link>
        </div>

        {bannerMsg && (
          <div className="p-4 rounded-xl border border-[#9ee04a] bg-[#9ee04a]/15 text-[#9ee04a] text-xs font-mono font-bold flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{bannerMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div className="p-4 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-300 text-xs font-mono">
            {errorMsg}
          </div>
        )}

        {/* Portfolio KPI Cards */}
        {overview && (
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-4">
              <p className="text-[11px] font-mono uppercase text-white/50">Total Events</p>
              <p className="text-2xl font-black mt-1">{overview.totalEvents}</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-4">
              <p className="text-[11px] font-mono uppercase text-white/50">Upcoming</p>
              <p className="text-2xl font-black mt-1">{overview.upcomingEvents}</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-4">
              <p className="text-[11px] font-mono uppercase text-white/50">Tickets Sold</p>
              <p className="text-2xl font-black text-[#9ee04a] mt-1">{overview.ticketsSold}</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-4">
              <p className="text-[11px] font-mono uppercase text-white/50">Gross Sales</p>
              <p className="text-xl font-black mt-1">
                {formatNairaFromMinor(overview.grossSalesMinor)}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-4">
              <p className="text-[11px] font-mono uppercase text-white/50">Net Host Revenue</p>
              <p className="text-xl font-black text-[#9ee04a] mt-1">
                {formatNairaFromMinor(overview.netRevenueMinor)}
              </p>
            </div>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3 text-xs font-mono">
          {(
            [
              { id: "OVERVIEW", label: "Event Analytics", icon: BarChart3 },
              { id: "ATTENDEES", label: "Attendees & Broadcast", icon: Users },
              { id: "GATE_STAFF", label: "Gate Staff", icon: ShieldCheck },
              { id: "PAYOUTS", label: "NIBSS Payouts & KYC", icon: Landmark },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl font-bold uppercase transition-colors ${
                  tab === item.id
                    ? "bg-[#9ee04a] text-black"
                    : "bg-white/5 text-white/75 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Event Selector for Analytics & Attendees */}
        {(tab === "OVERVIEW" || tab === "ATTENDEES") && (
          <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex-1">
              <label className="block text-[11px] font-mono uppercase text-white/50 mb-1">
                Selected Event
              </label>
              <select
                value={selectedEventId}
                onChange={(e) => setSelectedEventId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white"
              >
                {events.length === 0 && <option value="">No events created yet</option>}
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title} ({getEffectiveEventStatus(ev)})
                  </option>
                ))}
              </select>
            </div>

            {eventDash &&
              getEffectiveEventStatus(eventDash) === "DRAFT" && (
              <button
                type="button"
                onClick={handlePublishSelected}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#9ee04a] text-black text-xs font-mono font-extrabold uppercase"
              >
                <Rocket className="h-4 w-4" />
                <span>Publish Draft Live</span>
              </button>
            )}
          </div>
        )}

        {/* TAB 1: EVENT ANALYTICS */}
        {tab === "OVERVIEW" && eventDash?.eventId === selectedEventId && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="rounded-xl border border-white/10 bg-[#0f0f0f] p-4">
                <p className="text-[11px] font-mono text-white/50">Sold / Remaining</p>
                <p className="text-xl font-black mt-1">
                  {eventDash.ticketsSold} / {eventDash.remainingCapacity}
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#0f0f0f] p-4">
                <p className="text-[11px] font-mono text-white/50">Checked In</p>
                <p className="text-xl font-black text-[#9ee04a] mt-1">{eventDash.checkedIn}</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#0f0f0f] p-4">
                <p className="text-[11px] font-mono text-white/50">Net Revenue</p>
                <p className="text-xl font-black mt-1">
                  {formatNairaFromMinor(eventDash.netRevenueMinor)}
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#0f0f0f] p-4">
                <p className="text-[11px] font-mono text-white/50">Refunded</p>
                <p className="text-xl font-black text-rose-300 mt-1">
                  {formatNairaFromMinor(eventDash.refundedMinor)}
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-6 space-y-3">
              <h2 className="text-base font-extrabold">Ticket Tier Breakdown</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="border-b border-white/10 text-white/50">
                    <tr>
                      <th className="py-2.5">Tier</th>
                      <th className="py-2.5">Price</th>
                      <th className="py-2.5">Sold</th>
                      <th className="py-2.5">Remaining</th>
                      <th className="py-2.5">Checked In</th>
                      <th className="py-2.5">Gross</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {eventDash.ticketTypes.map((tt) => (
                      <tr key={tt.ticketTypeId}>
                        <td className="py-3 font-bold text-white">{tt.name}</td>
                        <td className="py-3">{formatNairaFromMinor(tt.priceMinor)}</td>
                        <td className="py-3 text-[#9ee04a]">
                          {tt.sold} / {tt.capacity}
                        </td>
                        <td className="py-3">{tt.remaining}</td>
                        <td className="py-3">{tt.checkedIn}</td>
                        <td className="py-3">{formatNairaFromMinor(tt.grossMinor)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <EventOperationsPanel
              eventId={eventDash.eventId}
              eventTitle={eventDash.title}
              tiers={eventDash.ticketTypes.map((tier) => ({
                id: tier.ticketTypeId,
                name: tier.name,
                capacity: tier.capacity,
              }))}
            />
          </div>
        )}

        {/* TAB 2: ATTENDEES & BROADCAST */}
        {tab === "ATTENDEES" && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1">
                  <Search className="h-4 w-4 text-white/40 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    value={attendeeQuery}
                    onChange={(e) => setAttendeeQuery(e.target.value)}
                    placeholder="Search attendee name, email, or ticket ID..."
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleDownloadAttendeesCsv}
                  disabled={!selectedEventId}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/20 bg-white/5 hover:border-[#9ee04a] text-xs font-mono font-bold uppercase"
                >
                  <Download className="h-4 w-4 text-[#9ee04a]" />
                  <span>Export CSV</span>
                </button>
              </div>

              {attendees.length === 0 ? (
                <p className="text-xs text-white/55 py-4">No attendees found for this event yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs font-mono">
                    <thead className="border-b border-white/10 text-white/50">
                      <tr>
                        <th className="py-2">Holder</th>
                        <th className="py-2">Email</th>
                        <th className="py-2">Tier</th>
                        <th className="py-2">Ticket ID</th>
                        <th className="py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {attendees.map((att) => (
                        <tr key={att.ticketId}>
                          <td className="py-2.5 font-bold text-white">{att.holderName}</td>
                          <td className="py-2.5 text-white/70">{att.email}</td>
                          <td className="py-2.5">{att.ticketTypeName}</td>
                          <td className="py-2.5 text-[#9ee04a]">{att.ticketId}</td>
                          <td className="py-2.5">
                            {getEffectiveTicketStatus(att)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Email Ticket Holders */}
            <form
              onSubmit={handleSendBroadcast}
              className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-6 space-y-4"
            >
              <h2 className="text-base font-extrabold">Email All Ticket Holders (Max 3/day)</h2>
              <input
                type="text"
                required
                value={msgSubject}
                onChange={(e) => setMsgSubject(e.target.value)}
                placeholder="Subject (e.g. Gates open at 6:00 PM)"
                className="w-full px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white"
              />
              <textarea
                rows={3}
                required
                value={msgBody}
                onChange={(e) => setMsgBody(e.target.value)}
                placeholder="Write your update for ticket holders..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white"
              />
              <button
                type="submit"
                disabled={sendingMsg || !selectedEventId}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#9ee04a] text-black text-xs font-mono font-extrabold uppercase"
              >
                <Send className="h-4 w-4" />
                <span>{sendingMsg ? "Sending..." : "Send Attendee Broadcast"}</span>
              </button>
            </form>
          </div>
        )}

        {/* TAB 3: GATE STAFF */}
        {tab === "GATE_STAFF" && (
          <div className="space-y-6">
            <form
              onSubmit={handleAddGateStaff}
              className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-6 space-y-4"
            >
              <h2 className="text-base font-extrabold">Assign Scan-Only Gate Staff</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <input
                  type="text"
                  required
                  value={staffIdentifier}
                  onChange={(e) => setStaffIdentifier(e.target.value)}
                  placeholder="Staff email or phone (e.g. gate1@example.com)"
                  className="px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white"
                />
                <input
                  type="text"
                  value={staffLabel}
                  onChange={(e) => setStaffLabel(e.target.value)}
                  placeholder="Gate label (e.g. VIP North Gate)"
                  className="px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white"
                />
              </div>
              <button
                type="submit"
                disabled={addingStaff}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#9ee04a] text-black text-xs font-mono font-extrabold uppercase"
              >
                <Plus className="h-4 w-4" />
                <span>{addingStaff ? "Adding..." : "Grant Gate Scanner Access"}</span>
              </button>
            </form>

            <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-6 space-y-3">
              <h3 className="text-sm font-mono uppercase text-white/60">Active Gate Staff</h3>
              {gateStaff.length === 0 ? (
                <p className="text-xs text-white/55">No gate staff assigned yet.</p>
              ) : (
                <div className="divide-y divide-white/10">
                  {gateStaff.map((s) => (
                    <div key={s.id} className="py-3 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-bold text-white">
                          {s.name || s.email || s.phone}
                        </p>
                        <p className="text-xs font-mono text-white/55">
                          {s.label || "General Gate"} •{" "}
                          {s.allEvents ? "All Events" : `${s.eventIds.length} Event(s)`}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRevokeStaff(s.id)}
                        className="p-2 rounded-lg text-rose-400 hover:bg-rose-500/15"
                        aria-label="Revoke gate staff"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: NIBSS PAYOUTS & KYC */}
        {tab === "PAYOUTS" && (
          <div className="space-y-6">
            {balance && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-2xl border border-[#9ee04a]/40 bg-[#0f0f0f] p-5">
                  <p className="text-xs font-mono uppercase text-[#9ee04a]">Available to Withdraw</p>
                  <p className="text-2xl font-black mt-1">
                    {formatNairaFromMinor(balance.availableMinor)}
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-5">
                  <p className="text-xs font-mono uppercase text-white/50">Pending Release</p>
                  <p className="text-2xl font-black mt-1">
                    {formatNairaFromMinor(balance.pendingReleaseMinor)}
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-5">
                  <p className="text-xs font-mono uppercase text-white/50">Total Paid Out</p>
                  <p className="text-2xl font-black mt-1">
                    {formatNairaFromMinor(balance.paidOutMinor)}
                  </p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Legal Identity Verification */}
              <form
                onSubmit={handleSubmitVerification}
                className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-6 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-extrabold">1. Legal Identity Verification</h2>
                  <span className="px-2.5 py-0.5 rounded bg-white/10 text-[10px] font-mono uppercase text-[#9ee04a]">
                    {user.hostProfile?.verificationStatus || "UNVERIFIED"}
                  </span>
                </div>
                <p className="text-xs text-white/60">
                  Your NUBAN payout bank account name must match your submitted legal name.
                </p>
                <input
                  type="text"
                  required
                  value={legalName}
                  onChange={(e) => setLegalName(e.target.value)}
                  placeholder="Full Legal Name (as on BVN / Bank Account)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={verificationInstagram}
                    onChange={(e) => setVerificationInstagram(e.target.value)}
                    placeholder="Instagram (@handle)"
                    className="w-full rounded-xl border border-white/15 bg-[#161616] px-3.5 py-2 text-xs font-mono text-white"
                  />
                  <input
                    type="text"
                    value={verificationTwitter}
                    onChange={(e) => setVerificationTwitter(e.target.value)}
                    placeholder="X / Twitter (@handle)"
                    className="w-full rounded-xl border border-white/15 bg-[#161616] px-3.5 py-2 text-xs font-mono text-white"
                  />
                  <input
                    type="text"
                    value={verificationTiktok}
                    onChange={(e) => setVerificationTiktok(e.target.value)}
                    placeholder="TikTok (@handle)"
                    className="w-full rounded-xl border border-white/15 bg-[#161616] px-3.5 py-2 text-xs font-mono text-white"
                  />
                  <input
                    type="text"
                    value={verificationWebsite}
                    onChange={(e) => setVerificationWebsite(e.target.value)}
                    placeholder="Website (https://...)"
                    className="w-full rounded-xl border border-white/15 bg-[#161616] px-3.5 py-2 text-xs font-mono text-white"
                  />
                </div>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-white text-black hover:bg-[#9ee04a] text-xs font-mono font-extrabold uppercase"
                >
                  Submit Legal Name
                </button>
              </form>

              {/* NIBSS Bank Account Setup */}
              <form
                onSubmit={handleSaveBankAccount}
                className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-6 space-y-4"
              >
                <h2 className="text-base font-extrabold">2. NIBSS Payout Bank Account</h2>
                <select
                  value={bankCode}
                  onChange={(e) => setBankCode(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white"
                >
                  {banks.map((b, idx) => (
            <option key={`${b.code}-${idx}`} value={b.code}>
                      {b.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  maxLength={10}
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ""))}
                  placeholder="10-digit NUBAN Account Number"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm font-mono text-white"
                />
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#9ee04a] text-black text-xs font-mono font-extrabold uppercase"
                >
                  Verify &amp; Link Bank Account
                </button>
              </form>
            </div>

            {/* Request Payout */}
            <form
              onSubmit={handleRequestPayout}
              className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4"
            >
              <div className="flex-1">
                <label className="block text-xs font-mono font-bold mb-1.5">
                  Request Payout Amount (NGN)
                </label>
                <input
                  type="number"
                  min="100"
                  step="100"
                  required
                  value={payoutAmountNaira}
                  onChange={(e) => setPayoutAmountNaira(e.target.value)}
                  placeholder="e.g. 25000"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white"
                />
              </div>
              <button
                type="submit"
                className="px-6 py-3 rounded-xl bg-[#9ee04a] text-black text-xs font-mono font-extrabold uppercase"
              >
                Request NIBSS Settlement
              </button>
            </form>

            {/* Payout History */}
            {payouts.length > 0 && (
              <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-6 space-y-3">
                <h3 className="text-sm font-mono uppercase text-white/60">Payout History</h3>
                <div className="divide-y divide-white/10 text-xs font-mono">
                  {payouts.map((p) => (
                    <div key={p.id} className="py-3 flex items-center justify-between">
                      <div>
                        <p className="font-bold text-white">
                          {formatNairaFromMinor(p.amountMinor)} • {p.bankName} (••••
                          {p.accountNumberLast4})
                        </p>
                        <p className="text-white/50">Ref: {p.reference}</p>
                      </div>
                      <span className="px-2.5 py-1 rounded bg-white/10 text-[#9ee04a] font-bold">
                        {p.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}