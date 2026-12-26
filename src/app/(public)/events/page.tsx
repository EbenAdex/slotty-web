"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import Image from "next/image";
import { Search, Calendar, MapPin, ArrowRight, Loader2 } from "lucide-react";
import { apiRequest } from "@/lib/api-client";
import { SlottyVerifiedBadge } from "@/components/shared/SlottyVerifiedBadge";
import {
  getEffectiveEventStatus,
  getEventLifecyclePhase,
  resolveEndAt,
  resolveStartAt,
  type EventLifecyclePhase,
} from "@/lib/event-expiry";

interface DirectoryEvent {
  id: string;
  slug: string;
  title: string;
  status?: string;
  city?: string;
  venueName?: string;
  startAt?: string;
  startsAt?: string;
  startDate?: string;
  endAt?: string;
  endsAt?: string;
  endDate?: string;
  bannerUrl?: string;
  minPrice?: number;
  minPriceMinor?: number;
  hostName?: string | null;
  host?: {
    id?: string;
    hostId?: string;
    displayName?: string | null;
    organisationName?: string | null;
    isVerified?: boolean;
  } | null;
}

function toAscMs(iso?: string | null): number {
  if (!iso) return Number.POSITIVE_INFINITY;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : Number.POSITIVE_INFINITY;
}

function toDescMs(iso?: string | null): number {
  if (!iso) return Number.NEGATIVE_INFINITY;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : Number.NEGATIVE_INFINITY;
}

function formatPrice(ev: DirectoryEvent): string {
  const naira =
    typeof ev.minPrice === "number"
      ? ev.minPrice
      : typeof ev.minPriceMinor === "number"
      ? ev.minPriceMinor / 100
      : 0;
  if (!naira || naira <= 0) return "Free";
  return `₦${naira.toLocaleString("en-NG")}`;
}

function formatEndTime(iso?: string | null): string | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toLocaleString("en-NG", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function DirectoryEventCard({
  ev,
  phase,
  nowMs,
}: {
  ev: DirectoryEvent;
  phase: EventLifecyclePhase;
  nowMs: number;
}) {
  const rawStart = resolveStartAt(ev);
  const rawEnd = resolveEndAt(ev);
  const effectiveStatus = getEffectiveEventStatus(ev, nowMs);
  const isCompleted = phase === "COMPLETED";
  const isLive = phase === "LIVE";
  const formattedEnd = formatEndTime(rawEnd);
  const hostId = ev.host?.hostId || ev.host?.id;
  const hostLabel =
    ev.host?.displayName || ev.host?.organisationName || ev.hostName || null;

  const completedBadgeLabel =
    effectiveStatus === "CANCELLED" || effectiveStatus === "SUSPENDED"
      ? effectiveStatus
      : "COMPLETED";

  const footerLabel = isCompleted
    ? "View Event Details"
    : isLive
    ? "Live • Select Tickets"
    : "Select Tickets";

  return (
    <div
      className={`group relative rounded-2xl border overflow-hidden transition-colors flex flex-col justify-between ${
        isCompleted
          ? "border-white/10 bg-[#0d0d0d] hover:border-zinc-500/60"
          : isLive
          ? "border-[#9ee04a]/40 bg-[#0f0f0f] hover:border-[#9ee04a]"
          : "border-white/10 bg-[#0f0f0f] hover:border-[#9ee04a]/60"
      }`}
    >
      <Link
        href={`/events/${ev.slug}`}
        aria-label={ev.title}
        className="absolute inset-0 z-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#9ee04a]"
      />

      <div className="relative z-[1] pointer-events-none">
        <div className="aspect-[16/9] bg-[#161616] relative overflow-hidden">
          {ev.bannerUrl ? (
            <Image
              src={ev.bannerUrl}
              alt={ev.title}
              fill
              unoptimized
              className={`object-cover transition-transform duration-300 ${
                isCompleted
                  ? "grayscale opacity-65 group-hover:opacity-80"
                  : "group-hover:scale-105"
              }`}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-xs font-mono text-white/30">
              SLOTTY LIVE
            </div>
          )}

          {(isLive || isCompleted || hostLabel) && (
            <div className="absolute top-3 left-3 flex max-w-[calc(100%-6.5rem)] flex-wrap items-center gap-1.5">
              {isLive && (
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#9ee04a] px-2.5 py-1 text-[10px] font-mono font-extrabold uppercase text-black">
                  <span className="h-1.5 w-1.5 rounded-full bg-black animate-pulse" />
                  Live Now
                </span>
              )}

              {isCompleted && (
                <span
                  className={`rounded-lg border px-2.5 py-1 text-[10px] font-mono font-bold uppercase backdrop-blur-md ${
                    completedBadgeLabel === "CANCELLED" || completedBadgeLabel === "SUSPENDED"
                      ? "border-rose-500/40 bg-rose-950/80 text-rose-300"
                      : "border-zinc-500/40 bg-black/80 text-zinc-300"
                  }`}
                >
                  {completedBadgeLabel}
                </span>
              )}

              {hostLabel &&
                (hostId ? (
                  <Link
                    href={`/hosts/${encodeURIComponent(hostId)}`}
                    className={`pointer-events-auto max-w-[140px] truncate rounded-lg border px-2.5 py-1 text-[10px] font-mono font-bold uppercase backdrop-blur-md transition-colors hover:border-[#9ee04a] hover:text-[#9ee04a] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9ee04a] ${
                      isCompleted
                        ? "border-zinc-500/40 bg-black/80 text-zinc-200"
                        : "border-white/25 bg-black/75 text-white"
                    }`}
                    title={`View ${hostLabel}'s profile`}
                  >
                    {hostLabel}
                    {ev.host?.isVerified && (
                      <SlottyVerifiedBadge variant="icon" size="sm" className="ml-1" />
                    )}
                  </Link>
                ) : (
                  <span
                    className={`max-w-[140px] truncate rounded-lg border px-2.5 py-1 text-[10px] font-mono font-bold uppercase backdrop-blur-md ${
                      isCompleted
                        ? "border-zinc-500/40 bg-black/80 text-zinc-200"
                        : "border-white/25 bg-black/75 text-white/85"
                    }`}
                  >
                    {hostLabel}
                  </span>
                ))}
            </div>
          )}

          <span
            className={`absolute top-3 right-3 shrink-0 rounded-lg bg-black/80 backdrop-blur-md border border-white/15 px-2.5 py-1 text-xs font-mono font-bold ${
              isCompleted ? "text-zinc-300" : "text-[#9ee04a]"
            }`}
          >
            {formatPrice(ev)}
          </span>
        </div>

        <div className="p-5 space-y-2.5">
          {rawStart && (
            <div
              className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-mono ${
                isCompleted ? "text-zinc-400" : "text-[#9ee04a]"
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5" />
                <span>
                  {new Date(rawStart).toLocaleDateString("en-NG", {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </span>
              </span>
              {isLive && formattedEnd && (
                <span className="text-white/60">• Ends {formattedEnd}</span>
              )}
              {isCompleted && formattedEnd && (
                <span className="text-zinc-500">• Ended {formattedEnd}</span>
              )}
            </div>
          )}

          <h3
            className={`text-lg font-extrabold transition-colors line-clamp-2 ${
              isCompleted
                ? "text-white/80 group-hover:text-white"
                : "text-white group-hover:text-[#9ee04a]"
            }`}
          >
            {ev.title}
          </h3>

          {(ev.venueName || ev.city) && (
            <p className="flex items-center gap-1.5 text-xs text-white/60">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-white/40" />
              <span className="truncate">
                {[ev.venueName, ev.city].filter(Boolean).join(" • ")}
              </span>
            </p>
          )}
        </div>
      </div>

      <div
        className={`relative z-[1] pointer-events-none px-5 py-3.5 border-t border-white/10 flex items-center justify-between text-xs font-mono font-bold ${
          isCompleted
            ? "text-zinc-400 group-hover:text-white"
            : "text-white/80 group-hover:text-[#9ee04a]"
        }`}
      >
        <span>{footerLabel}</span>
        <ArrowRight className="h-4 w-4" />
      </div>
    </div>
  );
}

export default function ExploreEventsPage() {
  const [events, setEvents] = useState<DirectoryEvent[]>([]);
  const [cities, setCities] = useState<string[]>([]);
  const [categories, setCategories] = useState<{ slug: string; name: string }[]>([]);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const [query, setQuery] = useState("");
  const [selectedCity, setSelectedCity] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    Promise.all([
      apiRequest<unknown>("/api/v1/cities", { skipAuth: true }).catch(() => []),
      apiRequest<unknown>("/api/v1/categories", { skipAuth: true }).catch(() => []),
    ]).then(([citiesRes, catsRes]) => {
      const rawCities = Array.isArray(citiesRes)
        ? citiesRes
        : (citiesRes as { cities?: unknown[]; items?: unknown[] })?.cities ||
          (citiesRes as { cities?: unknown[]; items?: unknown[] })?.items ||
          [];

      const normalizedCities = Array.from(
        new Set(
          rawCities
            .map((c) =>
              typeof c === "string"
                ? c.trim()
                : typeof c === "object" && c !== null && "name" in c
                ? String((c as { name?: unknown }).name || "").trim()
                : ""
            )
            .filter(Boolean)
        )
      );

      const rawCats = Array.isArray(catsRes)
        ? catsRes
        : (
            catsRes as {
              categories?: { slug: string; name: string }[];
              items?: { slug: string; name: string }[];
            }
          )?.categories ||
          (
            catsRes as {
              categories?: { slug: string; name: string }[];
              items?: { slug: string; name: string }[];
            }
          )?.items ||
          [];

      setCities(normalizedCities);
      setCategories(rawCats);
    });
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);

    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (selectedCity) params.set("city", selectedCity);
    if (selectedCategory) params.set("category", selectedCategory);
    params.set("includePast", "true");

    const qs = params.toString();
    apiRequest<DirectoryEvent[] | { items: DirectoryEvent[] }>(
      `/api/v1/events${qs ? `?${qs}` : ""}`,
      { skipAuth: true }
    )
      .then((res) => {
        if (!active) return;
        setEvents(Array.isArray(res) ? res : res?.items || []);
        setNowMs(Date.now());
      })
      .catch(() => {
        if (active) setEvents([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [query, selectedCity, selectedCategory]);

  const { liveEvents, upcomingEvents, completedEvents } = useMemo(() => {
    const live: DirectoryEvent[] = [];
    const upcoming: DirectoryEvent[] = [];
    const completed: DirectoryEvent[] = [];

    for (const ev of events) {
      const phase = getEventLifecyclePhase(ev, nowMs);
      if (phase === "LIVE") live.push(ev);
      else if (phase === "COMPLETED") completed.push(ev);
      else upcoming.push(ev);
    }

    live.sort((a, b) => toAscMs(resolveEndAt(a)) - toAscMs(resolveEndAt(b)));
    upcoming.sort((a, b) => toAscMs(resolveStartAt(a)) - toAscMs(resolveStartAt(b)));
    completed.sort(
      (a, b) =>
        toDescMs(resolveEndAt(b) || resolveStartAt(b)) -
        toDescMs(resolveEndAt(a) || resolveStartAt(a))
    );

    return {
      liveEvents: live,
      upcomingEvents: upcoming,
      completedEvents: completed,
    };
  }, [events, nowMs]);

  return (
    <div className="min-h-screen bg-[#070707] text-white py-10 px-4">
      <div className="max-w-6xl mx-auto space-y-8">
        <div className="space-y-2">
          <p className="text-xs font-mono uppercase tracking-wider text-[#9ee04a]">
            Live Directory
          </p>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight">Explore Events</h1>
        </div>

        {/* Search & Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-2xl border border-white/10 bg-[#0f0f0f] p-4">
          <div className="relative">
            <Search className="h-4 w-4 text-white/40 absolute left-3.5 top-3" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search events, artists, venues..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-[#9ee04a]"
            />
          </div>

          <select
            value={selectedCity}
            onChange={(e) => setSelectedCity(e.target.value)}
            aria-label="Filter by city"
            className="w-full px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white focus:outline-none focus:border-[#9ee04a]"
          >
            <option value="">All Cities</option>
            {cities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            aria-label="Filter by category"
            className="w-full px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white focus:outline-none focus:border-[#9ee04a]"
          >
            <option value="">All Categories</option>
            {categories.map((cat) => (
              <option key={cat.slug} value={cat.slug}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>

        {/* Event Sections */}
        {loading ? (
          <div className="py-16 flex items-center justify-center gap-2 text-xs font-mono text-white/60">
            <Loader2 className="h-5 w-5 animate-spin text-[#9ee04a]" />
            <span>Loading live events...</span>
          </div>
        ) : events.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-12 text-center space-y-3">
            <p className="text-sm text-white/70">No events match your current filters.</p>
            {(query || selectedCity || selectedCategory) && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setSelectedCity("");
                  setSelectedCategory("");
                }}
                className="text-xs font-mono font-bold text-[#9ee04a] hover:underline"
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-12">
            {liveEvents.length > 0 && (
              <section className="space-y-4">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <div className="flex items-center gap-2.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#9ee04a] animate-pulse" />
                    <h2 className="text-xl font-black tracking-tight">Live Now</h2>
                  </div>
                  <span className="text-xs font-mono text-[#9ee04a]">
                    {liveEvents.length} ongoing
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {liveEvents.map((ev) => (
                    <DirectoryEventCard
                      key={ev.id}
                      ev={ev}
                      phase="LIVE"
                      nowMs={nowMs}
                    />
                  ))}
                </div>
              </section>
            )}

            {upcomingEvents.length > 0 && (
              <section className="space-y-4">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <h2 className="text-xl font-black tracking-tight">Upcoming Events</h2>
                  <span className="text-xs font-mono text-white/55">
                    {upcomingEvents.length} upcoming
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {upcomingEvents.map((ev) => (
                    <DirectoryEventCard
                      key={ev.id}
                      ev={ev}
                      phase="UPCOMING"
                      nowMs={nowMs}
                    />
                  ))}
                </div>
              </section>
            )}

            {completedEvents.length > 0 && (
              <section className="space-y-4">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <h2 className="text-xl font-black tracking-tight text-white/80">
                    Completed Events
                  </h2>
                  <span className="text-xs font-mono text-zinc-400">
                    {completedEvents.length} ended
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {completedEvents.map((ev) => (
                    <DirectoryEventCard
                      key={ev.id}
                      ev={ev}
                      phase="COMPLETED"
                      nowMs={nowMs}
                    />
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}