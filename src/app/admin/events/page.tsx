"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Check,
  Star,
  Eye,
  PauseCircle,
  PlayCircle,
  Ban,
  Loader2,
  AlertCircle,
  CheckCircle2,
  X,
} from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api-client";
import {
  getAdminEventDetail,
  suspendAdminEvent,
  unsuspendAdminEvent,
  cancelAdminEvent,
} from "@/lib/slotty-admin-api";
import { formatNairaFromMinor } from "@/types/api";

interface AdminEventItem {
  id: string;
  title: string;
  status: string;
  isFeatured?: boolean;
  hostName?: string;
  city?: string;
  startsAt?: string;
}

interface AdminEventDetail extends AdminEventItem {
  venueName?: string;
  ticketTypes?: Array<{
    id: string;
    name: string;
    priceMinor: number;
    capacity: number;
    soldCount?: number;
  }>;
}

function toEventList(res: unknown): AdminEventItem[] {
  if (Array.isArray(res)) return res as AdminEventItem[];
  if (res && typeof res === "object") {
    const obj = res as Record<string, unknown>;
    if (Array.isArray(obj.items)) return obj.items as AdminEventItem[];
    if (Array.isArray(obj.events)) return obj.events as AdminEventItem[];
  }
  return [];
}

export default function AdminEventsPage() {
  const [events, setEvents] = useState<AdminEventItem[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [bannerErr, setBannerErr] = useState<string | null>(null);

  // Inventory detail modal
  const [detailModal, setDetailModal] = useState<AdminEventDetail | null>(null);

  // Suspend / Cancel modal
  const [actionModal, setActionModal] = useState<{
    mode: "suspend" | "cancel";
    event: AdminEventItem;
  } | null>(null);
  const [actionReason, setActionReason] = useState("");
  const [refundBuyers, setRefundBuyers] = useState(true);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    try {
      const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : "";
      const res = await apiRequest<unknown>(`/api/v1/admin/events${qs}`);
      setEvents(toEventList(res));
    } catch (err) {
      setBannerErr(err instanceof ApiError ? err.message : "Failed to load events.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  const handleInspect = async (eventId: string) => {
    setBannerErr(null);
    setBusyKey(`inspect-${eventId}`);
    try {
      const detail = await getAdminEventDetail(eventId);
      setDetailModal(detail as AdminEventDetail);
    } catch (err) {
      setBannerErr(err instanceof ApiError ? err.message : "Could not load event inventory.");
    } finally {
      setBusyKey(null);
    }
  };

  const handleReview = async (eventId: string, approved: boolean) => {
    setBannerErr(null);
    setBusyKey(`review-${eventId}`);
    try {
      await apiRequest(`/api/v1/admin/events/${encodeURIComponent(eventId)}/review`, {
        method: "POST",
        body: { decision: approved ? "APPROVE" : "REJECT", approved },
      });
      setBannerMsg(approved ? "Event approved and published." : "Event rejected.");
      await loadEvents();
    } catch (err) {
      setBannerErr(err instanceof ApiError ? err.message : "Review failed.");
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleFeature = async (ev: AdminEventItem) => {
    setBannerErr(null);
    setBusyKey(`feature-${ev.id}`);
    try {
      await apiRequest(`/api/v1/admin/events/${encodeURIComponent(ev.id)}/feature`, {
        method: "POST",
        body: { featured: !ev.isFeatured },
      });
      setBannerMsg(!ev.isFeatured ? "Event featured on homepage." : "Event unfeatured.");
      await loadEvents();
    } catch (err) {
      setBannerErr(err instanceof ApiError ? err.message : "Feature toggle failed.");
    } finally {
      setBusyKey(null);
    }
  };

  const handleUnsuspend = async (eventId: string) => {
    setBannerErr(null);
    setBusyKey(`unsuspend-${eventId}`);
    try {
      await unsuspendAdminEvent(eventId);
      setBannerMsg("Event suspension lifted.");
      await loadEvents();
    } catch (err) {
      setBannerErr(err instanceof ApiError ? err.message : "Unsuspend failed.");
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmSuspendOrCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionModal || !actionReason.trim()) return;
    setBannerErr(null);
    setBusyKey(`${actionModal.mode}-${actionModal.event.id}`);
    try {
      if (actionModal.mode === "suspend") {
        await suspendAdminEvent(actionModal.event.id, {
          reason: actionReason.trim(),
          refundBuyers,
        });
        setBannerMsg("Event suspended.");
      } else {
        await cancelAdminEvent(actionModal.event.id, actionReason.trim());
        setBannerMsg("Event cancelled and buyer refunds initiated.");
      }
      setActionModal(null);
      setActionReason("");
      await loadEvents();
    } catch (err) {
      setBannerErr(err instanceof ApiError ? err.message : "Action failed.");
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6 text-white">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-wider text-[#9ee04a]">
            Catalog & Trust Moderation
          </p>
          <h1 className="text-2xl font-black tracking-tight mt-0.5">Events Moderation</h1>
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-white/15 bg-[#0f0f0f] px-3.5 py-2 text-xs font-mono text-white"
        >
          <option value="">All Statuses</option>
          <option value="PENDING_REVIEW">PENDING REVIEW</option>
          <option value="PUBLISHED">PUBLISHED</option>
          <option value="SUSPENDED">SUSPENDED</option>
          <option value="CANCELLED">CANCELLED</option>
        </select>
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

      <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] overflow-hidden">
        {loading ? (
          <div className="py-14 flex items-center justify-center gap-2 text-xs font-mono text-white/60">
            <Loader2 className="h-5 w-5 animate-spin text-[#9ee04a]" />
            <span>Loading platform events...</span>
          </div>
        ) : events.length === 0 ? (
          <p className="py-10 text-center text-xs font-mono text-white/55">
            No events found for this filter.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="border-b border-white/10 bg-[#141414] text-white/55 uppercase">
                <tr>
                  <th className="py-3 px-4">Event</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {events.map((ev) => {
                  const st = (ev.status || "").toUpperCase();
                  return (
                    <tr key={ev.id}>
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-white flex items-center gap-2">
                          <span>{ev.title}</span>
                          {ev.isFeatured && (
                            <span className="rounded bg-[#9ee04a]/20 px-1.5 py-0.5 text-[10px] text-[#9ee04a]">
                              FEATURED
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-white/55">
                          {[ev.hostName, ev.city].filter(Boolean).join(" • ") || ev.id}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#9ee04a]">
                          {st}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={busyKey === `inspect-${ev.id}`}
                            onClick={() => handleInspect(ev.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-bold uppercase text-white"
                          >
                            <Eye className="h-3.5 w-3.5 text-[#9ee04a]" />
                            <span>Inventory</span>
                          </button>

                          {st === "PENDING_REVIEW" && (
                            <button
                              type="button"
                              disabled={busyKey === `review-${ev.id}`}
                              onClick={() => handleReview(ev.id, true)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#9ee04a] px-2.5 py-1.5 text-[11px] font-extrabold uppercase text-black"
                            >
                              <Check className="h-3.5 w-3.5" />
                              <span>Approve</span>
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={busyKey === `feature-${ev.id}`}
                            onClick={() => handleToggleFeature(ev)}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-bold uppercase text-white/80"
                          >
                            <Star className="h-3.5 w-3.5 text-[#9ee04a]" />
                            <span>{ev.isFeatured ? "Unfeature" : "Feature"}</span>
                          </button>

                          {st === "SUSPENDED" ? (
                            <button
                              type="button"
                              disabled={busyKey === `unsuspend-${ev.id}`}
                              onClick={() => handleUnsuspend(ev.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#9ee04a]/40 bg-[#9ee04a]/15 px-2.5 py-1.5 text-[11px] font-bold uppercase text-[#9ee04a]"
                            >
                              <PlayCircle className="h-3.5 w-3.5" />
                              <span>Unsuspend</span>
                            </button>
                          ) : (
                            st !== "CANCELLED" && (
                              <button
                                type="button"
                                onClick={() =>
                                  setActionModal({ mode: "suspend", event: ev })
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-bold uppercase text-amber-300"
                              >
                                <PauseCircle className="h-3.5 w-3.5" />
                                <span>Suspend</span>
                              </button>
                            )
                          )}

                          {st !== "CANCELLED" && (
                            <button
                              type="button"
                              onClick={() =>
                                setActionModal({ mode: "cancel", event: ev })
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-bold uppercase text-rose-300"
                            >
                              <Ban className="h-3.5 w-3.5" />
                              <span>Cancel</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Inventory Modal */}
      {detailModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-white/20 bg-[#111111] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold">{detailModal.title}</h3>
              <button
                type="button"
                onClick={() => setDetailModal(null)}
                className="rounded-lg p-1.5 text-white/60 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs font-mono text-white/60">
              {detailModal.venueName || detailModal.city || detailModal.id}
            </p>
            <div className="space-y-2">
              <h4 className="text-xs font-mono uppercase text-[#9ee04a]">
                Ticket Inventory
              </h4>
              {!detailModal.ticketTypes || detailModal.ticketTypes.length === 0 ? (
                <p className="text-xs text-white/55">No ticket tiers configured.</p>
              ) : (
                detailModal.ticketTypes.map((t) => (
                  <div
                    key={t.id}
                    className="rounded-xl border border-white/10 bg-[#171717] p-3 flex justify-between text-xs font-mono"
                  >
                    <span>
                      {t.name} ({formatNairaFromMinor(t.priceMinor || 0)})
                    </span>
                    <span className="text-[#9ee04a]">
                      {t.soldCount ?? 0} / {t.capacity} sold
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Suspend / Cancel Event Modal */}
      {actionModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmSuspendOrCancel}
            className="w-full max-w-md rounded-2xl border border-rose-500/35 bg-[#111111] p-6 space-y-4"
          >
            <h3 className="text-lg font-extrabold text-rose-300">
              {actionModal.mode === "suspend" ? "Suspend Event" : "Cancel Event & Refund"}
            </h3>
            <p className="text-xs font-mono text-white/75">{actionModal.event.title}</p>
            <textarea
              rows={3}
              required
              value={actionReason}
              onChange={(e) => setActionReason(e.target.value)}
              placeholder="Audit reason..."
              className="w-full rounded-xl border border-white/15 bg-[#181818] p-3 text-sm text-white"
            />
            {actionModal.mode === "suspend" && (
              <label className="flex items-center gap-2 text-xs font-mono text-white/80">
                <input
                  type="checkbox"
                  checked={refundBuyers}
                  onChange={(e) => setRefundBuyers(e.target.checked)}
                  className="accent-rose-500"
                />
                <span>Also refund ticket buyers</span>
              </label>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActionModal(null)}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs font-mono uppercase text-white/70"
              >
                Close
              </button>
              <button
                type="submit"
                className="rounded-xl bg-rose-500 px-4 py-2 text-xs font-mono font-extrabold uppercase text-white"
              >
                Confirm
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}