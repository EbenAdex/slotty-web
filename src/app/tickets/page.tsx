"use client";

import { useState } from "react";
import { Ticket, Search } from "lucide-react";
import { useUserTickets } from "@/hooks/useUserTickets";
import { DigitalTicket } from "@/types";
import { TicketCard } from "@/components/tickets/TicketCard";
import { TicketQrModal } from "@/components/tickets/TicketQrModal";
import { LoadingSkeleton, EmptyState } from "@/components/shared/States";

export default function MyTicketsPage() {
  const { data: tickets, isLoading, isError } = useUserTickets();
  const [selectedTicket, setSelectedTicket] = useState<DigitalTicket | null>(null);
  const [filterQuery, setFilterQuery] = useState("");
  const [activeTab, setActiveTab] = useState<"UPCOMING" | "PAST">("UPCOMING");

  const filteredTickets = (tickets || []).filter((ticket) => {
    const matchesSearch =
      ticket.eventTitle.toLowerCase().includes(filterQuery.toLowerCase()) ||
      ticket.orderReference.toLowerCase().includes(filterQuery.toLowerCase());

    const isPast = new Date(ticket.startDate) < new Date();
    return matchesSearch && (activeTab === "UPCOMING" ? !isPast : isPast);
  });

  return (
    <div className="max-w-4xl mx-auto space-y-8 py-6 pb-12">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Ticket className="h-6 w-6 text-emerald-600" />
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">My Tickets</h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-600">
            Access your secure QR entry passes for upcoming hosted events.
          </p>
        </div>

        {/* Tab Filters */}
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 self-start sm:self-auto">
          <button
            onClick={() => setActiveTab("UPCOMING")}
            className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-all ${
              activeTab === "UPCOMING"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-500 hover:text-slate-900"
            }`}
          >
            Upcoming
          </button>
          <button
            onClick={() => setActiveTab("PAST")}
            className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-all ${
              activeTab === "PAST"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-500 hover:text-slate-900"
            }`}
          >
            Past Events
          </button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
        <input
          type="text"
          value={filterQuery}
          onChange={(e) => setFilterQuery(e.target.value)}
          placeholder="Filter by event name or order reference..."
          className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600 bg-white"
        />
      </div>

      {/* Ticket List States */}
      {isLoading && <LoadingSkeleton />}

      {isError && (
        <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-xs text-red-700">
          Failed to load your digital tickets. Please try refreshing.
        </div>
      )}

      {!isLoading && !isError && filteredTickets.length === 0 && (
        <EmptyState
          title="No digital tickets found"
          description={
            filterQuery
              ? "No tickets match your search query."
              : activeTab === "UPCOMING"
              ? "You don't have any upcoming event tickets yet. Explore upcoming events to get started!"
              : "No past event history available."
          }
        />
      )}

      {!isLoading && !isError && filteredTickets.length > 0 && (
        <div className="grid grid-cols-1 gap-4">
          {filteredTickets.map((ticket) => (
            <TicketCard
              key={ticket.id}
              ticket={ticket}
              onSelect={(t) => setSelectedTicket(t)}
            />
          ))}
        </div>
      )}

      {/* QR Modal */}
      <TicketQrModal
        ticket={selectedTicket}
        onClose={() => setSelectedTicket(null)}
      />
    </div>
  );
}