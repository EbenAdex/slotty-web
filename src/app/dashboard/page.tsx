"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PlusCircle, LayoutDashboard, Loader2 } from "lucide-react";
import { HostMetrics } from "@/components/host/HostMetrics";
import { EventInventoryList } from "@/components/host/EventInventoryList";
import { CapacityExpansionModal } from "@/components/host/CapacityExpansionModal";
import { Event } from "@/types";

interface DashboardData {
  metrics: {
    totalRevenue: number;
    netEarnings: number;
    totalSold: number;
    totalCapacity: number;
    averageOccupancy: number;
    activeEventsCount: number;
  };
  events: Event[];
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedEventForExpansion, setSelectedEventForExpansion] = useState<Event | null>(null);

  useEffect(() => {
    fetch("/api/v1/host/dashboard")
      .then((res) => res.json())
      .then((res) => {
        if (res.success) {
          setData(res.data);
        }
      })
      .finally(() => setIsLoading(false));
  }, []);

  if (isLoading) {
    return (
      <div className="py-20 text-center space-y-3">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-600 mx-auto" />
        <p className="text-xs text-slate-500">Loading host metrics & event inventory...</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="py-12 text-center text-xs text-red-600">
        Failed to load host dashboard data.
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-8 py-6 pb-12">
      {/* Dashboard Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <LayoutDashboard className="h-6 w-6 text-emerald-600" />
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Host Dashboard</h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-600">
            Real-time revenue metrics, capacity tracking, and ticket inventory management.
          </p>
        </div>

        <Link
          href="/host"
          className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-2.5 rounded-xl text-xs transition-colors self-start sm:self-auto"
        >
          <PlusCircle className="h-4 w-4" />
          <span>Create New Event</span>
        </Link>
      </div>

      {/* Analytics Summary */}
      <HostMetrics metrics={data.metrics} />

      {/* Event Inventory Table */}
      <EventInventoryList
        events={data.events}
        onRequestExpansion={(evt) => setSelectedEventForExpansion(evt)}
      />

      {/* Expansion Request Modal */}
      <CapacityExpansionModal
        event={selectedEventForExpansion}
        onClose={() => setSelectedEventForExpansion(null)}
      />
    </div>
  );
}