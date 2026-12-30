"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import Image from "next/image";
import { JetBrains_Mono } from "next/font/google";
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
  Loader2,
} from "lucide-react";
import { apiRequest } from "@/lib/api-client";
import { useAuth } from "@/components/shared/AuthProvider";
import { SlottyVerifiedBadge } from "@/components/shared/SlottyVerifiedBadge";
import { formatNairaFromMinor } from "@/types/api";
import { HomeBanners } from "@/components/HomeBanners";
import {
  getEffectiveEventStatus,
  getEventLifecyclePhase,
  resolveEndAt,
  type EventLifecyclePhase,
} from "@/lib/event-expiry";

const mono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "700", "800"],
});

const DEFAULT_CATEGORIES = [
  { id: "ALL", label: "All Events", icon: Sparkles },
  { id: "Concert & Festival", label: "Concerts & Raves", icon: Zap },
  { id: "Nightlife & Party", label: "Nightlife", icon: TrendingUp },
  { id: "Tech & Business", label: "Tech & Business", icon: Ticket },
  { id: "Culture & Arts", label: "Culture & Arts", icon: Calendar },
];

const DEFAULT_CITIES = ["Lagos", "Abuja", "Port Harcourt", "Ibadan"];

interface LiveEventListItem {
  id: string;
  slug: string;
  title: string;
  bannerUrl?: string | null;
  category?: string | { name?: string; slug?: string } | null;
  city?: string | null;
  venueName?: string | null;
  venue?: { name?: string; city?: string } | null;
  startAt?: string | null;
  startsAt?: string | null;
  startDate?: string | null;
  startTime?: string | null;
  endAt?: string | null;
  endsAt?: string | null;
  endDate?: string | null;
  minPriceMinor?: number;
  minPrice?: number;
  ticketTypes?: { priceMinor: number; remaining?: number; capacity?: number }[];
  totalCapacity?: number;
  ticketsSold?: number;
  status?: string;
  hostName?: string | null;
  host?: {
    id?: string;
    hostId?: string;
    displayName?: string | null;
    organisationName?: string | null;
    slug?: string | null;
    isVerified?: boolean;
  } | null;
}

/**
 * Shared look with the footer: stamp-style perforated edges, circular
 * notches, paper grain and a grayscale crowd photo.
 *
 * Put your crowd photo at: public/images/footer-crowd.jpg
 */
const css = `
.slotty-ticket{
  --notch:16px;
  --stub:140px;
  --stubH:56px;
  --div:
    radial-gradient(circle var(--notch) at var(--stub) 0, transparent calc(var(--notch) - 1px), #000 var(--notch)),
    radial-gradient(circle var(--notch) at var(--stub) 100%, transparent calc(var(--notch) - 1px), #000 var(--notch));
  --mk:
    radial-gradient(circle at 50% 0, transparent 3px, #000 3.5px),
    radial-gradient(circle at 50% 100%, transparent 3px, #000 3.5px),
    radial-gradient(circle at 0 50%, transparent 3px, #000 3.5px),
    radial-gradient(circle at 100% 50%, transparent 3px, #000 3.5px),
    radial-gradient(circle 16px at 0 0, transparent 15px, #000 16px),
    radial-gradient(circle 16px at 100% 0, transparent 15px, #000 16px),
    radial-gradient(circle 16px at 0 100%, transparent 15px, #000 16px),
    radial-gradient(circle 16px at 100% 100%, transparent 15px, #000 16px),
    var(--div);
  -webkit-mask-image: var(--mk);
  mask-image: var(--mk);
  -webkit-mask-size: 13px 100%, 13px 100%, 100% 13px, 100% 13px, 100% 100%, 100% 100%, 100% 100%, 100% 100%, 100% 100%, 100% 100%;
  mask-size: 13px 100%, 13px 100%, 100% 13px, 100% 13px, 100% 100%, 100% 100%, 100% 100%, 100% 100%, 100% 100%, 100% 100%;
  -webkit-mask-repeat: repeat-x, repeat-x, repeat-y, repeat-y, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat;
  mask-repeat: repeat-x, repeat-x, repeat-y, repeat-y, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat;
  -webkit-mask-position: 0 0;
  mask-position: 0 0;
  -webkit-mask-composite: source-in;
  mask-composite: intersect;
}
@media (max-width:767px){
  .slotty-ticket{
    --div:
      radial-gradient(circle var(--notch) at 0 var(--stubH), transparent calc(var(--notch) - 1px), #000 var(--notch)),
      radial-gradient(circle var(--notch) at 100% var(--stubH), transparent calc(var(--notch) - 1px), #000 var(--notch));
  }
}
.slotty-card{
  --tearY:168px;
  --n:12px;
  --mk:
    radial-gradient(circle at 50% 0, transparent 3px, #000 3.5px),
    radial-gradient(circle at 50% 100%, transparent 3px, #000 3.5px),
    radial-gradient(circle at 0 50%, transparent 3px, #000 3.5px),
    radial-gradient(circle at 100% 50%, transparent 3px, #000 3.5px),
    radial-gradient(circle var(--n) at 0 var(--tearY), transparent calc(var(--n) - 1px), #000 var(--n)),
    radial-gradient(circle var(--n) at 100% var(--tearY), transparent calc(var(--n) - 1px), #000 var(--n));
  -webkit-mask-image: var(--mk);
  mask-image: var(--mk);
  -webkit-mask-size: 13px 100%, 13px 100%, 100% 13px, 100% 13px, 100% 100%, 100% 100%;
  mask-size: 13px 100%, 13px 100%, 100% 13px, 100% 13px, 100% 100%, 100% 100%;
  -webkit-mask-repeat: repeat-x, repeat-x, repeat-y, repeat-y, no-repeat, no-repeat;
  mask-repeat: repeat-x, repeat-x, repeat-y, repeat-y, no-repeat, no-repeat;
  -webkit-mask-position: 0 0;
  mask-position: 0 0;
  -webkit-mask-composite: source-in;
  mask-composite: intersect;
}
.slotty-grain{position:relative;isolation:isolate}
.slotty-grain::before{
  content:"";position:absolute;inset:0;pointer-events:none;opacity:.35;mix-blend-mode:multiply;
  background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .55 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>");
}
.slotty-photo{
  background:
    radial-gradient(60% 50% at 25% 10%, rgba(255,255,255,.18), transparent 70%),
    radial-gradient(40% 40% at 80% 5%, rgba(255,255,255,.12), transparent 70%),
    url("/images/footer-crowd.jpg") center / cover no-repeat,
    #0b0b0b;
  filter:grayscale(1) contrast(1.15) brightness(.6);
}
.no-scrollbar{-ms-overflow-style:none;scrollbar-width:none}
.no-scrollbar::-webkit-scrollbar{display:none}
`;

function dateChip(startIso?: string | null) {
  if (!startIso) return { day: "", month: "" };
  const d = new Date(startIso);
  if (isNaN(d.getTime())) return { day: "", month: "" };
  return {
    day: d.toLocaleDateString("en-GB", { day: "2-digit" }),
    month: d.toLocaleDateString("en-GB", { month: "short" }).toUpperCase(),
  };
}

function formatEventDateAndTime(event: LiveEventListItem) {
  const raw = event.startAt || event.startsAt || event.startDate;
  if (!raw) return "Date TBA";
  const d = new Date(raw);
  if (isNaN(d.getTime())) return raw;

  const datePart = d.toLocaleDateString("en-NG", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const timePart =
    event.startTime ||
    d.toLocaleTimeString("en-NG", {
      hour: "2-digit",
      minute: "2-digit",
    });

  return `${datePart} • ${timePart}`;
}

function getCategoryLabel(category: LiveEventListItem["category"]): string {
  if (!category) return "Experience";
  if (typeof category === "string") return category;
  return category.name || category.slug || "Experience";
}

function getLowestPriceMinor(event: LiveEventListItem): number {
  if (Array.isArray(event.ticketTypes) && event.ticketTypes.length > 0) {
    return Math.min(...event.ticketTypes.map((t) => t.priceMinor || 0));
  }
  if (typeof event.minPriceMinor === "number") return event.minPriceMinor;
  if (typeof event.minPrice === "number") return Math.round(event.minPrice * 100);
  return 0;
}

export default function HomePage() {
  const { user, isLoading: authLoading } = useAuth();
  const [events, setEvents] = useState<LiveEventListItem[]>([]);
  const [cities, setCities] = useState<string[]>(DEFAULT_CITIES);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [selectedCity, setSelectedCity] = useState("ALL");
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [phaseFilter, setPhaseFilter] = useState<"ALL" | "ACTIVE" | "COMPLETED">("ALL");

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let active = true;

    async function loadLiveCatalog() {
      try {
        const [eventsRes, citiesRes] = await Promise.all([
          apiRequest<LiveEventListItem[] | { items: LiveEventListItem[] }>("/api/v1/events?includePast=true", {
            skipAuth: true,
          }).catch(() => []),
          apiRequest<unknown>("/api/v1/cities", {
            skipAuth: true,
          }).catch(() => []),
        ]);

        if (!active) return;

        const list = Array.isArray(eventsRes) ? eventsRes : eventsRes?.items || [];
        setEvents(list);
        setNowMs(Date.now());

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

        if (normalizedCities.length > 0) {
          setCities(normalizedCities);
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadLiveCatalog();
    return () => {
      active = false;
    };
  }, []);

  const filteredEvents = useMemo(() => {
    return events.filter((event) => {
      const venue = event.venue?.name || event.venueName || "";
      const city = event.venue?.city || event.city || "";
      const hostLabel = [
        event.host?.displayName,
        event.host?.organisationName,
        event.hostName,
      ]
        .filter(Boolean)
        .join(" ");
      const categoryName = getCategoryLabel(event.category);

      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        event.title.toLowerCase().includes(q) ||
        venue.toLowerCase().includes(q) ||
        city.toLowerCase().includes(q) ||
        hostLabel.toLowerCase().includes(q);

      const matchesCategory =
        selectedCategory === "ALL" ||
        categoryName.toLowerCase() === selectedCategory.toLowerCase();

      const matchesCity =
        selectedCity === "ALL" || city.toLowerCase() === selectedCity.toLowerCase();

      return matchesSearch && matchesCategory && matchesCity;
    });
  }, [events, searchQuery, selectedCategory, selectedCity]);

  const { liveEvents, upcomingEvents, completedEvents } = useMemo(() => {
    const live: LiveEventListItem[] = [];
    const upcoming: LiveEventListItem[] = [];
    const completed: LiveEventListItem[] = [];

    for (const event of filteredEvents) {
      const phase = getEventLifecyclePhase(event, nowMs);
      if (phase === "LIVE") live.push(event);
      else if (phase === "COMPLETED") completed.push(event);
      else upcoming.push(event);
    }

    const toMs = (iso?: string | null, fallback = Number.POSITIVE_INFINITY) => {
      if (!iso) return fallback;
      const ms = Date.parse(iso);
      return Number.isFinite(ms) ? ms : fallback;
    };

    live.sort((a, b) => toMs(resolveEndAt(a)) - toMs(resolveEndAt(b)));
    upcoming.sort(
      (a, b) =>
        toMs(a.startAt || a.startsAt || a.startDate) -
        toMs(b.startAt || b.startsAt || b.startDate)
    );
    completed.sort(
      (a, b) =>
        toMs(
          resolveEndAt(b) || b.startAt || b.startsAt || b.startDate,
          Number.NEGATIVE_INFINITY
        ) -
        toMs(
          resolveEndAt(a) || a.startAt || a.startsAt || a.startDate,
          Number.NEGATIVE_INFINITY
        )
    );

    return {
      liveEvents: live,
      upcomingEvents: upcoming,
      completedEvents: completed,
    };
  }, [filteredEvents, nowMs]);

  const showLive = phaseFilter !== "COMPLETED" && liveEvents.length > 0;
  const showUpcoming = phaseFilter !== "COMPLETED" && upcomingEvents.length > 0;
  const showCompleted = phaseFilter !== "ACTIVE" && completedEvents.length > 0;
  const visibleCount =
    (showLive ? liveEvents.length : 0) +
    (showUpcoming ? upcomingEvents.length : 0) +
    (showCompleted ? completedEvents.length : 0);

  const renderEventCard = (event: LiveEventListItem, phase: EventLifecyclePhase) => {
    const totalCap = event.totalCapacity || 0;
    const sold = event.ticketsSold || 0;
    const capacityPercent =
      totalCap > 0 ? Math.min(100, Math.round((sold / totalCap) * 100)) : 0;
    const soldOut =
      event.status === "SOLD_OUT" || (totalCap > 0 && capacityPercent >= 100);
    const effectiveStatus = getEffectiveEventStatus(event, nowMs);
    const isLive = phase === "LIVE";
    const isCompleted = phase === "COMPLETED";
    const lowestPriceMinor = getLowestPriceMinor(event);
    const chip = dateChip(event.startAt || event.startsAt || event.startDate);
    const categoryLabel = getCategoryLabel(event.category);
    const venueLabel = event.venue?.name || event.venueName || "Venue TBA";
    const cityLabel = event.venue?.city || event.city || "Nigeria";
    const hostId = event.host?.hostId || event.host?.id;
    const hostLabel =
      event.host?.displayName || event.host?.organisationName || event.hostName || null;
    const rawEnd = resolveEndAt(event);
    const endMs = rawEnd ? Date.parse(rawEnd) : NaN;
    const endLabel = Number.isFinite(endMs)
      ? new Date(endMs).toLocaleString("en-NG", {
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        })
      : null;
    const completedBadge =
      effectiveStatus === "CANCELLED" || effectiveStatus === "SUSPENDED"
        ? effectiveStatus
        : "COMPLETED";

    return (
      <li
        key={event.id}
        className="transition-[filter,transform] duration-300 focus-within:[filter:drop-shadow(0_0_2px_#9ee04a)_drop-shadow(0_0_2px_#9ee04a)] motion-reduce:transition-none [@media(hover:hover)]:hover:-translate-y-1 [@media(hover:hover)]:hover:[filter:drop-shadow(0_10px_20px_rgba(158,224,74,0.22))]"
      >
        <div
          className={`slotty-card group relative block bg-[#cbc6c5] text-[#0b0b0b] ${
            isCompleted ? "opacity-85" : ""
          }`}
        >
          <Link
            href={`/events/${event.slug}`}
            aria-label={event.title}
            className="absolute inset-0 z-0 focus:outline-none"
          />

          {/* Cover */}
          <div className="pointer-events-none relative z-[1] h-[168px] overflow-hidden bg-black">
            {event.bannerUrl ? (
              <Image
                src={event.bannerUrl}
                alt={event.title}
                fill
                unoptimized
                className={`object-cover transition duration-500 motion-reduce:transition-none ${
                  isCompleted
                    ? "grayscale opacity-65 group-hover:opacity-85"
                    : "[@media(hover:hover)]:grayscale [@media(hover:hover)]:group-hover:scale-105 [@media(hover:hover)]:group-hover:grayscale-0"
                }`}
              />
            ) : (
              <div
                className={`${mono.className} flex h-full w-full items-center justify-center text-xs font-bold uppercase tracking-widest text-white/40`}
              >
                SLOTTY VERIFIED
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/30" />

            <div className="absolute left-3 top-3 flex max-w-[calc(100%-6.5rem)] flex-wrap items-center gap-1.5">
              <span
                className={`${mono.className} border border-white/30 bg-black/70 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-white`}
              >
                {categoryLabel}
              </span>
              {isLive && (
                <span
                  className={`${mono.className} inline-flex items-center gap-1 border border-black bg-[#9ee04a] px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider text-black`}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-black animate-pulse" />
                  Live Now
                </span>
              )}
              {isCompleted && (
                <span
                  className={`${mono.className} border border-white/30 bg-black/85 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-200`}
                >
                  {completedBadge}
                </span>
              )}
              {hostLabel &&
                (hostId ? (
                  <Link
                    href={`/hosts/${encodeURIComponent(hostId)}`}
                    className={`${mono.className} pointer-events-auto max-w-[130px] truncate border border-white/30 bg-black/80 px-2 py-1 text-[10px] font-bold uppercase tracking-wider transition-colors hover:border-[#9ee04a] hover:text-[#9ee04a] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9ee04a] ${
                      isCompleted ? "text-zinc-200" : "text-white"
                    }`}
                    title={`View ${hostLabel}'s profile`}
                  >
                    {hostLabel}
                    {event.host?.isVerified && (
                      <SlottyVerifiedBadge variant="icon" size="sm" className="ml-1" />
                    )}
                  </Link>
                ) : (
                  <span
                    className={`${mono.className} max-w-[130px] truncate border border-white/30 bg-black/80 px-2 py-1 text-[10px] font-bold uppercase tracking-wider ${
                      isCompleted ? "text-zinc-200" : "text-white/85"
                    }`}
                  >
                    {hostLabel}
                  </span>
                ))}
            </div>

            <span
              className={`${mono.className} absolute right-3 top-3 shrink-0 border border-black px-2.5 py-1 text-[11px] font-extrabold uppercase ${
                isCompleted ? "bg-zinc-300 text-black" : "bg-[#9ee04a] text-black"
              }`}
            >
              {lowestPriceMinor === 0 ? "Free" : formatNairaFromMinor(lowestPriceMinor)}
            </span>
            {chip.day && (
              <div
                className={`${mono.className} absolute bottom-3 left-3 flex items-baseline gap-1.5 bg-black/80 px-2.5 py-1 text-white`}
              >
                <span
                  className={`text-xl font-extrabold leading-none ${
                    isCompleted ? "text-zinc-300" : "text-[#9ee04a]"
                  }`}
                >
                  {chip.day}
                </span>
                <span className="text-[11px] font-bold tracking-wider">{chip.month}</span>
              </div>
            )}
          </div>

          {/* Body */}
          <div className="slotty-grain pointer-events-none relative z-[1] space-y-4 border-t border-dashed border-black/50 p-5">
            <h3
              className={`${mono.className} line-clamp-1 text-base font-extrabold uppercase tracking-tight sm:text-[17px]`}
            >
              {event.title}
            </h3>

            <div className="space-y-1.5 text-[13px] font-medium">
              <div className="flex items-center gap-2">
                <Calendar className="h-3.5 w-3.5 flex-shrink-0" />
                <span>
                  {formatEventDateAndTime(event)}
                  {isLive && endLabel ? ` • Ends ${endLabel}` : ""}
                  {isCompleted && endLabel ? ` • Ended ${endLabel}` : ""}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <MapPin className="h-3.5 w-3.5 flex-shrink-0" />
                <span className="line-clamp-1">
                  {venueLabel}, {cityLabel}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className={`${mono.className} flex items-center justify-between text-[10px] font-bold uppercase`}>
                <span className="text-black/60">Venue capacity</span>
                <span>
                  {isCompleted
                    ? completedBadge
                    : soldOut
                    ? "Sold out"
                    : totalCap > 0
                    ? `${capacityPercent}% claimed`
                    : "Tickets on sale"}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden bg-black/20">
                <div
                  className={`h-full transition-all duration-300 ${
                    isCompleted ? "bg-black/45" : "bg-black"
                  }`}
                  style={{ width: `${totalCap > 0 ? capacityPercent : isCompleted ? 0 : 100}%` }}
                />
              </div>
            </div>

            <span
              className={`${mono.className} flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[4px] border border-black py-2.5 text-xs font-bold uppercase tracking-wider transition-colors ${
                isCompleted
                  ? "bg-black/15 text-black group-hover:bg-black/25"
                  : "bg-[#9ee04a] group-hover:bg-[#b2ee62]"
              }`}
            >
              {isCompleted
                ? "View past event"
                : soldOut
                ? "View event"
                : isLive
                ? "Live • Get ticket"
                : "Get ticket"}
              <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </div>
        </div>
      </li>
    );
  };

  const fieldLabel = `${mono.className} mb-1.5 block text-[11px] uppercase tracking-wider text-black/60`;
  // 16px text on phones stops iOS from zooming into inputs
  const fieldBase = `${mono.className} min-h-[48px] w-full rounded-[4px] border border-black/70 bg-black/5 px-4 py-3 text-base text-black placeholder-black/50 focus:outline-none focus:ring-2 focus:ring-black/60 sm:text-sm`;

  return (
    <div className="min-h-screen bg-[#070707] text-white selection:bg-[#9ee04a] selection:text-black">
      <HomeBanners />
      <style dangerouslySetInnerHTML={{ __html: css }} />

      {/* Hero */}
      <section className="relative isolate overflow-hidden">
        <div className="slotty-photo absolute inset-0 -z-20" aria-hidden="true" />
        <div
          className="absolute inset-0 -z-10 bg-gradient-to-b from-black/50 via-black/30 to-[#070707]"
          aria-hidden="true"
        />

        <div className="mx-auto max-w-6xl px-4 pb-10 pt-8 sm:px-6 sm:pb-14 sm:pt-12">
          <div className="max-w-3xl space-y-4">
            <span
              className={`${mono.className} inline-flex items-center gap-2 border border-white/20 bg-black/60 px-3 py-1.5 text-[10px] uppercase tracking-widest text-white sm:text-[11px]`}
            >
              <Sparkles className="h-3.5 w-3.5 text-[#9ee04a]" />
              Self-service event discovery &amp; verified ticketing
            </span>
            <h1
              className={`${mono.className} text-[2rem] font-extrabold uppercase leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl`}
            >
              Discover unforgettable experiences across <span className="text-[#9ee04a]">Nigeria.</span>
            </h1>
            <p className="max-w-xl text-sm leading-relaxed text-white/70 sm:text-base">
              Lock in real-time tickets with instant QR delivery, hard capacity limit guarantees, and zero hidden
              checkout fees.
            </p>
          </div>

          {/* Search ticket */}
          <div className="slotty-ticket mt-8 grid sm:mt-10 md:grid-cols-[140px_1fr]">
            <div className="slotty-grain flex h-[56px] items-center justify-center gap-3 bg-[#9ee04a] px-4 text-[#0b0b0b] md:h-auto md:flex-col md:py-8">
              <Search className="h-6 w-6 md:h-12 md:w-12" strokeWidth={1.75} aria-hidden="true" />
              <p className={`${mono.className} text-lg font-extrabold uppercase tracking-[0.12em] md:text-xl`}>Find</p>
            </div>

            <div className="slotty-grain border-t border-dashed border-black/50 bg-[#cbc6c5] p-5 text-[#0b0b0b] sm:p-6 md:border-l md:border-t-0">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                <div className="sm:col-span-6">
                  <label htmlFor="event-search" className={fieldLabel}>
                    Search
                  </label>
                  <input
                    id="event-search"
                    type="search"
                    placeholder="Events, hosts, artists or venues..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className={fieldBase}
                  />
                </div>

                <div className="sm:col-span-4">
                  <label htmlFor="event-city" className={fieldLabel}>
                    City
                  </label>
                  <select
                    id="event-city"
                    value={selectedCity}
                    onChange={(e) => setSelectedCity(e.target.value)}
                    className={`${fieldBase} appearance-none`}
                  >
                    <option value="ALL">All Locations (Nigeria)</option>
                    {cities.map((city) => (
                      <option key={city} value={city}>
                        {city}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-end sm:col-span-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setSelectedCategory("ALL");
                      setSelectedCity("ALL");
                      setPhaseFilter("ALL");
                    }}
                    className={`${mono.className} flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[4px] border border-black bg-transparent px-4 py-3 text-xs font-bold uppercase tracking-wider transition-colors hover:bg-black hover:text-[#9ee04a]`}
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    <span>Reset</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Host fast-track */}
          {!authLoading && !user?.hostProfile && !user?.roles?.includes("HOST") && (
          <div className="mt-6 flex flex-col gap-4 border border-dashed border-[#9ee04a]/60 bg-black/60 p-5 backdrop-blur-sm sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1.5">
              <div className={`${mono.className} flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#9ee04a]`}>
                <Zap className="h-4 w-4" />
                <span>Hosting an event?</span>
              </div>
              <p className="max-w-xl text-xs leading-relaxed text-white/70 sm:text-sm">
                Pass our 1-minute <strong className="text-white">Vibe Check</strong> verification to unlock live
                ticketing, payout settlements, and gate scanners.
              </p>
            </div>
            <Link
              href="/host"
              className={`${mono.className} inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[4px] border border-black bg-[#9ee04a] px-5 py-3 text-xs font-bold uppercase tracking-wider text-black transition-colors hover:bg-[#b2ee62] sm:w-auto sm:flex-shrink-0`}
            >
              <span>Get host verification</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          )}
        </div>
      </section>

      {/* Category tabs */}
      <section className="mx-auto max-w-6xl px-4 pb-6 pt-2 sm:px-6">
        <div
          className="no-scrollbar -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0"
          role="tablist"
          aria-label="Event categories"
        >
          <div className="flex w-max border border-white/10 bg-black/60">
            {DEFAULT_CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const isSelected = selectedCategory === cat.id;

              return (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`${mono.className} flex min-h-[48px] items-center gap-2 px-4 py-3 text-[11px] font-bold uppercase tracking-wider transition-colors ${
                    isSelected
                      ? "bg-[#9ee04a] text-black"
                      : "bg-black text-white hover:bg-white/10"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="whitespace-nowrap">{cat.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Events */}
      <section className="mx-auto max-w-6xl space-y-8 px-4 pb-16 sm:px-6 sm:pb-20">
        <div className="flex flex-col gap-4 border-b border-dashed border-white/20 pb-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className={`${mono.className} text-xl font-extrabold uppercase tracking-tight sm:text-2xl`}>
              Discover events
            </h2>
            <p className={`${mono.className} mt-1 text-[11px] text-white/60`}>
              {loading
                ? "Fetching verified events..."
                : `Showing ${visibleCount} verified event${visibleCount === 1 ? "" : "s"}`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: "ALL", label: `All (${filteredEvents.length})` },
                {
                  id: "ACTIVE",
                  label: `Live & Upcoming (${liveEvents.length + upcomingEvents.length})`,
                },
                { id: "COMPLETED", label: `Past (${completedEvents.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPhaseFilter(tab.id)}
                className={`${mono.className} rounded-[4px] border px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider transition-colors ${
                  phaseFilter === tab.id
                    ? "border-[#9ee04a] bg-[#9ee04a] text-black"
                    : "border-white/20 bg-white/5 text-white/75 hover:border-[#9ee04a]/60"
                }`}
              >
                {tab.label}
              </button>
            ))}
            <span
              className={`${mono.className} hidden sm:inline-flex items-center gap-2 border border-[#9ee04a]/50 bg-[#9ee04a]/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#9ee04a]`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Hard capacity protection active
            </span>
          </div>
        </div>

        {loading ? (
          <div className="slotty-ticket">
            <div className="slotty-grain flex flex-col items-center justify-center gap-3 bg-[#cbc6c5] px-6 py-14 text-center text-[#0b0b0b]">
              <Loader2 className="h-8 w-8 animate-spin" />
              <p className={`${mono.className} text-xs font-bold uppercase tracking-wider`}>
                Loading events from Slotty...
              </p>
            </div>
          </div>
        ) : visibleCount === 0 ? (
          <div className="slotty-ticket">
            <div className="slotty-grain space-y-3 bg-[#cbc6c5] px-6 py-14 text-center text-[#0b0b0b]">
              <Ticket className="mx-auto h-10 w-10" strokeWidth={1.5} />
              <h3 className={`${mono.className} text-base font-extrabold uppercase`}>
                {phaseFilter === "COMPLETED"
                  ? "No past events available yet"
                  : "No events match your search"}
              </h3>
              <p className="text-xs text-black/70">
                {phaseFilter === "COMPLETED"
                  ? "No completed events are currently returned by the live catalog."
                  : "Try a different category, city, host name, or keyword."}
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-12">
            {showLive && (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                  <h3
                    className={`${mono.className} flex items-center gap-2 text-base font-extrabold uppercase tracking-tight text-[#9ee04a]`}
                  >
                    <span className="h-2 w-2 rounded-full bg-[#9ee04a] animate-pulse" />
                    Live Now
                  </h3>
                  <span className={`${mono.className} text-[11px] text-[#9ee04a]`}>
                    {liveEvents.length} ongoing
                  </span>
                </div>
                <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {liveEvents.map((ev) => renderEventCard(ev, "LIVE"))}
                </ul>
              </div>
            )}

            {showUpcoming && (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                  <h3 className={`${mono.className} text-base font-extrabold uppercase tracking-tight`}>
                    Upcoming Events
                  </h3>
                  <span className={`${mono.className} text-[11px] text-white/60`}>
                    {upcomingEvents.length} upcoming
                  </span>
                </div>
                <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {upcomingEvents.map((ev) => renderEventCard(ev, "UPCOMING"))}
                </ul>
              </div>
            )}

            {showCompleted && (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                  <h3
                    className={`${mono.className} text-base font-extrabold uppercase tracking-tight text-zinc-300`}
                  >
                    Completed Events
                  </h3>
                  <span className={`${mono.className} text-[11px] text-zinc-400`}>
                    {completedEvents.length} past
                  </span>
                </div>
                <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {completedEvents.map((ev) => renderEventCard(ev, "COMPLETED"))}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Trust & legal */}
      <section className="border-t border-dashed border-white/20 px-4 py-12 sm:px-6">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-4 md:grid-cols-3">
          {[
            {
              icon: ShieldCheck,
              title: "NDPA 2023 Compliant",
              text: "Unique sequential user tracking for logged-in accounts and privacy-safe cookie consent metrics.",
            },
            {
              icon: Ticket,
              title: "Hard Capacity Enforcement",
              text: "Venue capacity limits are strict. Capacity expansion requests require explicit Super-Admin authorization.",
            },
            {
              icon: CheckCircle2,
              title: "Transparent Slotty Fees",
              text: "Free tickets incur ₦0 fees. Paid tickets carry a 5% host commission upon settlement (buyers pay the payment processing fee at checkout).",
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="flex items-start gap-3 border border-dashed border-white/25 bg-black/50 p-4 sm:p-5"
              >
                <Icon className="mt-0.5 h-5 w-5 flex-shrink-0 text-[#9ee04a]" />
                <div className="space-y-1.5">
                  <strong className={`${mono.className} block text-[13px] font-bold uppercase tracking-wide`}>
                    {item.title}
                  </strong>
                  <p className="text-xs leading-relaxed text-white/65">{item.text}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}