/* eslint-disable @next/next/no-img-element */
"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Search,
  MapPin,
  Calendar,
  Sparkles,
  Ticket,
  ArrowRight,
  ShieldCheck,
  TrendingUp,
  Zap,
  CheckCircle2,
  SlidersHorizontal,
} from "lucide-react";
import { MOCK_EVENTS } from "@/lib/eventsStore";
import { formatCurrency, formatDate } from "@/lib/utils";

const CATEGORIES = [
  { id: "ALL", label: "All Events", icon: Sparkles },
  { id: "Concert & Festival", label: "Concerts & Raves", icon: Zap },
  { id: "Nightlife & Party", label: "Nightlife", icon: TrendingUp },
  { id: "Tech & Business", label: "Tech & Business", icon: Ticket },
  { id: "Culture & Arts", label: "Culture & Arts", icon: Calendar },
];

export default function HomePage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [selectedCity, setSelectedCity] = useState("ALL");

  const filteredEvents = MOCK_EVENTS.filter((event) => {
    const matchesSearch =
      event.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      event.venueName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      event.city.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesCategory =
      selectedCategory === "ALL" || event.category === selectedCategory;

    const matchesCity =
      selectedCity === "ALL" || event.city.toLowerCase() === selectedCity.toLowerCase();

    return matchesSearch && matchesCategory && matchesCity;
  });

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 selection:bg-emerald-500 selection:text-white">
      {/* Dynamic Background Glow Elements */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-7xl h-[420px] bg-gradient-to-b from-emerald-600/15 via-emerald-900/5 to-transparent blur-3xl pointer-events-none" />

      {/* Hero Section */}
      <section className="relative pt-12 pb-16 px-4 max-w-6xl mx-auto space-y-8 text-center sm:text-left">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6">
          <div className="space-y-4 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-bold backdrop-blur-md">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Self-Service Event Discovery & Verified Ticketing</span>
            </div>
            <h1 className="text-4xl sm:text-6xl font-black tracking-tight text-white leading-[1.1]">
              Discover unforgettable experiences across <span className="text-emerald-400">Nigeria</span>.
            </h1>
            <p className="text-sm sm:text-base text-slate-400 font-normal max-w-xl">
              Lock in real-time tickets with instant QR delivery, hard capacity limit guarantees, and zero hidden checkout fees.
            </p>
          </div>

          {/* Host Fast-Track Card */}
          <div className="bg-slate-900/80 border border-slate-800 p-5 rounded-3xl backdrop-blur-xl max-w-sm w-full space-y-3 shadow-2xl text-left">
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-400">
              <Zap className="h-4 w-4" />
              <span>Hosting an Event?</span>
            </div>
            <p className="text-xs text-slate-300">
              Pass our 1-minute <strong>Vibe Check</strong> verification to unlock live ticketing, payout settlements, and gate scanners.
            </p>
            <Link
              href="/host"
              className="w-full inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2.5 px-4 rounded-xl text-xs transition-all shadow-lg"
            >
              <span>Get Host Verification</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {/* Floating Search & Filter Bar */}
        <div className="bg-slate-900/90 border border-slate-800 p-3 sm:p-4 rounded-3xl shadow-2xl backdrop-blur-2xl grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs">
          {/* Keyword Search */}
          <div className="sm:col-span-6 relative flex items-center">
            <Search className="absolute left-4 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search events, artists, or venues..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-11 pr-4 py-3 rounded-2xl bg-slate-950 border border-slate-800 text-white placeholder-slate-500 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
            />
          </div>

          {/* City Location Filter */}
          <div className="sm:col-span-4 relative flex items-center">
            <MapPin className="absolute left-4 h-4 w-4 text-slate-400" />
            <select
              value={selectedCity}
              onChange={(e) => setSelectedCity(e.target.value)}
              className="w-full pl-11 pr-4 py-3 rounded-2xl bg-slate-950 border border-slate-800 text-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/50 appearance-none"
            >
              <option value="ALL">All Locations (Nigeria)</option>
              <option value="Lagos">Lagos</option>
              <option value="Abuja">Abuja</option>
              <option value="Port Harcourt">Port Harcourt</option>
              <option value="Ibadan">Ibadan</option>
            </select>
          </div>

          {/* Filter Status Reset */}
          <div className="sm:col-span-2 flex items-center">
            <button
              onClick={() => {
                setSearchQuery("");
                setSelectedCategory("ALL");
                setSelectedCity("ALL");
              }}
              className="w-full py-3 px-4 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs transition-colors flex items-center justify-center gap-1.5"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      </section>

      {/* Category Selection Tabs */}
      <section className="max-w-6xl mx-auto px-4 pb-8 overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-2.5 min-w-max">
          {CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const isSelected = selectedCategory === cat.id;

            return (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold transition-all border ${
                  isSelected
                    ? "bg-emerald-500 text-slate-950 border-emerald-400 shadow-lg shadow-emerald-500/20"
                    : "bg-slate-900/60 text-slate-400 border-slate-800 hover:border-slate-700 hover:text-slate-200"
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${isSelected ? "text-slate-950" : "text-emerald-400"}`} />
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Main Event Showcase Grid */}
      <section className="max-w-6xl mx-auto px-4 pb-20 space-y-6">
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div>
            <h2 className="text-xl font-extrabold text-white tracking-tight">Upcoming Events</h2>
            <p className="text-xs text-slate-400">
              Showing {filteredEvents.length} verified event{filteredEvents.length === 1 ? "" : "s"}
            </p>
          </div>

          <span className="text-xs font-bold text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/20">
            Hard Capacity Protection Active
          </span>
        </div>

        {filteredEvents.length === 0 ? (
          <div className="py-20 text-center bg-slate-900/50 rounded-3xl border border-slate-800 space-y-3">
            <Ticket className="h-10 w-10 text-slate-600 mx-auto" />
            <h3 className="font-bold text-slate-300 text-base">No events found matching your search</h3>
            <p className="text-xs text-slate-500">Try adjusting your category pills or search keywords.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredEvents.map((event) => {
              const capacityPercent = Math.round((event.ticketsSold / event.totalCapacity) * 100);
              const lowestPrice = Math.min(...event.ticketTiers.map((t) => t.price));

              return (
                <Link
                  key={event.id}
                  href={`/events/${event.slug}`}
                  className="group bg-slate-900/70 rounded-3xl border border-slate-800/80 overflow-hidden hover:border-emerald-500/50 hover:shadow-2xl hover:shadow-emerald-500/10 transition-all duration-300 flex flex-col"
                >
                  {/* Event Cover Image */}
                  <div className="relative aspect-[16/10] overflow-hidden bg-slate-950">
                    <img
                      src={event.bannerUrl}
                      alt={event.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-transparent to-transparent opacity-80" />

                    {/* Price Tag Badge */}
                    <div className="absolute top-3 right-3 bg-slate-950/80 backdrop-blur-md border border-slate-700/60 text-white font-extrabold text-xs px-3 py-1 rounded-full">
                      {lowestPrice === 0 ? "FREE" : formatCurrency(lowestPrice)}
                    </div>

                    {/* Category Badge */}
                    <div className="absolute bottom-3 left-3 bg-emerald-500/20 backdrop-blur-md border border-emerald-500/40 text-emerald-300 text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                      {event.category}
                    </div>
                  </div>

                  {/* Card Content Body */}
                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-2">
                      <h3 className="font-extrabold text-white text-base group-hover:text-emerald-400 transition-colors line-clamp-1">
                        {event.title}
                      </h3>

                      <div className="space-y-1 text-xs text-slate-400 font-medium">
                        <div className="flex items-center gap-2">
                          <Calendar className="h-3.5 w-3.5 text-emerald-400 flex-shrink-0" />
                          <span>{formatDate(event.startDate)} • {event.startTime}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <MapPin className="h-3.5 w-3.5 text-emerald-400 flex-shrink-0" />
                          <span className="line-clamp-1">{event.venueName}, {event.city}</span>
                        </div>
                      </div>
                    </div>

                    {/* Capacity Indicator Bar */}
                    <div className="space-y-1.5 pt-3 border-t border-slate-800/80">
                      <div className="flex justify-between items-center text-[10px] font-bold">
                        <span className="text-slate-400">Venue Capacity</span>
                        <span className="text-emerald-400">{capacityPercent}% Claimed</span>
                      </div>
                      <div className="w-full bg-slate-950 h-1.5 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 transition-all duration-300"
                          style={{ width: `${capacityPercent}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* Trust & Legal Footprint Section */}
      <section className="bg-slate-900/40 border-t border-slate-800/80 py-12 px-4">
        <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">
          <div className="flex items-start gap-3 p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
            <ShieldCheck className="h-5 w-5 text-emerald-400 flex-shrink-0 mt-0.5" />
            <div className="space-y-1">
              <strong className="text-white font-bold block text-sm">NDPA 2023 Compliant</strong>
              <p className="text-slate-400 leading-relaxed">
                Unique sequential user tracking for logged-in accounts and privacy-safe cookie consent metrics.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
            <Ticket className="h-5 w-5 text-emerald-400 flex-shrink-0 mt-0.5" />
            <div className="space-y-1">
              <strong className="text-white font-bold block text-sm">Hard Capacity Enforcement</strong>
              <p className="text-slate-400 leading-relaxed">
                Venue capacity limits are strict. Capacity expansion requests require explicit Super-Admin authorization.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
            <CheckCircle2 className="h-5 w-5 text-emerald-400 flex-shrink-0 mt-0.5" />
            <div className="space-y-1">
              <strong className="text-white font-bold block text-sm">Transparent Slotty Fees</strong>
              <p className="text-slate-400 leading-relaxed">
                Free tickets incur ₦0 fees. Paid tickets charge a simple 0.5% + ₦50 platform fee upon settlement.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}