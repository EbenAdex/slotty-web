"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  BarChart3,
  Edit3,
  Ticket,
  Users,
  Mail,
  ShieldCheck,
  Send,
  RotateCcw,
  Ban,
  Plus,
  Download,
  Search,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ArrowUpCircle,
} from "lucide-react";
import { formatApiError } from "@/lib/api-client";
import { downloadProtectedFile } from "@/lib/download-file";
import { formatNairaFromMinor } from "@/types/api";
import { getEffectiveEventStatus, getEffectiveTicketStatus } from "@/lib/event-expiry";
import {
  getHostEventDetail,
  updateHostEvent,
  publishHostEvent,
  unpublishHostEvent,
  cancelHostEvent,
  createHostTicketType,
  updateHostTicketType,
  requestTicketTypeCapacity,
  getHostCapacityRequests,
  getHostEventDashboard,
  getHostEventAttendees,
  sendHostEventMessage,
  getHostGateStaff,
  addHostGateStaff,
  updateHostGateStaffScope,
  deleteHostGateStaff,
  HostEventDetailDto,
  HostEventDashboardDto,
  HostTicketTypeDto,
  HostAttendeeDto,
  CapacityRequestItemDto,
  HostGateStaffDto,
} from "@/lib/slotty-host-events";

type TabKey =
  | "overview"
  | "details"
  | "tiers"
  | "attendees"
  | "messages"
  | "staff";

function toLocalDatetimeInput(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export default function HostEventManagePage() {
  const params = useParams<{ eventId: string }>();
  const eventId = params?.eventId || "";

  const [tab, setTab] = useState<TabKey>("overview");
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [bannerErr, setBannerErr] = useState<string | null>(null);

  const [event, setEvent] = useState<HostEventDetailDto | null>(null);
  const [dashboard, setDashboard] = useState<HostEventDashboardDto | null>(null);
  const [capacityRequests, setCapacityRequests] = useState<CapacityRequestItemDto[]>([]);
  const [attendees, setAttendees] = useState<HostAttendeeDto[]>([]);
  const [attendeeSearch, setAttendeeSearch] = useState("");
  const [gateStaff, setGateStaff] = useState<HostGateStaffDto[]>([]);

  // Event details edit form
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [description, setDescription] = useState("");
  const [venueName, setVenueName] = useState("");
  const [venueAddress, setVenueAddress] = useState("");
  const [city, setCity] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [isOnline, setIsOnline] = useState(false);
  const [onlineUrl, setOnlineUrl] = useState("");

  // New ticket tier form
  const [newTierName, setNewTierName] = useState("");
  const [newTierPriceNaira, setNewTierPriceNaira] = useState("0");
  const [newTierCapacity, setNewTierCapacity] = useState("50");
  const [newTierMaxOrder, setNewTierMaxOrder] = useState("5");

  // Inline edit ticket tier
  const [editingTierId, setEditingTierId] = useState<string | null>(null);
  const [editTierName, setEditTierName] = useState("");
  const [editTierPriceNaira, setEditTierPriceNaira] = useState("0");
  const [editTierCapacity, setEditTierCapacity] = useState("50");

  // Capacity increase request modal
  const [capModalTier, setCapModalTier] = useState<HostTicketTypeDto | null>(null);
  const [capTarget, setCapTarget] = useState("");
  const [capReason, setCapReason] = useState("");

  // Cancel event modal
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState("");

  // Broadcast message form
  const [msgSubject, setMsgSubject] = useState("");
  const [msgBody, setMsgBody] = useState("");

  // Gate staff add form
  const [staffEmail, setStaffEmail] = useState("");
  const [staffAllEvents, setStaffAllEvents] = useState(false);

  const loadAll = useCallback(async () => {
    if (!eventId) return;
    setLoading(true);
    try {
      const [ev, dash, caps, staff] = await Promise.all([
        getHostEventDetail(eventId),
        getHostEventDashboard(eventId).catch(() => null),
        getHostCapacityRequests().catch(() => []),
        getHostGateStaff().catch(() => []),
      ]);

      setEvent(ev);
      setDashboard(dash);
      setCapacityRequests(caps);
      setGateStaff(staff);

      setTitle(ev.title || "");
      setSummary(ev.summary || "");
      setDescription(ev.description || "");
      setVenueName(ev.venueName || "");
      setVenueAddress(ev.venueAddress || "");
      setCity(ev.city || "");
      setStartsAt(toLocalDatetimeInput(ev.startsAt));
      setEndsAt(toLocalDatetimeInput(ev.endsAt));
      setIsOnline(Boolean(ev.isOnline));
      setOnlineUrl(ev.onlineUrl || "");
    } catch (err) {
      setBannerErr(formatApiError(err, "Could not load event workspace."));
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  const loadAttendees = useCallback(
    async (query?: string) => {
      if (!eventId) return;
      try {
        const list = await getHostEventAttendees(eventId, query);
        setAttendees(list);
      } catch {
        setAttendees([]);
      }
    },
    [eventId]
  );

  useEffect(() => {
    loadAll();
    loadAttendees();
  }, [loadAll, loadAttendees]);

  const runAction = async (key: string, fn: () => Promise<void>, successText: string) => {
    setBannerErr(null);
    setBannerMsg(null);
    setBusyAction(key);
    try {
      await fn();
      setBannerMsg(successText);
      await loadAll();
    } catch (err) {
      setBannerErr(formatApiError(err, "Action failed."));
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    await runAction(
      "save-details",
      async () => {
        await updateHostEvent(eventId, {
          title: title.trim(),
          summary: summary.trim() || undefined,
          description: description.trim() || undefined,
          venueName: venueName.trim() || undefined,
          venueAddress: venueAddress.trim() || undefined,
          city: city.trim() || undefined,
          startsAt: startsAt ? new Date(startsAt).toISOString() : undefined,
          endsAt: endsAt ? new Date(endsAt).toISOString() : undefined,
          isOnline,
          onlineUrl: isOnline ? onlineUrl.trim() || undefined : undefined,
        });
      },
      "Event details updated."
    );
  };

  const handleCreateTier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTierName.trim()) return;
    await runAction(
      "create-tier",
      async () => {
        await createHostTicketType(eventId, {
          name: newTierName.trim(),
          priceMinor: Math.max(0, Math.round(Number(newTierPriceNaira || 0) * 100)),
          capacity: Math.max(1, Number(newTierCapacity || 1)),
          maxPerOrder: Math.max(1, Number(newTierMaxOrder || 5)),
        });
        setNewTierName("");
        setNewTierPriceNaira("0");
        setNewTierCapacity("50");
      },
      "New ticket tier added."
    );
  };

  const startEditingTier = (tier: HostTicketTypeDto) => {
    setEditingTierId(tier.id);
    setEditTierName(tier.name);
    setEditTierPriceNaira(String((tier.priceMinor || 0) / 100));
    setEditTierCapacity(String(tier.capacity || 1));
  };

  const handleSaveTier = async (tierId: string) => {
    const tier = tiers.find((item) => item.id === tierId);
    const nextCapacity = Math.max(1, Math.floor(Number(editTierCapacity || 1)));
    if (isPublished && tier && nextCapacity > (tier.capacity ?? 0)) {
      setBannerErr(
        "Published tier capacity is locked. Use Request Capacity to ask for more seats."
      );
      return;
    }

    await runAction(
      `edit-tier-${tierId}`,
      async () => {
        await updateHostTicketType(eventId, tierId, {
          name: editTierName.trim(),
          priceMinor: Math.max(0, Math.round(Number(editTierPriceNaira || 0) * 100)),
          capacity: nextCapacity,
        });
        setEditingTierId(null);
      },
      "Ticket tier updated."
    );
  };

  const handleRequestCapacity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!capModalTier || !capReason.trim()) return;
    await runAction(
      "req-capacity",
      async () => {
        await requestTicketTypeCapacity(eventId, capModalTier.id, {
          requestedCapacity: Number(capTarget),
          reason: capReason.trim(),
        });
        setCapModalTier(null);
        setCapTarget("");
        setCapReason("");
      },
      "Capacity increase request submitted for admin review."
    );
  };

  const handleCancelEventConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    await runAction(
      "cancel-event",
      async () => {
        await cancelHostEvent(eventId, cancelReason.trim() || undefined);
        setShowCancelModal(false);
        setCancelReason("");
      },
      "Event cancelled."
    );
  };

  const handleExportCsv = async () => {
    setBannerErr(null);
    setBusyAction("export-csv");
    try {
      await downloadProtectedFile(
        `/api/v1/host/events/${encodeURIComponent(eventId)}/attendees.csv`,
        `slotty-attendees-${eventId.slice(-6)}.csv`
      );
    } catch (err) {
      setBannerErr(formatApiError(err, "CSV export failed."));
    } finally {
      setBusyAction(null);
    }
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgSubject.trim() || !msgBody.trim()) return;
    await runAction(
      "send-broadcast",
      async () => {
        await sendHostEventMessage(eventId, {
          subject: msgSubject.trim(),
          body: msgBody.trim(),
        });
        setMsgSubject("");
        setMsgBody("");
      },
      "Broadcast email queued for all ticket holders."
    );
  };

  
  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffEmail.trim()) return;
    await runAction(
      "add-staff",
      async () => {
        await addHostGateStaff({
          identifier: staffEmail.trim(),
          allEvents: staffAllEvents,
          eventIds: staffAllEvents ? undefined : [eventId],
        });
        setStaffEmail("");
      },
      "Gate staff member assigned."
    );
  };

  const handleToggleStaffScope = async (staff: HostGateStaffDto) => {
    const currentlyAssigned =
      Boolean(staff.allEvents) || (staff.eventIds || []).includes(eventId);
    const nextEventIds = currentlyAssigned
      ? (staff.eventIds || []).filter((id) => id !== eventId)
      : Array.from(new Set([...(staff.eventIds || []), eventId]));

    await runAction(
      `scope-${staff.id}`,
      async () => {
        await updateHostGateStaffScope(staff.id, {
          allEvents: false,
          eventIds: nextEventIds,
        });
      },
      "Gate staff event scope updated."
    );
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#070707] text-white flex items-center justify-center gap-2 text-xs font-mono text-white/60">
        <Loader2 className="h-5 w-5 animate-spin text-[#9ee04a]" />
        <span>Loading event command center...</span>
      </div>
    );
  }

  if (!event) {
    return (
      <div className="min-h-screen bg-[#070707] text-white flex flex-col items-center justify-center gap-3 px-4">
        <AlertCircle className="h-8 w-8 text-rose-400" />
        <p className="text-sm font-mono text-rose-300">
          {bannerErr || "Event not found."}
        </p>
        <Link
          href="/host"
          className="rounded-xl bg-[#9ee04a] px-4 py-2 text-xs font-mono font-extrabold uppercase text-black"
        >
          Back to Host Studio
        </Link>
      </div>
    );
  }

  const tiers = event.ticketTypes || event.tiers || [];
  const statusUpper = getEffectiveEventStatus(event);
  const isPublished =
    statusUpper === "PUBLISHED" ||
    statusUpper === "LIVE" ||
    statusUpper === "PENDING_REVIEW";
  const soldTotal =
    dashboard?.ticketsSold ?? dashboard?.totalSold ?? 0;
  const capacityTotal =
    dashboard?.totalCapacity ??
    tiers.reduce((acc, t) => acc + (t.capacity || 0), 0);
  const revenueTotal =
    dashboard?.netRevenueMinor ??
    dashboard?.grossRevenueMinor ??
    dashboard?.revenueMinor ??
    0;
  const checkedInTotal =
    dashboard?.checkedInCount ?? dashboard?.scannedCount ?? 0;

  return (
    <div className="min-h-screen bg-[#070707] text-white py-8 px-4">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Top Navigation & Lifecycle Controls */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <Link
              href="/host"
              className="inline-flex items-center gap-1.5 text-xs font-mono text-white/60 hover:text-[#9ee04a]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to My Events</span>
            </Link>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
                {event.title}
              </h1>
              <span className="rounded-full border border-[#9ee04a]/40 bg-[#9ee04a]/15 px-3 py-0.5 text-[11px] font-mono font-bold uppercase text-[#9ee04a]">
                {statusUpper}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {statusUpper === "DRAFT" && (
              <button
                type="button"
                disabled={busyAction === "publish"}
                onClick={() =>
                  runAction(
                    "publish",
                    async () => {
                      await publishHostEvent(eventId);
                    },
                    "Event submitted / published."
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] px-4 py-2 text-xs font-mono font-extrabold uppercase text-black"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{busyAction === "publish" ? "Publishing..." : "Publish Event"}</span>
              </button>
            )}

            {(statusUpper === "PUBLISHED" ||
              statusUpper === "LIVE" ||
              statusUpper === "PENDING_REVIEW") && (
              <button
                type="button"
                disabled={busyAction === "unpublish"}
                onClick={() =>
                  runAction(
                    "unpublish",
                    async () => {
                      await unpublishHostEvent(eventId);
                    },
                    "Event returned to draft."
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 hover:border-[#9ee04a] px-3.5 py-2 text-xs font-mono font-bold uppercase text-white"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#9ee04a]" />
                <span>Unpublish</span>
              </button>
            )}

            {statusUpper !== "CANCELLED" && (
              <button
                type="button"
                onClick={() => setShowCancelModal(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 px-3.5 py-2 text-xs font-mono font-bold uppercase text-rose-300"
              >
                <Ban className="h-3.5 w-3.5" />
                <span>Cancel Event</span>
              </button>
            )}
          </div>
        </div>

        {bannerErr && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs font-mono text-rose-300 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{bannerErr}</span>
          </div>
        )}
        {bannerMsg && (
          <div className="rounded-xl border border-[#9ee04a]/40 bg-[#9ee04a]/10 p-3.5 text-xs font-mono text-[#9ee04a] flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{bannerMsg}</span>
          </div>
        )}

        {/* Section Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3">
          {(
            [
              { key: "overview", label: "Overview", icon: BarChart3 },
              { key: "details", label: "Event Details", icon: Edit3 },
              { key: "tiers", label: `Tiers & Capacity (${tiers.length})`, icon: Ticket },
              { key: "attendees", label: `Attendees (${attendees.length})`, icon: Users },
              { key: "messages", label: "Email Blast", icon: Mail },
              { key: "staff", label: `Gate Staff (${gateStaff.length})`, icon: ShieldCheck },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-mono font-bold uppercase transition ${
                  active
                    ? "bg-[#9ee04a] text-black"
                    : "border border-white/10 bg-[#0f0f0f] text-white/70 hover:text-white"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: LIVE EVENT DASHBOARD */}
        {tab === "overview" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 space-y-1">
                <p className="text-[11px] font-mono uppercase text-white/50">
                  Tickets Sold
                </p>
                <p className="text-2xl font-black text-white">
                  {soldTotal}{" "}
                  <span className="text-xs font-mono text-white/50">
                    / {capacityTotal}
                  </span>
                </p>
              </div>
              <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 space-y-1">
                <p className="text-[11px] font-mono uppercase text-white/50">
                  Net Ticket Revenue
                </p>
                <p className="text-2xl font-black text-[#9ee04a]">
                  {formatNairaFromMinor(revenueTotal)}
                </p>
              </div>
              <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 space-y-1">
                <p className="text-[11px] font-mono uppercase text-white/50">
                  Remaining Capacity
                </p>
                <p className="text-2xl font-black text-white">
                  {dashboard?.remainingCapacity ?? Math.max(0, capacityTotal - soldTotal)}
                </p>
              </div>
              <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 space-y-1">
                <p className="text-[11px] font-mono uppercase text-white/50">
                  Gate Check-Ins
                </p>
                <p className="text-2xl font-black text-white">
                  {checkedInTotal}{" "}
                  <span className="text-xs font-mono text-white/50">
                    / {soldTotal}
                  </span>
                </p>
              </div>
            </div>

            {dashboard?.byTier && dashboard.byTier.length > 0 && (
              <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 space-y-3">
                <h2 className="text-sm font-extrabold font-mono uppercase">
                  Inventory Breakdown by Tier
                </h2>
                <div className="space-y-2.5">
                  {dashboard.byTier.map((row, i) => (
                    <div
                      key={row.ticketTypeId || i}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#161616] px-4 py-3 text-xs font-mono"
                    >
                      <span className="font-bold text-white">{row.name}</span>
                      <span className="text-white/70">
                        Sold: <strong className="text-[#9ee04a]">{row.sold}</strong> /{" "}
                        {row.capacity}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: EDIT EVENT DETAILS */}
        {tab === "details" && (
          <form
            onSubmit={handleSaveDetails}
            className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-6 space-y-4"
          >
            <h2 className="text-base font-extrabold">Edit Event Details</h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-mono text-white/70 mb-1">
                  Event Title *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#171717] p-3 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-mono text-white/70 mb-1">
                  Summary / Tagline
                </label>
                <input
                  type="text"
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#171717] p-3 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-mono text-white/70 mb-1">
                  Description
                </label>
                <textarea
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#171717] p-3 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-mono text-white/70 mb-1">
                  Starts At
                </label>
                <input
                  type="datetime-local"
                  value={startsAt}
                  onChange={(e) => setStartsAt(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#171717] p-3 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-mono text-white/70 mb-1">
                  Ends At
                </label>
                <input
                  type="datetime-local"
                  value={endsAt}
                  onChange={(e) => setEndsAt(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#171717] p-3 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-mono text-white/70 mb-1">
                  Venue Name
                </label>
                <input
                  type="text"
                  value={venueName}
                  onChange={(e) => setVenueName(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#171717] p-3 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-mono text-white/70 mb-1">
                  City
                </label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#171717] p-3 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                />
              </div>

              <div className="md:col-span-2 flex items-center gap-2.5">
                <input
                  id="is-online-toggle"
                  type="checkbox"
                  checked={isOnline}
                  onChange={(e) => setIsOnline(e.target.checked)}
                  className="h-4 w-4 accent-[#9ee04a]"
                />
                <label
                  htmlFor="is-online-toggle"
                  className="text-xs font-mono text-white/80"
                >
                  This is an online / virtual event
                </label>
              </div>

              {isOnline && (
                <div className="md:col-span-2">
                  <label className="block text-xs font-mono text-white/70 mb-1">
                    Virtual Stream / Meeting URL (Visible only to ticket holders)
                  </label>
                  <input
                    type="url"
                    value={onlineUrl}
                    onChange={(e) => setOnlineUrl(e.target.value)}
                    placeholder="https://meet.google.com/..."
                    className="w-full rounded-xl border border-white/15 bg-[#171717] p-3 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                  />
                </div>
              )}
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={busyAction === "save-details"}
                className="rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] px-5 py-2.5 text-xs font-mono font-extrabold uppercase text-black"
              >
                {busyAction === "save-details" ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        )}

        {/* TAB 3: TICKET TIERS & CAPACITY REQUESTS */}
        {tab === "tiers" && (
          <div className="space-y-6">
            {/* Existing Tiers */}
            <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-6 space-y-4">
              <h2 className="text-base font-extrabold">Ticket Tiers</h2>
              {tiers.length === 0 ? (
                <p className="text-xs font-mono text-white/55">
                  No ticket types created yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {tiers.map((tier) => {
                    const isEditing = editingTierId === tier.id;
                    return (
                      <div
                        key={tier.id}
                        className="rounded-xl border border-white/10 bg-[#161616] p-4 flex flex-wrap items-center justify-between gap-3"
                      >
                        {isEditing ? (
                          <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <input
                              type="text"
                              value={editTierName}
                              onChange={(e) => setEditTierName(e.target.value)}
                              className="rounded-lg border border-white/15 bg-[#0f0f0f] px-3 py-2 text-xs text-white"
                            />
                            <input
                              type="number"
                              min={0}
                              value={editTierPriceNaira}
                              onChange={(e) => setEditTierPriceNaira(e.target.value)}
                              placeholder="Price (₦)"
                              className="rounded-lg border border-white/15 bg-[#0f0f0f] px-3 py-2 text-xs text-white"
                            />
                            <input
                              type="number"
                              min={Math.max(1, tier.soldCount ?? 0)}
                              max={isPublished ? tier.capacity : undefined}
                              value={editTierCapacity}
                              onChange={(e) => setEditTierCapacity(e.target.value)}
                              placeholder="Capacity"
                              className="rounded-lg border border-white/15 bg-[#0f0f0f] px-3 py-2 text-xs text-white"
                            />
                            {isPublished && (
                              <p className="text-[11px] text-amber-300/80 sm:col-span-3">
                                Locked after publish — use Request Capacity to increase.
                              </p>
                            )}
                          </div>
                        ) : (
                          <div className="space-y-0.5">
                            <p className="text-sm font-extrabold">{tier.name}</p>
                            <p className="text-xs font-mono text-white/60">
                              Price:{" "}
                              <span className="text-[#9ee04a]">
                                {tier.priceMinor === 0
                                  ? "FREE"
                                  : formatNairaFromMinor(tier.priceMinor)}
                              </span>{" "}
                              • Capacity:{" "}
                              <span className="text-white">
                                {tier.soldCount ?? 0} / {tier.capacity}
                              </span>
                            </p>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2">
                          {isEditing ? (
                            <>
                              <button
                                type="button"
                                disabled={busyAction === `edit-tier-${tier.id}`}
                                onClick={() => handleSaveTier(tier.id)}
                                className="rounded-lg bg-[#9ee04a] px-3 py-1.5 text-xs font-mono font-extrabold uppercase text-black"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingTierId(null)}
                                className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-mono uppercase text-white/70"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => startEditingTier(tier)}
                                className="rounded-lg border border-white/15 bg-white/5 hover:border-white/30 px-3 py-1.5 text-xs font-mono font-bold uppercase text-white"
                              >
                                Edit Tier
                              </button>
                              {isPublished && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCapModalTier(tier);
                                    setCapTarget(String((tier.capacity || 50) + 50));
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#9ee04a]/40 bg-[#9ee04a]/10 px-3 py-1.5 text-xs font-mono font-bold uppercase text-[#9ee04a]"
                                >
                                  <ArrowUpCircle className="h-3.5 w-3.5" />
                                  <span>Request Capacity</span>
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Add Ticket Tier */}
            <form
              onSubmit={handleCreateTier}
              className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-6 space-y-4"
            >
              <h3 className="text-sm font-extrabold font-mono uppercase">
                Add New Ticket Type
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <input
                  type="text"
                  required
                  value={newTierName}
                  onChange={(e) => setNewTierName(e.target.value)}
                  placeholder="Tier Name (e.g. VIP)"
                  className="rounded-xl border border-white/15 bg-[#171717] p-3 text-xs text-white"
                />
                <input
                  type="number"
                  min={0}
                  required
                  value={newTierPriceNaira}
                  onChange={(e) => setNewTierPriceNaira(e.target.value)}
                  placeholder="Price in Naira (0 = Free)"
                  className="rounded-xl border border-white/15 bg-[#171717] p-3 text-xs text-white"
                />
                <input
                  type="number"
                  min={1}
                  required
                  value={newTierCapacity}
                  onChange={(e) => setNewTierCapacity(e.target.value)}
                  placeholder="Capacity"
                  className="rounded-xl border border-white/15 bg-[#171717] p-3 text-xs text-white"
                />
                <input
                  type="number"
                  min={1}
                  required
                  value={newTierMaxOrder}
                  onChange={(e) => setNewTierMaxOrder(e.target.value)}
                  placeholder="Max per Order"
                  className="rounded-xl border border-white/15 bg-[#171717] p-3 text-xs text-white"
                />
              </div>
              <button
                type="submit"
                disabled={busyAction === "create-tier"}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] px-4 py-2 text-xs font-mono font-extrabold uppercase text-black"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Tier</span>
              </button>
            </form>

            {/* Capacity Requests History */}
            <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-6 space-y-3">
              <h3 className="text-sm font-extrabold font-mono uppercase">
                My Capacity Requests ({capacityRequests.length})
              </h3>
              {capacityRequests.length === 0 ? (
                <p className="text-xs font-mono text-white/50">
                  No capacity increase requests submitted yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {capacityRequests.map((req) => (
                    <div
                      key={req.id}
                      className="rounded-xl border border-white/10 bg-[#161616] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs font-mono"
                    >
                      <div>
                        <p className="text-white font-bold">
                          {req.ticketTypeName || req.eventTitle || "Ticket Tier"} →{" "}
                          <span className="text-[#9ee04a]">
                            {req.requestedCapacity} seats
                          </span>
                        </p>
                        {req.reason && (
                          <p className="text-white/55 text-[11px]">{req.reason}</p>
                        )}
                      </div>
                      <span className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-bold uppercase text-[#9ee04a]">
                        {req.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: ATTENDEES & CSV EXPORT */}
        {tab === "attendees" && (
          <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  loadAttendees(attendeeSearch);
                }}
                className="flex flex-1 min-w-[240px] gap-2"
              >
                <div className="relative flex-1">
                  <Search className="h-3.5 w-3.5 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={attendeeSearch}
                    onChange={(e) => setAttendeeSearch(e.target.value)}
                    placeholder="Search attendee name, email, or pass code..."
                    className="w-full rounded-xl border border-white/15 bg-[#171717] pl-9 pr-3 py-2 text-xs text-white focus:border-[#9ee04a] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-mono font-bold uppercase text-white"
                >
                  Search
                </button>
              </form>

              <button
                type="button"
                disabled={busyAction === "export-csv"}
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] px-4 py-2 text-xs font-mono font-extrabold uppercase text-black"
              >
                <Download className="h-3.5 w-3.5" />
                <span>
                  {busyAction === "export-csv" ? "Exporting..." : "Export CSV"}
                </span>
              </button>
            </div>

            {attendees.length === 0 ? (
              <p className="text-xs font-mono text-white/55 py-6 text-center">
                No attendees match this filter yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="border-b border-white/10 text-white/50 uppercase">
                    <tr>
                      <th className="py-2.5 pr-4">Code</th>
                      <th className="py-2.5 pr-4">Attendee</th>
                      <th className="py-2.5 pr-4">Tier</th>
                      <th className="py-2.5 pr-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {attendees.map((att, idx) => (
                      <tr key={att.ticketId || att.id || idx}>
                        <td className="py-3 pr-4 text-[#9ee04a] font-bold">
                          {att.code || (att.ticketId || att.id || "").slice(-8)}
                        </td>
                        <td className="py-3 pr-4">
                          <div className="text-white font-bold">
                            {att.attendeeName || att.buyerName || "Guest"}
                          </div>
                          <div className="text-[11px] text-white/55">
                            {att.attendeeEmail || att.buyerEmail}
                          </div>
                        </td>
                        <td className="py-3 pr-4 text-white/80">
                          {att.tierName || att.ticketTypeName || "Standard"}
                        </td>
                        <td className="py-3 pr-4 uppercase text-white/80">
                          {getEffectiveTicketStatus(att)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 5: EMAIL ALL TICKET HOLDERS */}
        {tab === "messages" && (
          <form
            onSubmit={handleSendBroadcast}
            className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-6 space-y-4"
          >
            <div>
              <h2 className="text-base font-extrabold">Message All Ticket Holders</h2>
              <p className="text-xs text-white/60 mt-0.5">
                Send schedule updates, venue instructions, or stream reminders directly to
                verified attendees.
              </p>
            </div>

            <div>
              <label className="block text-xs font-mono text-white/70 mb-1">
                Subject *
              </label>
              <input
                type="text"
                required
                value={msgSubject}
                onChange={(e) => setMsgSubject(e.target.value)}
                placeholder="Important update regarding gate opening times..."
                className="w-full rounded-xl border border-white/15 bg-[#171717] p-3 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-mono text-white/70 mb-1">
                Message Body *
              </label>
              <textarea
                rows={5}
                required
                value={msgBody}
                onChange={(e) => setMsgBody(e.target.value)}
                placeholder="Write your announcement to attendees..."
                className="w-full rounded-xl border border-white/15 bg-[#171717] p-3 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={busyAction === "send-broadcast"}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] px-5 py-2.5 text-xs font-mono font-extrabold uppercase text-black"
            >
              <Send className="h-3.5 w-3.5" />
              <span>
                {busyAction === "send-broadcast" ? "Sending..." : "Send Email Blast"}
              </span>
            </button>
          </form>
        )}

        {/* TAB 6: GATE STAFF SCOPE & REVOCATION */}
        {tab === "staff" && (
          <div className="space-y-5">
            <form
              onSubmit={handleAddStaff}
              className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-6 space-y-4"
            >
              <h2 className="text-base font-extrabold">Assign Gate Scanner Staff</h2>
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="email"
                  required
                  value={staffEmail}
                  onChange={(e) => setStaffEmail(e.target.value)}
                  placeholder="scanner-staff@example.com"
                  className="flex-1 rounded-xl border border-white/15 bg-[#171717] px-3.5 py-2.5 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                />
                <label className="inline-flex items-center gap-2 text-xs font-mono text-white/75 px-2">
                  <input
                    type="checkbox"
                    checked={staffAllEvents}
                    onChange={(e) => setStaffAllEvents(e.target.checked)}
                    className="accent-[#9ee04a]"
                  />
                  <span>All My Events</span>
                </label>
                <button
                  type="submit"
                  disabled={busyAction === "add-staff"}
                  className="rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] px-4 py-2.5 text-xs font-mono font-extrabold uppercase text-black"
                >
                  Add Staff
                </button>
              </div>
            </form>

            <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-6 space-y-3">
              <h3 className="text-sm font-extrabold font-mono uppercase">
                Gate Staff Roster ({gateStaff.length})
              </h3>
              {gateStaff.length === 0 ? (
                <p className="text-xs font-mono text-white/50">
                  No gate staff added yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {gateStaff.map((staff) => {
                    const hasThisEvent =
                      Boolean(staff.allEvents) ||
                      (staff.eventIds || []).includes(eventId);
                    return (
                      <div
                        key={staff.id}
                        className="rounded-xl border border-white/10 bg-[#161616] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs font-mono"
                      >
                        <div>
                          <p className="text-white font-bold">
                            {staff.name || staff.email || staff.id}
                          </p>
                          {staff.email && staff.name && (
                            <p className="text-[11px] text-white/55">{staff.email}</p>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={busyAction === `scope-${staff.id}`}
                            onClick={() => handleToggleStaffScope(staff)}
                            className={`rounded-lg border px-3 py-1.5 font-bold uppercase ${
                              hasThisEvent
                                ? "border-[#9ee04a]/40 bg-[#9ee04a]/15 text-[#9ee04a]"
                                : "border-white/15 bg-white/5 text-white/70"
                            }`}
                          >
                            {hasThisEvent ? "Assigned to Event" : "Assign to Event"}
                          </button>

                          <button
                            type="button"
                            disabled={busyAction === `revoke-${staff.id}`}
                            onClick={() =>
                              runAction(
                                `revoke-${staff.id}`,
                                async () => {
                                  await deleteHostGateStaff(staff.id);
                                },
                                "Gate staff access revoked."
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 font-bold uppercase text-rose-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Revoke</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Capacity Increase Modal */}
        {capModalTier && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
            <form
              onSubmit={handleRequestCapacity}
              className="w-full max-w-md rounded-2xl border border-white/20 bg-[#111111] p-6 space-y-4"
            >
              <h3 className="text-lg font-extrabold">Request Capacity Increase</h3>
              <p className="text-xs font-mono text-white/65">
                Tier: <strong className="text-[#9ee04a]">{capModalTier.name}</strong>{" "}
                (Current: {capModalTier.capacity})
              </p>

              <div>
                <label className="block text-xs font-mono text-white/75 mb-1">
                  New Total Capacity *
                </label>
                <input
                  type="number"
                  min={(capModalTier.capacity || 0) + 1}
                  required
                  value={capTarget}
                  onChange={(e) => setCapTarget(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#181818] p-3 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-mono text-white/75 mb-1">
                  Justification for Review *
                </label>
                <textarea
                  rows={3}
                  required
                  value={capReason}
                  onChange={(e) => setCapReason(e.target.value)}
                  placeholder="Describe venue approval or additional hall allocation..."
                  className="w-full rounded-xl border border-white/15 bg-[#181818] p-3 text-sm text-white"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCapModalTier(null)}
                  className="rounded-xl border border-white/15 px-4 py-2 text-xs font-mono uppercase text-white/70"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction === "req-capacity"}
                  className="rounded-xl bg-[#9ee04a] px-4 py-2 text-xs font-mono font-extrabold uppercase text-black"
                >
                  Submit Request
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Cancel Event Modal */}
        {showCancelModal && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
            <form
              onSubmit={handleCancelEventConfirm}
              className="w-full max-w-md rounded-2xl border border-rose-500/35 bg-[#111111] p-6 space-y-4"
            >
              <h3 className="text-lg font-extrabold text-rose-300">Cancel Event</h3>
              <p className="text-xs text-white/70">
                Cancelling stops all ticket sales immediately and triggers attendee
                refund workflows.
              </p>

              <div>
                <label className="block text-xs font-mono text-white/75 mb-1">
                  Cancellation Reason
                </label>
                <textarea
                  rows={3}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Explain why this event is being cancelled..."
                  className="w-full rounded-xl border border-white/15 bg-[#181818] p-3 text-sm text-white"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCancelModal(false)}
                  className="rounded-xl border border-white/15 px-4 py-2 text-xs font-mono uppercase text-white/70"
                >
                  Keep Event
                </button>
                <button
                  type="submit"
                  disabled={busyAction === "cancel-event"}
                  className="rounded-xl bg-rose-500 px-4 py-2 text-xs font-mono font-extrabold uppercase text-white"
                >
                  Confirm Cancellation
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}