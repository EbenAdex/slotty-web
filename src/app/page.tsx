"use client";

import { useState } from "react";
import { Search, Sparkles } from "lucide-react";
import { useDebounce } from "@/hooks/useDebounce";
import { useEvents } from "@/hooks/useEvents";
import { EventCard } from "@/components/shared/EventCard";
import { CategoryFilter } from "@/components/shared/CategoryFilter";
import { TrustNotes } from "@/components/shared/TrustNotes";
import { LoadingSkeleton, ErrorBanner, EmptyState } from "@/components/shared/States";

export default function HomePage() {
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");

  const debouncedSearch = useDebounce(searchTerm, 300);

  const { data: events, isLoading, isError, error } = useEvents({
    search: debouncedSearch,
    category: selectedCategory,
  });

  return (
    <div className="space-y-8 pb-12">
      {/* Hero Section */}
      <section className="text-center space-y-4 max-w-2xl mx-auto pt-6">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
          <Sparkles className="h-3.5 w-3.5" />
          <span>Nigeria&apos;s Direct Event & Ticketing Engine</span>
        </div>

        <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900 leading-tight">
          Find & Host Live Events Across Africa
        </h1>

        <p className="text-sm sm:text-base text-slate-600">
          Instant QR tickets, secure payments, and strictly enforced venue caps for attendees and event organizers.
        </p>

        {/* Search Box */}
        <div className="relative max-w-xl mx-auto pt-2">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by event title, venue, or city..."
            className="w-full pl-11 pr-4 py-3.5 rounded-xl border border-slate-200 bg-white text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-transparent transition-all placeholder:text-slate-400"
          />
        </div>
      </section>

      {/* Trust Notes */}
      <TrustNotes />

      {/* Discovery & Filter Section */}
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <h2 className="text-xl font-bold text-slate-900">Upcoming Events</h2>
          <CategoryFilter
            selectedCategory={selectedCategory}
            onSelectCategory={setSelectedCategory}
          />
        </div>

        {/* Feed Content States */}
        {isLoading && <LoadingSkeleton />}

        {isError && (
          <ErrorBanner
            message={error instanceof Error ? error.message : "An unexpected error occurred while fetching events."}
          />
        )}

        {!isLoading && !isError && events && events.length === 0 && (
          <EmptyState
            title="No events found"
            description="We couldn't find any events matching your search criteria. Try selecting a different category or clearing your search term."
          />
        )}

        {!isLoading && !isError && events && events.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {events.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}