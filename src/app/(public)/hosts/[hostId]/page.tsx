"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  BadgeCheck,
  Calendar,
  MapPin,
  Loader2,
  AlertCircle,
  ArrowUpRight,
} from "lucide-react";
import { getPublicHostProfile, PublicHostProfileDto } from "@/lib/slotty-discovery";
import { formatNairaFromMinor } from "@/types/api";

export default function PublicHostProfilePage() {
  const params = useParams<{ hostId: string }>();
  const hostId = params?.hostId || "";

  const [profile, setProfile] = useState<PublicHostProfileDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!hostId) return;
    let active = true;
    setLoading(true);
    getPublicHostProfile(hostId)
      .then((res) => {
        if (active) setProfile(res);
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

  const hostName = profile.organizationName || profile.displayName || "Slotty Host";
  const verified =
    Boolean(profile.isVerified) ||
    (profile.verificationStatus || "").toUpperCase() === "VERIFIED";

  return (
    <div className="min-h-screen bg-[#070707] text-white py-10 px-4">
      <div className="max-w-5xl mx-auto space-y-8">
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
            {profile.bio && (
              <p className="text-sm text-white/70 max-w-2xl">{profile.bio}</p>
            )}
            {typeof profile.eventsHostedCount === "number" && (
              <p className="text-xs font-mono text-white/50">
                {profile.eventsHostedCount} events hosted on Slotty
              </p>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <h2 className="text-base font-extrabold">
            Upcoming Events ({profile.upcomingEvents?.length || 0})
          </h2>

          {!profile.upcomingEvents || profile.upcomingEvents.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-8 text-center text-xs font-mono text-white/55">
              No upcoming events listed by this organizer right now.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {profile.upcomingEvents.map((ev) => (
                <Link
                  key={ev.id}
                  href={`/events/${encodeURIComponent(ev.slug || ev.id)}`}
                  className="group rounded-2xl border border-white/15 bg-[#0f0f0f] hover:border-[#9ee04a] p-5 flex flex-col justify-between gap-3 transition"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-base font-extrabold group-hover:text-[#9ee04a] transition">
                        {ev.title}
                      </h3>
                      <ArrowUpRight className="h-4 w-4 text-white/40 group-hover:text-[#9ee04a] shrink-0" />
                    </div>
                    {ev.startsAt && (
                      <p className="text-xs font-mono text-white/60 flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-[#9ee04a]" />
                        <span>{new Date(ev.startsAt).toLocaleString()}</span>
                      </p>
                    )}
                    {(ev.venueName || ev.city) && (
                      <p className="text-xs text-white/60 flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-[#9ee04a]" />
                        <span>{[ev.venueName, ev.city].filter(Boolean).join(", ")}</span>
                      </p>
                    )}
                  </div>

                  {typeof ev.minPriceMinor === "number" && (
                    <div className="border-t border-white/10 pt-2.5 flex justify-between items-center text-xs font-mono">
                      <span className="text-white/50">FROM</span>
                      <span className="font-extrabold text-[#9ee04a]">
                        {ev.minPriceMinor === 0
                          ? "FREE"
                          : formatNairaFromMinor(ev.minPriceMinor)}
                      </span>
                    </div>
                  )}
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}