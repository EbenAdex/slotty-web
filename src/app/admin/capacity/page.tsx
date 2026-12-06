"use client";

import React, { useState, useMemo } from "react";
import { CheckCircle2, XCircle, Sliders, Eye } from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api-client";
import { CapacityRequestDto } from "@/types/api";
import { useAdminConsole } from "@/components/admin/AdminContext";
import { DetailDrawer } from "@/components/admin/AdminModals";
import { StatusBadge, TicketCard } from "@/components/admin/TicketCard";

type AdminCapacityRecord = CapacityRequestDto & {
  soldCount?: number;
  hostDisplayName?: string;
  hostId?: string;
};

export default function AdminCapacityRequestsPage() {
  const {
    capacityRequests,
    hosts,
    events,
    refunds,
    searchQuery,
    refreshAll,
    openActionModal,
    recordAudit,
    notifySuccess,
    notifyError,
  } = useAdminConsole();

  const [statusFilter, setStatusFilter] = useState<string>("PENDING");
  const [selectedReq, setSelectedReq] = useState<AdminCapacityRecord | null>(null);
  const [customApprovedMap, setCustomApprovedMap] = useState<Record<string, string>>({});

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (capacityRequests as AdminCapacityRecord[]).filter((req) => {
      if (statusFilter !== "ALL" && req.status !== statusFilter) return false;
      if (!q) return true;
      return (
        req.eventTitle?.toLowerCase().includes(q) ||
        req.ticketTypeName?.toLowerCase().includes(q) ||
        req.reason?.toLowerCase().includes(q)
      );
    });
  }, [capacityRequests, statusFilter, searchQuery]);

  const handleCapacityDecision = (
    req: AdminCapacityRecord,
    decision: "APPROVE" | "REJECT",
    approvedCapacity?: number
  ) => {
    const finalCap = approvedCapacity ?? req.requestedCapacity;
    if (decision === "APPROVE" && (!finalCap || finalCap <= req.currentCapacity)) {
      notifyError("Approved capacity must be greater than the current limit.");
      return;
    }

    openActionModal({
      title:
        decision === "APPROVE"
          ? `Approve Capacity (${finalCap}) • ${req.eventTitle || req.eventId}`
          : `Reject Capacity Request • ${req.eventTitle || req.eventId}`,
      description: `Tier: ${req.ticketTypeName || "Standard"} • Current Limit: ${
        req.currentCapacity
      } → Requested: ${req.requestedCapacity}`,
      confirmLabel:
        decision === "APPROVE" ? `Approve ${finalCap} Limit` : "Reject Request",
      tone: decision === "APPROVE" ? "approve" : "reject",
      requireNote: true,
      noteLabel: "Note to Host (Recorded in Audit Log)",
      onConfirm: async (note) => {
        try {
          await apiRequest(`/api/v1/admin/capacity-requests/${req.id}/decision`, {
            method: "POST",
            body:
              decision === "APPROVE"
                ? { decision: "APPROVE", approvedCapacity: finalCap, note }
                : { decision: "REJECT", note },
          });
          recordAudit({
            action: decision === "APPROVE" ? "CAPACITY_APPROVED" : "CAPACITY_REJECTED",
            entityType: "CAPACITY_REQUEST",
            entityId: req.id,
            entityLabel: `${req.eventTitle || req.eventId} (${req.ticketTypeName || "Tier"})`,
            beforeValue: String(req.currentCapacity),
            afterValue: decision === "APPROVE" ? String(finalCap) : "REJECTED",
            note,
          });
          notifySuccess(
            decision === "APPROVE"
              ? `Capacity approved at ${finalCap} tickets.`
              : "Capacity request rejected."
          );
          await refreshAll();
        } catch (err) {
          const msg = err instanceof ApiError ? err.message : "Capacity decision failed.";
          notifyError(msg);
          throw new Error(msg);
        }
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-[#9ee04a]">
            Hard Inventory Governance
          </p>
          <h1 className="mt-1 font-mono text-2xl font-black uppercase">
            Capacity Requests ({filteredRequests.length})
          </h1>
        </div>

        <div className="flex flex-wrap gap-1.5 font-mono text-xs">
          {["PENDING", "APPROVED", "REJECTED", "ALL"].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`min-h-[44px] rounded-xl px-3.5 py-2 font-bold uppercase transition-colors ${
                statusFilter === st
                  ? "bg-[#9ee04a] text-black"
                  : "border border-white/15 bg-white/5 text-white/75 hover:text-white"
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {filteredRequests.length === 0 ? (
        <TicketCard variant="dark" perforated={false}>
          <p className="font-mono text-xs text-white/60">
            No capacity increase requests in this queue.
          </p>
        </TicketCard>
      ) : (
        <div className="space-y-4">
          {filteredRequests.map((req) => {
            const extraAsked = Math.max(0, req.requestedCapacity - req.currentCapacity);
            const customVal =
              customApprovedMap[req.id] !== undefined
                ? customApprovedMap[req.id]
                : String(req.requestedCapacity);

            const matchedEvent = events.find((e) => e.id === req.eventId);
            const hostRef = matchedEvent?.host as
              | { id?: string; hostId?: string; displayName?: string }
              | undefined;
            const matchedHost = hosts.find(
              (h) =>
                h.id === hostRef?.id ||
                h.id === hostRef?.hostId ||
                (Boolean(hostRef?.displayName) && h.displayName === hostRef?.displayName)
            );
            const hostEventsCount = events.filter((e) => {
              const ref = e.host as
                | { id?: string; hostId?: string; displayName?: string }
                | undefined;
              return (
                (matchedHost && (ref?.id === matchedHost.id || ref?.hostId === matchedHost.id)) ||
                (Boolean(hostRef?.displayName) && ref?.displayName === hostRef?.displayName)
              );
            }).length;

            return (
              <TicketCard key={req.id} variant="dark">
                <div className="space-y-4">
                  <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-start">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge status={req.status} />
                        <span className="rounded bg-[#9ee04a]/15 px-2 py-0.5 font-mono text-[10px] font-bold text-[#9ee04a]">
                          +{extraAsked} Extra Tickets Requested
                        </span>
                      </div>
                      <h2 className="font-mono text-base font-extrabold text-white">
                        {req.eventTitle || req.eventId} —{" "}
                        <span className="text-[#9ee04a]">{req.ticketTypeName || "Tier"}</span>
                      </h2>
                      <p className="font-mono text-xs text-white/75">
                        Current Limit: <strong>{req.currentCapacity}</strong> • Sold:{" "}
                        <strong>{req.soldCount ?? req.currentCapacity}</strong> • Requested New
                        Limit: <strong className="text-[#9ee04a]">{req.requestedCapacity}</strong>
                      </p>
                      <p className="text-xs text-white/70">Reason: {req.reason}</p>
                      <p className="font-mono text-[11px] text-white/50">
                        Host History:{" "}
                        {matchedHost?.displayName || hostRef?.displayName || "Host"} •{" "}
                        {matchedHost?.isVerified ? "Verified Host" : "Unverified"} •{" "}
                        {hostEventsCount} total events
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedReq(req)}
                      className="min-h-[44px] self-start inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-3.5 py-2 font-mono text-xs font-bold uppercase text-white hover:border-[#9ee04a]"
                    >
                      <Eye className="h-4 w-4" />
                      <span>Details</span>
                    </button>
                  </div>

                  {req.status === "PENDING" && (
                    <div className="flex flex-col gap-3 border-t border-dashed border-white/15 pt-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-2">
                        <label
                          htmlFor={`custom-cap-${req.id}`}
                          className="font-mono text-xs text-white/70"
                        >
                          Custom Limit:
                        </label>
                        <input
                          id={`custom-cap-${req.id}`}
                          type="number"
                          min={req.currentCapacity + 1}
                          value={customVal}
                          onChange={(e) =>
                            setCustomApprovedMap((prev) => ({
                              ...prev,
                              [req.id]: e.target.value,
                            }))
                          }
                          className="min-h-[44px] w-28 rounded-xl border border-white/20 bg-[#181818] px-3 font-mono text-base text-white"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            handleCapacityDecision(req, "APPROVE", Number(customVal))
                          }
                          className="min-h-[44px] inline-flex items-center gap-1 rounded-xl border border-[#9ee04a]/60 bg-[#9ee04a]/15 px-3.5 py-2 font-mono text-xs font-bold uppercase text-[#9ee04a] hover:bg-[#9ee04a] hover:text-black"
                        >
                          <Sliders className="h-3.5 w-3.5" />
                          <span>Approve Custom</span>
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            handleCapacityDecision(req, "APPROVE", req.requestedCapacity)
                          }
                          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#9ee04a] px-4 py-2 font-mono text-xs font-extrabold uppercase text-black hover:bg-[#b2ee62]"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>Approve ({req.requestedCapacity})</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCapacityDecision(req, "REJECT")}
                          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 font-mono text-xs font-bold uppercase text-white hover:bg-rose-500"
                        >
                          <XCircle className="h-4 w-4" />
                          <span>Reject</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </TicketCard>
            );
          })}
        </div>
      )}

      {/* Capacity Detail Drawer */}
      <DetailDrawer
        open={Boolean(selectedReq)}
        title={selectedReq?.eventTitle || "Capacity Request"}
        subtitle="Host Track Record & Inventory Audit"
        onClose={() => setSelectedReq(null)}
      >
        {selectedReq && (
          <div className="space-y-4 font-mono text-xs">
            <div className="rounded-xl border border-white/15 bg-[#141414] p-4 space-y-2">
              <div className="flex justify-between">
                <span className="text-white/50">Ticket Tier</span>
                <strong className="text-white">{selectedReq.ticketTypeName || "Standard"}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-white/50">Current Hard Limit</span>
                <span className="text-white">{selectedReq.currentCapacity}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/50">Requested New Limit</span>
                <strong className="text-[#9ee04a]">{selectedReq.requestedCapacity}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-white/50">Status</span>
                <StatusBadge status={selectedReq.status} />
              </div>
            </div>

            <div className="rounded-xl border border-white/15 bg-[#141414] p-4 space-y-1.5">
              <p className="font-bold uppercase text-[#9ee04a]">Host Explanation</p>
              <p className="text-white/80 leading-relaxed">{selectedReq.reason}</p>
            </div>

            <div className="rounded-xl border border-white/15 bg-[#141414] p-4 space-y-1.5">
              <p className="font-bold uppercase text-white/70">Event Refund History</p>
              <p className="text-white/75">
                Refunds on this event:{" "}
                <strong>{refunds.filter((r) => r.eventId === selectedReq.eventId).length}</strong>
              </p>
            </div>
          </div>
        )}
      </DetailDrawer>
    </div>
  );
}