"use client";

import { useEffect, useState, useMemo } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  BadgeCheck,
  Calendar,
  MapPin,
  Loader2,
  AlertCircle,
  ArrowUpRight,
  ArrowLeft,
  Globe,
  ExternalLink,
} from "lucide-react";
import { apiRequest } from "@/lib/api-client";
import {
  getPublicHostProfile,
  PublicHostEventSummaryDto,
  PublicHostProfileDto,
} from "@/lib/slotty-discovery";
import { formatNairaFromMinor } from "@/types/api";
import {
  getEffectiveEventStatus,
  getEventLifecyclePhase,
  resolveEndAt,
  resolveStartAt,
  type EventLifecyclePhase,
} from "@/lib/event-expiry";

function formatSocialUrl(
  platform: "instagram" | "twitter" | "tiktok",
  handle: string
): string | null {
  const clean = handle.trim().replace(/^@/, "");
  if (!clean) return null;
  if (clean.startsWith("http://") || clean.startsWith("https://")) return clean;
  if (platform === "instagram") return `https://instagram.com/${clean}`;
  if (platform === "twitter") return `https://x.com/${clean}`;
  return `https://tiktok.com/@${clean}`;
}

function formatWebsiteUrl(url: string): string | null {
  const clean = url.trim();
  if (!clean) return null;
  if (clean.startsWith("http://") || clean.startsWith("https://")) return clean;
  if (/^[a-z]+:/i.test(clean)) return null;
  return `https://${clean}`;
}

function toMs(iso?: string | null, fallback = Number.POSITIVE_INFINITY): number {
  if (!iso) return fallback;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : fallback;
}

export default function PublicHostProfilePage() {
  const params = useParams<{ hostId: string }>();
  const hostId = params?.hostId || "";

  const [profile, setProfile] = useState<PublicHostProfileDto | null>(null);
  const [catalogEvents, setCatalogEvents] = useState<PublicHostEventSummaryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [activeTab, setActiveTab] = useState<"ALL" | "ACTIVE" | "PAST">("ALL");

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!hostId) return;
    let active = true;
    setLoading(true);
    setError(null);

    Promise.all([
      getPublicHostProfile(hostId),
      apiRequest<PublicHostEventSummaryDto[] | { items?: PublicHostEventSummaryDto[] }>(
        `/api/v1/events?hostId=${encodeURIComponent(hostId)}&includePast=true`,
        { skipAuth: true }
      ).catch(() => []),
    ])
      .then(([profileRes, eventsRes]) => {
        if (!active) return;
        setProfile(profileRes);
        const list = Array.isArray(eventsRes) ? eventsRes : eventsRes?.items || [];
        setCatalogEvents(list);
        setNowMs(Date.now());
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Could not load host profile.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [hostId]);

  const { liveEvents, upcomingEvents, pastEvents, totalMergedCount } = useMemo(() => {
    const merged = new Map<string, PublicHostEventSummaryDto>();
    const sources: PublicHostEventSummaryDto[] = [
      ...(profile?.upcomingEvents || []),
      ...(profile?.pastEvents || []),
      ...catalogEvents,
    ];

    for (const ev of sources) {
      const key = ev.id || ev.slug;
      if (!key) continue;
      const existing = merged.get(key);
      merged.set(key, existing ? { ...existing, ...ev } : ev);
    }

    const live: PublicHostEventSummaryDto[] = [];
    const upcoming: PublicHostEventSummaryDto[] = [];
    const past: PublicHostEventSummaryDto[] = [];

    for (const ev of merged.values()) {
      const phase = getEventLifecyclePhase(ev, nowMs);
      if (phase === "LIVE") live.push(ev);
      else if (phase === "COMPLETED") past.push(ev);
      else upcoming.push(ev);
    }

    live.sort((a, b) => toMs(resolveEndAt(a)) - toMs(resolveEndAt(b)));
    upcoming.sort((a, b) => toMs(resolveStartAt(a)) - toMs(resolveStartAt(b)));
    past.sort(
      (a, b) =>
        toMs(resolveEndAt(b) || resolveStartAt(b), Number.NEGATIVE_INFINITY) -
        toMs(resolveEndAt(a) || resolveStartAt(a), Number.NEGATIVE_INFINITY)
    );

    return {
      liveEvents: live,
      upcomingEvents: upcoming,
      pastEvents: past,
      totalMergedCount: merged.size,
    };
  }, [profile, catalogEvents, nowMs]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#070707] text-white flex items-center justify-center gap-2 text-xs font-mono text-white/60">
        <Loader2 className="h-5 w-5 animate-spin text-[#9ee04a]" />
        <span>Loading organizer profile...</span>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="min-h-screen bg-[#070707] text-white flex flex-col items-center justify-center gap-3 px-4">
        <AlertCircle className="h-8 w-8 text-rose-400" />
        <p className="text-sm font-mono text-rose-300">{error || "Host not found."}</p>
        <Link
          href="/events"
          className="rounded-xl bg-[#9ee04a] px-4 py-2 text-xs font-mono font-extrabold uppercase text-black"
        >
          Browse Events
        </Link>
      </div>
    );
  }

  const orgName = profile.organisationName || profile.organizationName || "";
  const hostName = profile.displayName || orgName || "Slotty Host";
  const showOrgSubtitle = Boolean(orgName && orgName.toLowerCase() !== hostName.toLowerCase());
  const verified =
    Boolean(profile.isVerified) ||
    (profile.verificationStatus || "").toUpperCase() === "VERIFIED";
  const memberSinceMs = profile.memberSince ? Date.parse(profile.memberSince) : NaN;
  const displayedEventsCount =
    typeof profile.eventsHostedCount === "number"
      ? profile.eventsHostedCount
      : totalMergedCount;

  const igUrl = profile.socials?.instagram
    ? formatSocialUrl("instagram", profile.socials.instagram)
    : null;
  const xUrl = profile.socials?.twitter
    ? formatSocialUrl("twitter", profile.socials.twitter)
    : null;
  const tiktokUrl = profile.socials?.tiktok
    ? formatSocialUrl("tiktok", profile.socials.tiktok)
    : null;
  const webUrl = profile.socials?.website ? formatWebsiteUrl(profile.socials.website) : null;
  const hasSocials = Boolean(igUrl || xUrl || tiktokUrl || webUrl);

  const renderHostEventCard = (
    ev: PublicHostEventSummaryDto,
    phase: EventLifecyclePhase
  ) => {
    const startIso = resolveStartAt(ev);
    const endIso = resolveEndAt(ev);
    const effectiveStatus = getEffectiveEventStatus(ev, nowMs);
    const isLive = phase === "LIVE";
    const isPast = phase === "COMPLETED";
    const cover = ev.bannerUrl || ev.coverImageUrl;
    const venueLabel = ev.venue?.name || ev.venueName;
    const cityLabel = ev.venue?.city || ev.city;
    const pastBadge =
      effectiveStatus === "CANCELLED" || effectiveStatus === "SUSPENDED"
        ? effectiveStatus
        : "COMPLETED";

    return (
      <Link
        key={ev.id || ev.slug}
        href={`/events/${encodeURIComponent(ev.slug || ev.id)}`}
        className={`group rounded-2xl border overflow-hidden flex flex-col justify-between transition ${
          isPast
            ? "border-white/10 bg-[#0c0c0c] hover:border-zinc-500/60"
            : isLive
            ? "border-[#9ee04a]/40 bg-[#0f0f0f] hover:border-[#9ee04a]"
            : "border-white/15 bg-[#0f0f0f] hover:border-[#9ee04a]"
        }`}
      >
        <div>
          {cover && (
            <div className="aspect-[16/9] w-full overflow-hidden bg-[#161616]">
              <img
                src={cover}
                alt={ev.title}
                className={`h-full w-full object-cover transition duration-300 ${
                  isPast
                    ? "grayscale opacity-65 group-hover:opacity-85"
                    : "group-hover:scale-105"
                }`}
              />
            </div>
          )}

          <div className="p-5 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1.5">
                {isLive && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#9ee04a] px-2.5 py-0.5 text-[10px] font-mono font-extrabold uppercase text-black">
                    <span className="h-1.5 w-1.5 rounded-full bg-black animate-pulse" />
                    Live Now
                  </span>
                )}
                {isPast && (
                  <span
                    className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase ${
                      pastBadge === "CANCELLED" || pastBadge === "SUSPENDED"
                        ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
                        : "border-zinc-500/40 bg-zinc-500/15 text-zinc-300"
                    }`}
                  >
                    {pastBadge}
                  </span>
                )}
                <h3
                  className={`text-base font-extrabold transition ${
                    isPast
                      ? "text-white/85 group-hover:text-white"
                      : "text-white group-hover:text-[#9ee04a]"
                  }`}
                >
                  {ev.title}
                </h3>
              </div>
              <ArrowUpRight className="h-4 w-4 text-white/40 group-hover:text-[#9ee04a] shrink-0" />
            </div>

            {startIso && (
              <p
                className={`text-xs font-mono flex items-center gap-1.5 ${
                  isPast ? "text-zinc-400" : "text-white/60"
                }`}
              >
                <Calendar
                  className={`h-3.5 w-3.5 shrink-0 ${
                    isPast ? "text-zinc-500" : "text-[#9ee04a]"
                  }`}
                />
                <span>
                  {new Date(startIso).toLocaleString("en-NG", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                  {isLive && endIso
                    ? ` • Ends ${new Date(endIso).toLocaleString("en-NG", {
                        day: "numeric",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}`
                    : ""}
                  {isPast && endIso
                    ? ` • Ended ${new Date(endIso).toLocaleString("en-NG", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}`
                    : ""}
                </span>
              </p>
            )}

            {(venueLabel || cityLabel) && (
              <p className="text-xs text-white/60 flex items-center gap-1.5">
                <MapPin
                  className={`h-3.5 w-3.5 shrink-0 ${
                    isPast ? "text-zinc-500" : "text-[#9ee04a]"
                  }`}
                />
                <span>{[venueLabel, cityLabel].filter(Boolean).join(", ")}</span>
              </p>
            )}
          </div>
        </div>

        <div className="px-5 pb-4 pt-2.5 border-t border-white/10 flex justify-between items-center text-xs font-mono">
          {typeof ev.minPriceMinor === "number" ? (
            <>
              <span className="text-white/50">{isPast ? "TICKET PRICE" : "FROM"}</span>
              <span
                className={`font-extrabold ${
                  isPast ? "text-zinc-300" : "text-[#9ee04a]"
                }`}
              >
                {ev.minPriceMinor === 0 ? "FREE" : formatNairaFromMinor(ev.minPriceMinor)}
              </span>
            </>
          ) : (
            <span className="text-white/55">
              {isPast ? "View Past Event" : "View Event & Tickets"}
            </span>
          )}
        </div>
      </Link>
    );
  };

  const showActive = activeTab !== "PAST";
  const showPast = activeTab !== "ACTIVE";

  return (
    <div className="min-h-screen bg-[#070707] text-white py-10 px-4">
      <div className="max-w-5xl mx-auto space-y-8">
        <Link
          href="/events"
          className="inline-flex items-center gap-2 text-xs font-mono text-white/60 hover:text-[#9ee04a]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Explore Events</span>
        </Link>

        {/* Host Header */}
        <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center gap-5">
          {profile.avatarUrl ? (
            <img
              src={profile.avatarUrl}
              alt={hostName}
              className="h-20 w-20 rounded-2xl object-cover border border-white/15 shrink-0"
            />
          ) : (
            <div className="h-20 w-20 rounded-2xl bg-[#9ee04a]/15 border border-[#9ee04a]/40 flex items-center justify-center text-2xl font-black text-[#9ee04a] shrink-0">
              {hostName.slice(0, 2).toUpperCase()}
            </div>
          )}

          <div className="space-y-2 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight">{hostName}</h1>
              {verified && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#9ee04a]/40 bg-[#9ee04a]/15 px-2.5 py-0.5 text-[11px] font-mono font-bold uppercase text-[#9ee04a]">
                  <BadgeCheck className="h-3.5 w-3.5" />
                  <span>Verified Host</span>
                </span>
              )}
            </div>

            {showOrgSubtitle && (
              <p className="text-xs font-mono uppercase tracking-wider text-white/65">
                {orgName}
              </p>
            )}

            {profile.bio && (
              <p className="text-sm text-white/70 max-w-2xl">{profile.bio}</p>
            )}

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono text-white/50">
              <span>
                {displayedEventsCount} event{displayedEventsCount === 1 ? "" : "s"} listed on
                Slotty
              </span>
              {Number.isFinite(memberSinceMs) && (
                <span>
                  Member since{" "}
                  {new Date(memberSinceMs).toLocaleDateString("en-NG", {
                    month: "short",
                    year: "numeric",
                  })}
                </span>
              )}
            </div>

            {hasSocials && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {igUrl && (
                  <a
                    href={igUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#161616] hover:border-[#9ee04a] px-3 py-1.5 text-xs font-mono text-white/85 hover:text-[#9ee04a]"
                  >
                    <span>Instagram</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                {xUrl && (
                  <a
                    href={xUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#161616] hover:border-[#9ee04a] px-3 py-1.5 text-xs font-mono text-white/85 hover:text-[#9ee04a]"
                  >
                    <span>X</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                {tiktokUrl && (
                  <a
                    href={tiktokUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#161616] hover:border-[#9ee04a] px-3 py-1.5 text-xs font-mono text-white/85 hover:text-[#9ee04a]"
                  >
                    <span>TikTok</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                {webUrl && (
                  <a
                    href={webUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#161616] hover:border-[#9ee04a] px-3 py-1.5 text-xs font-mono text-white/85 hover:text-[#9ee04a]"
                  >
                    <Globe className="h-3 w-3" />
                    <span>Website</span>
                  </a>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Phase Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-white/10 pb-3">
          {(
            [
              { id: "ALL", label: `All (${totalMergedCount})` },
              {
                id: "ACTIVE",
                label: `Live & Upcoming (${liveEvents.length + upcomingEvents.length})`,
              },
              { id: "PAST", label: `Past Events (${pastEvents.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-lg border px-3.5 py-1.5 text-xs font-mono font-bold uppercase transition ${
                activeTab === tab.id
                  ? "border-[#9ee04a] bg-[#9ee04a] text-black"
                  : "border-white/15 bg-white/5 text-white/75 hover:border-[#9ee04a]/60"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Live & Upcoming */}
        {showActive && (
          <div className="space-y-6">
            {liveEvents.length > 0 && (
              <div className="space-y-4">
                <h2 className="text-base font-extrabold text-[#9ee04a] flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-[#9ee04a] animate-pulse" />
                  Live Now ({liveEvents.length})
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {liveEvents.map((ev) => renderHostEventCard(ev, "LIVE"))}
                </div>
              </div>
            )}

            <div className="space-y-4">
              <h2 className="text-base font-extrabold">
                Upcoming Events ({upcomingEvents.length})
              </h2>
              {upcomingEvents.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-8 text-center text-xs font-mono text-white/55">
                  No upcoming events scheduled by this organizer right now.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {upcomingEvents.map((ev) => renderHostEventCard(ev, "UPCOMING"))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Past Events */}
        {showPast && (
          <div className="space-y-4">
            <h2 className="text-base font-extrabold text-zinc-300">
              Past Events ({pastEvents.length})
            </h2>
            {pastEvents.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-8 text-center text-xs font-mono text-white/55">
                No completed events are currently returned by the public API for this host.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {pastEvents.map((ev) => renderHostEventCard(ev, "COMPLETED"))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}