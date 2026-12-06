"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  CheckCircle2,
  XCircle,
  Star,
  Ban,
  Eye,
  AlertTriangle,
  Tags,
  MapPin,
  Plus,
} from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api-client";
import { CategoryDto, CityDto, EventSummaryDto, formatNairaFromMinor } from "@/types/api";
import { useAdminConsole } from "@/components/admin/AdminContext";
import { DetailDrawer } from "@/components/admin/AdminModals";
import { MockTag, StatusBadge, TicketCard } from "@/components/admin/TicketCard";

type AdminEventRecord = Omit<EventSummaryDto, "status"> & {
  status: string;
  isFeatured?: boolean;
  featuredRank?: number;
  ticketTypes?: Array<{
    id?: string;
    name: string;
    priceMinor: number;
    capacity: number;
    remaining?: number;
  }>;
};

export default function AdminEventsPage() {
  const {
    events,
    reports,
    searchQuery,
    refreshAll,
    openActionModal,
    recordAudit,
    notifySuccess,
    notifyError,
  } = useAdminConsole();

  const [tab, setTab] = useState<"ALL" | "PENDING_REVIEW" | "PUBLISHED" | "REPORTED" | "TAXONOMY">(
    "ALL"
  );
  const [selectedEvent, setSelectedEvent] = useState<AdminEventRecord | null>(null);
  const [eventOverrides, setEventOverrides] = useState<
    Record<string, { status?: string; isFeatured?: boolean }>
  >({});

  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [cities, setCities] = useState<CityDto[]>([]);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCityName, setNewCityName] = useState("");

  useEffect(() => {
    Promise.all([
      apiRequest<CategoryDto[]>("/api/v1/categories", { skipAuth: true }).catch(() => []),
      apiRequest<CityDto[]>("/api/v1/cities", { skipAuth: true }).catch(() => []),
    ]).then(([cats, cts]) => {
      setCategories(Array.isArray(cats) ? cats : []);
      setCities(Array.isArray(cts) ? cts : []);
    });
  }, []);

  const mergedEvents = useMemo<AdminEventRecord[]>(() => {
    return (events as unknown as AdminEventRecord[]).map((ev) => ({
      ...ev,
      status: eventOverrides[ev.id]?.status ?? ev.status,
      isFeatured: eventOverrides[ev.id]?.isFeatured ?? ev.isFeatured,
    }));
  }, [events, eventOverrides]);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return mergedEvents.filter((ev) => {
      if (tab === "PENDING_REVIEW" && ev.status !== "PENDING_REVIEW") return false;
      if (tab === "PUBLISHED" && ev.status !== "PUBLISHED") return false;
      if (!q) return true;
      return (
        ev.title.toLowerCase().includes(q) ||
        ev.city?.toLowerCase().includes(q) ||
        ev.host?.displayName?.toLowerCase().includes(q)
      );
    });
  }, [mergedEvents, tab, searchQuery]);

  const openReports = reports.filter((r) => r.status === "OPEN" || r.status === "REVIEWING");

  const handleReviewEvent = (ev: AdminEventRecord, decision: "APPROVE" | "REJECT") => {
    openActionModal({
      title: `${decision === "APPROVE" ? "Approve & Publish" : "Reject"} Event • ${ev.title}`,
      description: `Host: ${ev.host?.displayName || "Host"} • City: ${ev.city || "Virtual"}`,
      confirmLabel: decision === "APPROVE" ? "Approve Event" : "Reject Event",
      tone: decision === "APPROVE" ? "approve" : "reject",
      requireNote: true,
      onConfirm: async (note) => {
        try {
          await apiRequest(`/api/v1/admin/events/${ev.id}/review`, {
            method: "POST",
            body: { decision, note },
          });
          recordAudit({
            action: `EVENT_${decision}`,
            entityType: "EVENT",
            entityId: ev.id,
            entityLabel: ev.title,
            beforeValue: ev.status,
            afterValue: decision === "APPROVE" ? "PUBLISHED" : "REJECTED",
            note,
          });
          notifySuccess(
            `Event "${ev.title}" ${decision === "APPROVE" ? "approved" : "rejected"}.`
          );
          await refreshAll();
        } catch (err) {
          const msg = err instanceof ApiError ? err.message : "Failed to review event.";
          notifyError(msg);
          throw new Error(msg);
        }
      },
    });
  };

  const handleLifecycleChange = (ev: AdminEventRecord, targetStatus: "SUSPENDED" | "CANCELLED") => {
    openActionModal({
      title: `${targetStatus === "SUSPENDED" ? "Suspend / Unpublish" : "Cancel"} Event • ${ev.title}`,
      description:
        targetStatus === "CANCELLED"
          ? "Cancelling marks the event cancelled and enables attendee refund claims."
          : "Suspending hides the event from public discovery until resolved.",
      confirmLabel: targetStatus === "SUSPENDED" ? "Suspend Event" : "Cancel Event",
      tone: "danger",
      requireNote: true,
      requireRiskConfirmation: true,
      riskConfirmationText: `Confirm ${targetStatus.toLowerCase()} action for "${ev.title}".`,
      onConfirm: async (note) => {
        setEventOverrides((prev) => ({
          ...prev,
          [ev.id]: { ...prev[ev.id], status: targetStatus },
        }));
        recordAudit({
          action: `EVENT_${targetStatus}`,
          entityType: "EVENT",
          entityId: ev.id,
          entityLabel: ev.title,
          beforeValue: ev.status,
          afterValue: targetStatus,
          note,
        });
        notifySuccess(
          `Event "${ev.title}" marked ${targetStatus} (awaiting dedicated backend status endpoint).`
        );
      },
    });
  };

  const handleToggleFeature = (ev: AdminEventRecord) => {
    const nextFeatured = !ev.isFeatured;
    openActionModal({
      title: `${nextFeatured ? "Feature on Homepage" : "Unfeature"} • ${ev.title}`,
      description: "Updates homepage discovery placement and featured rank.",
      confirmLabel: nextFeatured ? "Feature Event" : "Remove Featured",
      tone: "approve",
      requireNote: true,
      onConfirm: async (note) => {
        try {
          await apiRequest(`/api/v1/admin/events/${ev.id}/feature`, {
            method: "POST",
            body: { isFeatured: nextFeatured, featuredRank: nextFeatured ? 1 : 0 },
          });
          setEventOverrides((prev) => ({
            ...prev,
            [ev.id]: { ...prev[ev.id], isFeatured: nextFeatured },
          }));
          recordAudit({
            action: nextFeatured ? "EVENT_FEATURED" : "EVENT_UNFEATURED",
            entityType: "EVENT",
            entityId: ev.id,
            entityLabel: ev.title,
            beforeValue: ev.isFeatured ? "Featured" : "Standard",
            afterValue: nextFeatured ? "Featured (#1)" : "Standard",
            note,
          });
          notifySuccess(`Updated featured placement for "${ev.title}".`);
          await refreshAll();
        } catch (err) {
          const msg = err instanceof ApiError ? err.message : "Failed to update featured flag.";
          notifyError(msg);
          throw new Error(msg);
        }
      },
    });
  };

  const handleResolveReport = (
    reportId: string,
    title: string,
    status: "ACTION_TAKEN" | "DISMISSED"
  ) => {
    openActionModal({
      title: `${status === "ACTION_TAKEN" ? "Take Action on Report" : "Dismiss Report"} • ${title}`,
      description: "Records Trust & Safety resolution in the audit log.",
      confirmLabel: status === "ACTION_TAKEN" ? "Confirm Action Taken" : "Dismiss Report",
      tone: status === "ACTION_TAKEN" ? "danger" : "approve",
      requireNote: true,
      onConfirm: async (note) => {
        try {
          await apiRequest(`/api/v1/admin/reports/${reportId}/resolve`, {
            method: "POST",
            body: { status, note },
          });
          recordAudit({
            action: `REPORT_${status}`,
            entityType: "REPORT",
            entityId: reportId,
            entityLabel: title,
            beforeValue: "OPEN",
            afterValue: status,
            note,
          });
          notifySuccess(`Report resolved (${status}).`);
          await refreshAll();
        } catch (err) {
          const msg = err instanceof ApiError ? err.message : "Could not resolve report.";
          notifyError(msg);
          throw new Error(msg);
        }
      },
    });
  };

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newCategoryName.trim();
    if (!clean) return;
    const slug = clean.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    setCategories((prev) => [
      ...prev,
      {
        id: `cat-${Date.now()}`,
        name: clean,
        slug,
        isActive: true,
        sortOrder: prev.length + 1,
      },
    ]);
    recordAudit({
      action: "CATEGORY_ADDED",
      entityType: "TAXONOMY",
      entityId: slug,
      entityLabel: clean,
      afterValue: slug,
    });
    setNewCategoryName("");
    notifySuccess(`Added category "${clean}" (local preview — backend admin CRUD endpoint listed).`);
  };

  const handleAddCity = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newCityName.trim();
    if (!clean) return;
    const slug = clean.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    setCities((prev) => [
      ...prev,
      {
        id: `city-${Date.now()}`,
        name: clean,
        slug,
        country: "NG",
        isActive: true,
        sortOrder: prev.length + 1,
      },
    ]);
    recordAudit({
      action: "CITY_ADDED",
      entityType: "TAXONOMY",
      entityId: slug,
      entityLabel: clean,
      afterValue: slug,
    });
    setNewCityName("");
    notifySuccess(`Added city "${clean}" (local preview — backend admin CRUD endpoint listed).`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-[#9ee04a]">
            Catalog Moderation &amp; Discovery
          </p>
          <h1 className="mt-1 font-mono text-2xl font-black uppercase">Events &amp; Taxonomy</h1>
        </div>

        <div className="flex flex-wrap gap-1.5 font-mono text-xs">
          {[
            { id: "ALL", label: `All (${mergedEvents.length})` },
            {
              id: "PENDING_REVIEW",
              label: `Pending (${mergedEvents.filter((e) => e.status === "PENDING_REVIEW").length})`,
            },
            { id: "PUBLISHED", label: "Published" },
            { id: "REPORTED", label: `Reported (${openReports.length})` },
            { id: "TAXONOMY", label: "Categories & Cities" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`min-h-[44px] rounded-xl px-3.5 py-2 font-bold uppercase transition-colors ${
                tab === t.id
                  ? "bg-[#9ee04a] text-black"
                  : "border border-white/15 bg-white/5 text-white/75 hover:text-white"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* REPORTED EVENTS TAB */}
      {tab === "REPORTED" && (
        <div className="space-y-3">
          {reports.length === 0 ? (
            <TicketCard variant="dark" perforated={false}>
              <p className="font-mono text-xs text-white/60">No event reports submitted.</p>
            </TicketCard>
          ) : (
            reports.map((rep) => (
              <TicketCard key={rep.id} variant="dark">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <StatusBadge status={rep.status} />
                      <span className="font-mono text-xs font-bold text-rose-300">
                        {rep.reason}
                      </span>
                    </div>
                    <h2 className="font-mono text-base font-extrabold">
                      {rep.eventTitle || rep.eventId}
                    </h2>
                    {rep.details && <p className="text-xs text-white/65">{rep.details}</p>}
                  </div>

                  {(rep.status === "OPEN" || rep.status === "REVIEWING") && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleResolveReport(rep.id, rep.eventTitle || rep.eventId, "ACTION_TAKEN")
                        }
                        className="min-h-[44px] rounded-xl bg-rose-600 px-3.5 py-2 font-mono text-xs font-bold uppercase text-white hover:bg-rose-500"
                      >
                        Action Taken
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleResolveReport(rep.id, rep.eventTitle || rep.eventId, "DISMISSED")
                        }
                        className="min-h-[44px] rounded-xl border border-white/20 px-3.5 py-2 font-mono text-xs font-bold uppercase text-white hover:border-[#9ee04a]"
                      >
                        Dismiss
                      </button>
                    </div>
                  )}
                </div>
              </TicketCard>
            ))
          )}
        </div>
      )}

      {/* CATEGORIES & CITIES TAB */}
      {tab === "TAXONOMY" && (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 font-mono text-xs font-bold uppercase text-[#9ee04a]">
                <Tags className="h-4 w-4" />
                <span>Event Categories ({categories.length})</span>
              </span>
              <MockTag label="Create Endpoint Needed" />
            </div>

            <form onSubmit={handleAddCategory} className="flex gap-2">
              <label htmlFor="admin-new-category" className="sr-only">
                New category name
              </label>
              <input
                id="admin-new-category"
                type="text"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="e.g. Comedy & Spoken Word"
                className="min-h-[44px] flex-1 rounded-xl border border-white/15 bg-[#161616] px-3.5 text-base text-white"
              />
              <button
                type="submit"
                className="min-h-[44px] inline-flex items-center gap-1 rounded-xl bg-[#9ee04a] px-4 font-mono text-xs font-extrabold uppercase text-black"
              >
                <Plus className="h-4 w-4" />
                <span>Add</span>
              </button>
            </form>

            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => (
                <span
                  key={cat.id}
                  className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 font-mono text-xs text-white/85"
                >
                  {cat.name} <span className="text-white/40">({cat.slug})</span>
                </span>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 font-mono text-xs font-bold uppercase text-[#9ee04a]">
                <MapPin className="h-4 w-4" />
                <span>Active Cities ({cities.length})</span>
              </span>
              <MockTag label="Create Endpoint Needed" />
            </div>

            <form onSubmit={handleAddCity} className="flex gap-2">
              <label htmlFor="admin-new-city" className="sr-only">
                New city name
              </label>
              <input
                id="admin-new-city"
                type="text"
                value={newCityName}
                onChange={(e) => setNewCityName(e.target.value)}
                placeholder="e.g. Port Harcourt"
                className="min-h-[44px] flex-1 rounded-xl border border-white/15 bg-[#161616] px-3.5 text-base text-white"
              />
              <button
                type="submit"
                className="min-h-[44px] inline-flex items-center gap-1 rounded-xl bg-[#9ee04a] px-4 font-mono text-xs font-extrabold uppercase text-black"
              >
                <Plus className="h-4 w-4" />
                <span>Add</span>
              </button>
            </form>

            <div className="flex flex-wrap gap-2">
              {cities.map((c) => (
                <span
                  key={c.id}
                  className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 font-mono text-xs text-white/85"
                >
                  {c.name}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* EVENTS LIST */}
      {tab !== "REPORTED" && tab !== "TAXONOMY" && (
        <div className="space-y-3">
          {filteredEvents.length === 0 ? (
            <TicketCard variant="dark" perforated={false}>
              <p className="font-mono text-xs text-white/60">No events match your filter.</p>
            </TicketCard>
          ) : (
            filteredEvents.map((ev) => (
              <TicketCard key={ev.id} variant="dark">
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={ev.status} />
                      {ev.isFeatured && <StatusBadge status="FEATURED" tone="success" />}
                    </div>
                    <h2 className="font-mono text-base font-extrabold text-white">{ev.title}</h2>
                    <p className="font-mono text-xs text-white/65">
                      Host:{" "}
                      <strong className="text-white">{ev.host?.displayName || "Host"}</strong> •
                      City: {ev.city || "Virtual"} • Starts:{" "}
                      {ev.startAt ? new Date(ev.startAt).toLocaleDateString() : "TBD"}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {ev.status === "PENDING_REVIEW" && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleReviewEvent(ev, "APPROVE")}
                          className="min-h-[44px] inline-flex items-center gap-1 rounded-xl bg-[#9ee04a] px-3.5 py-2 font-mono text-xs font-extrabold uppercase text-black"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>Approve</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReviewEvent(ev, "REJECT")}
                          className="min-h-[44px] inline-flex items-center gap-1 rounded-xl bg-rose-600 px-3.5 py-2 font-mono text-xs font-bold uppercase text-white"
                        >
                          <XCircle className="h-4 w-4" />
                          <span>Reject</span>
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => handleToggleFeature(ev)}
                      className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-white/20 px-3.5 py-2 font-mono text-xs font-bold uppercase text-white hover:border-[#9ee04a] hover:text-[#9ee04a]"
                    >
                      <Star className="h-3.5 w-3.5 text-[#9ee04a]" />
                      <span>{ev.isFeatured ? "Unfeature" : "Feature"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleLifecycleChange(ev, "SUSPENDED")}
                      className="min-h-[44px] inline-flex items-center gap-1 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 font-mono text-xs font-bold uppercase text-amber-300"
                    >
                      <Ban className="h-3.5 w-3.5" />
                      <span>Suspend</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectedEvent(ev)}
                      className="min-h-[44px] inline-flex items-center gap-1 rounded-xl border border-white/20 bg-white/5 px-3.5 py-2 font-mono text-xs font-bold uppercase text-white hover:border-[#9ee04a]"
                    >
                      <Eye className="h-4 w-4" />
                      <span>Tiers</span>
                    </button>
                  </div>
                </div>
              </TicketCard>
            ))
          )}
        </div>
      )}

      {/* Event Detail Side Drawer */}
      <DetailDrawer
        open={Boolean(selectedEvent)}
        title={selectedEvent?.title || "Event Details"}
        subtitle="Ticket Types, Capacity Limits & Moderation"
        onClose={() => setSelectedEvent(null)}
      >
        {selectedEvent && (
          <div className="space-y-5 font-mono text-xs">
            <div className="rounded-xl border border-white/15 bg-[#141414] p-4 space-y-2">
              <div className="flex justify-between">
                <span className="text-white/50">Status</span>
                <StatusBadge status={selectedEvent.status} />
              </div>
              <div className="flex justify-between">
                <span className="text-white/50">Organizer</span>
                <strong className="text-white">{selectedEvent.host?.displayName || "Host"}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-white/50">Location</span>
                <span className="text-white">{selectedEvent.city || "Virtual"}</span>
              </div>
            </div>

            <div className="space-y-2">
              <p className="font-bold uppercase text-[#9ee04a]">Ticket Types &amp; Sold Counts</p>
              {selectedEvent.ticketTypes && selectedEvent.ticketTypes.length > 0 ? (
                selectedEvent.ticketTypes.map((tier, idx) => {
                  const sold =
                    typeof tier.remaining === "number"
                      ? Math.max(0, tier.capacity - tier.remaining)
                      : 0;
                  return (
                    <div
                      key={tier.id || idx}
                      className="rounded-xl border border-white/10 bg-[#151515] p-3.5 flex items-center justify-between"
                    >
                      <div>
                        <p className="font-bold text-white">{tier.name}</p>
                        <p className="text-[11px] text-white/60">
                          {formatNairaFromMinor(tier.priceMinor)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-[#9ee04a]">
                          {sold} / {tier.capacity} sold
                        </p>
                      </div>
                    </div>
                  );
                })
              ) : (
                <p className="rounded-xl border border-white/10 bg-[#151515] p-4 text-white/60">
                  Ticket tier breakdown is loaded on public event detail (`/events/
                  {selectedEvent.slug}`).
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2 pt-2">
              <button
                type="button"
                onClick={() => handleLifecycleChange(selectedEvent, "SUSPENDED")}
                className="min-h-[44px] w-full rounded-xl border border-amber-500/40 bg-amber-500/10 py-2.5 font-bold uppercase text-amber-300"
              >
                Suspend / Unpublish Event
              </button>
              <button
                type="button"
                onClick={() => handleLifecycleChange(selectedEvent, "CANCELLED")}
                className="min-h-[44px] w-full rounded-xl bg-rose-600 py-2.5 font-bold uppercase text-white"
              >
                <AlertTriangle className="mr-1.5 inline h-4 w-4" />
                Cancel Event &amp; Enable Refunds
              </button>
            </div>
          </div>
        )}
      </DetailDrawer>
    </div>
  );
}