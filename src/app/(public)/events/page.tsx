"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { Search, Calendar, MapPin, ArrowRight, Loader2 } from "lucide-react";
import { apiRequest } from "@/lib/api-client";

interface DirectoryEvent {
  id: string;
  slug: string;
  title: string;
  city?: string;
  venueName?: string;
  startAt?: string;
  startDate?: string;
  bannerUrl?: string;
  minPrice?: number;
  minPriceMinor?: number;
}

export default function ExploreEventsPage() {
  const [events, setEvents] = useState<DirectoryEvent[]>([]);
  const [cities, setCities] = useState<string[]>([]);
  const [categories, setCategories] = useState<{ slug: string; name: string }[]>([]);

  const [query, setQuery] = useState("");
  const [selectedCity, setSelectedCity] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [loading, setLoading] = useState(true);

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
        : (catsRes as { categories?: { slug: string; name: string }[]; items?: { slug: string; name: string }[] })?.categories ||
          (catsRes as { categories?: { slug: string; name: string }[]; items?: { slug: string; name: string }[] })?.items ||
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

    const qs = params.toString();
    apiRequest<DirectoryEvent[] | { items: DirectoryEvent[] }>(
      `/api/v1/events${qs ? `?${qs}` : ""}`,
      { skipAuth: true }
    )
      .then((res) => {
        if (!active) return;
        setEvents(Array.isArray(res) ? res : res?.items || []);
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

  const formatPrice = (ev: DirectoryEvent) => {
    const naira =
      typeof ev.minPrice === "number"
        ? ev.minPrice
        : typeof ev.minPriceMinor === "number"
        ? ev.minPriceMinor / 100
        : 0;
    if (!naira || naira <= 0) return "Free";
    return `₦${naira.toLocaleString("en-NG")}`;
  };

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

        {/* Event Cards */}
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
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {events.map((ev) => {
              const rawDate = ev.startAt || ev.startDate;
              return (
                <Link
                  key={ev.id}
                  href={`/events/${ev.slug}`}
                  className="group rounded-2xl border border-white/10 bg-[#0f0f0f] overflow-hidden hover:border-[#9ee04a]/60 transition-colors flex flex-col justify-between"
                >
                  <div>
                    <div className="aspect-[16/9] bg-[#161616] relative overflow-hidden">
                      {ev.bannerUrl ? (
                        <Image
                          src={ev.bannerUrl}
                          alt={ev.title}
                          fill
                          unoptimized
                          className="object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-xs font-mono text-white/30">
                          SLOTTY LIVE
                        </div>
                      )}
                      <span className="absolute top-3 right-3 rounded-lg bg-black/80 backdrop-blur-md border border-white/15 px-2.5 py-1 text-xs font-mono font-bold text-[#9ee04a]">
                        {formatPrice(ev)}
                      </span>
                    </div>

                    <div className="p-5 space-y-2.5">
                      {rawDate && (
                        <div className="flex items-center gap-2 text-[11px] font-mono text-[#9ee04a]">
                          <Calendar className="h-3.5 w-3.5" />
                          <span>
                            {new Date(rawDate).toLocaleDateString("en-NG", {
                              weekday: "short",
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                          </span>
                        </div>
                      )}
                      <h2 className="text-lg font-extrabold text-white group-hover:text-[#9ee04a] transition-colors line-clamp-2">
                        {ev.title}
                      </h2>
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

                  <div className="px-5 py-3.5 border-t border-white/10 flex items-center justify-between text-xs font-mono font-bold text-white/80 group-hover:text-[#9ee04a]">
                    <span>Select Tickets</span>
                    <ArrowRight className="h-4 w-4" />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}