"use client";

import { useState } from "react";
import { CheckCircle2, XCircle, ShieldAlert, Clock, ArrowRight, Loader2 } from "lucide-react";
import { CapacityRequest } from "@/lib/expansionsStore";
import { formatDate } from "@/lib/utils";

interface CapacityApprovalQueueProps {
  initialRequests: CapacityRequest[];
}

export function CapacityApprovalQueue({ initialRequests }: CapacityApprovalQueueProps) {
  const [requests, setRequests] = useState<CapacityRequest[]>(initialRequests);
  const [processingId, setProcessingId] = useState<string | null>(null);

  const handleDecision = async (requestId: string, action: "APPROVE" | "REJECT") => {
    setProcessingId(requestId);
    try {
      const res = await fetch("/api/v1/admin/expansions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId, action }),
      });

      const data = await res.json();
      if (data.success) {
        setRequests((prev) =>
          prev.map((r) => (r.id === requestId ? { ...r, status: action === "APPROVE" ? "APPROVED" : "REJECTED" } : r))
        );
      }
    } finally {
      setProcessingId(null);
    }
  };

  const pendingRequests = requests.filter((r) => r.status === "PENDING");
  const processedRequests = requests.filter((r) => r.status !== "PENDING");

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-slate-900 text-base">Capacity Expansion Queue</h3>
            <p className="text-xs text-slate-500">
              Host requests for venue expansion requiring NDPA compliance and safety clearance.
            </p>
          </div>
          <span className="bg-amber-100 text-amber-800 font-bold text-xs px-3 py-1 rounded-full">
            {pendingRequests.length} Pending Approval
          </span>
        </div>

        <div className="divide-y divide-slate-100">
          {pendingRequests.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No pending capacity requests in queue.
            </div>
          ) : (
            pendingRequests.map((req) => (
              <div key={req.id} className="p-5 space-y-4 hover:bg-slate-50/50 transition-colors">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-bold text-slate-900 text-sm">{req.eventTitle}</h4>
                      <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                        Host: {req.hostName}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Submitted {formatDate(req.submittedAt)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleDecision(req.id, "REJECT")}
                      disabled={processingId === req.id}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 px-3 py-1.5 rounded-xl border border-rose-200 transition-colors disabled:opacity-50"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      <span>Reject</span>
                    </button>

                    <button
                      onClick={() => handleDecision(req.id, "APPROVE")}
                      disabled={processingId === req.id}
                      className="inline-flex items-center gap-1 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 px-4 py-1.5 rounded-xl transition-colors disabled:opacity-50"
                    >
                      {processingId === req.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                      <span>Approve Expansion</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Current Lock</span>
                    <strong className="text-slate-900">{req.currentCapacity} tickets</strong>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Requested Delta</span>
                    <strong className="text-emerald-600">+{req.requestedIncrease} spots</strong>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">New Total</span>
                    <strong className="text-slate-900">{req.proposedTotal} tickets</strong>
                  </div>
                </div>

                <div className="bg-amber-50/60 p-3 rounded-xl border border-amber-200/60 text-xs text-amber-900 flex items-start gap-2">
                  <ShieldAlert className="h-4 w-4 text-amber-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <strong className="font-semibold block text-[11px]">Venue Clearance Note:</strong>
                    <p className="text-slate-700 text-[11px] mt-0.5">{req.reason}</p>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* History Log */}
      {processedRequests.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm p-5 space-y-3">
          <h4 className="font-bold text-slate-900 text-sm">Reviewed Requests Log</h4>
          <div className="space-y-2">
            {processedRequests.map((r) => (
              <div key={r.id} className="flex justify-between items-center text-xs p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                <div className="flex items-center gap-2">
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${r.status === "APPROVED" ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"}`}>
                    {r.status}
                  </span>
                  <span className="font-semibold text-slate-800">{r.eventTitle}</span>
                </div>
                <span className="text-slate-500 font-mono text-[11px]">{r.currentCapacity} → {r.proposedTotal} Qty</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}