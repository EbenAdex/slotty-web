"use client";

import { useState } from "react";
import { CheckCircle2, XCircle, ArrowRight, Loader2 } from "lucide-react";
import { CapacityRequest, MOCK_EXPANSIONS } from "@/lib/expansionsStore";
import { formatDate } from "@/lib/utils";

interface CapacityApprovalQueueProps {
  initialRequests?: CapacityRequest[];
}

export function CapacityApprovalQueue({ initialRequests = MOCK_EXPANSIONS }: CapacityApprovalQueueProps) {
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
        setRequests((prev) => prev.filter((r) => r.id !== requestId));
      }
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between border-b border-slate-100 pb-4">
        <div>
          <h3 className="font-bold text-slate-900 text-base">Host Capacity Expansion Queue</h3>
          <p className="text-xs text-slate-500">
            Review host requests to increase venue ticket capacity limits.
          </p>
        </div>
        <span className="bg-amber-100 text-amber-800 text-xs font-bold px-3 py-1 rounded-full">
          {requests.length} Pending
        </span>
      </div>

      {requests.length === 0 ? (
        <div className="py-8 text-center text-xs text-slate-500 bg-slate-50 rounded-2xl border border-slate-200">
          No pending capacity expansion requests in queue.
        </div>
      ) : (
        <div className="divide-y divide-slate-100 bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
          {requests.map((req) => {
            const hostEmail = (req as any).userEmail || (req as any).hostEmail || "host@slotty.africa";
            const requestedAt = (req as any).createdAt || (req as any).requestedAt || new Date().toISOString();
            const targetCapacity =
              (req as any).requestedCapacity ??
              (req.currentCapacity + ((req as any).requestedIncrease || 0));

            return (
              <div key={req.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h4 className="font-bold text-slate-900 text-sm">{req.eventTitle}</h4>
                    <span className="bg-slate-100 text-slate-700 font-mono text-[10px] px-2 py-0.5 rounded-md">
                      {hostEmail}
                    </span>
                  </div>
                  <p className="text-slate-500">
                    Requested on {formatDate(requestedAt)} • Reason: {req.reason}
                  </p>
                  <div className="flex items-center gap-2 pt-1 font-mono text-[11px]">
                    <span className="text-slate-600">Current: {req.currentCapacity}</span>
                    <ArrowRight className="h-3 w-3 text-slate-400" />
                    <span className="font-bold text-emerald-600">Target: {targetCapacity}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleDecision(req.id, "APPROVE")}
                    disabled={processingId === req.id}
                    className="inline-flex items-center gap-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-3.5 py-2 rounded-xl text-xs transition-colors disabled:opacity-50"
                  >
                    {processingId === req.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    )}
                    <span>Approve Expansion</span>
                  </button>

                  <button
                    onClick={() => handleDecision(req.id, "REJECT")}
                    disabled={processingId === req.id}
                    className="inline-flex items-center gap-1 bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 font-bold px-3 py-2 rounded-xl text-xs transition-colors disabled:opacity-50"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    <span>Reject</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}