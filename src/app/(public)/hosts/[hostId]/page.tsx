"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Loader2, Calendar } from "lucide-react";
import { apiRequest } from "@/lib/api-client";
import { HostTrustCard, HostSocials } from "@/components/host/HostTrustCard";

interface PublicHostProfile {
  id?: string;
  displayName?: string;
  organisationName?: string;
  bio?: string;
  verificationStatus?: string;
  isVerified?: boolean;
  socials?: HostSocials | null;
  events?: {
    id?: string;
    slug: string;
    title: string;
    city?: string;
    startsAt?: string;
  }[];
}

export default function PublicHostProfilePage() {
  const params = useParams<{ hostId: string }>();
  const hostId = params?.hostId || "";
  const [profile, setProfile] = useState<PublicHostProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!hostId) return;
    let active = true;

    apiRequest<PublicHostProfile>(`/api/v1/hosts/${encodeURIComponent(hostId)}/profile`, {
      skipAuth: true,
    })
      .then((res) => {
        if (active) setProfile(res);
      })
      .catch(() => {
        if (active) setProfile(null);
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
      <div className="min-h-[75vh] bg-[#070707] text-white flex items-center justify-center gap-2">
        <Loader2 className="h-5 w-5 animate-spin text-[#9ee04a]" />
        <span className="text-xs font-mono text-white/60">Loading host verification profile...</span>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-[75vh] bg-[#070707] text-white flex flex-col items-center justify-center gap-4 px-4">
        <p className="text-sm font-mono text-white/70">Host profile not found.</p>
        <Link
          href="/events"
          className="rounded-xl bg-[#9ee04a] px-5 py-2.5 text-xs font-mono font-extrabold uppercase text-black"
        >
          Back to Events
        </Link>
      </div>
    );
  }

  const verified =
    Boolean(profile.isVerified) ||
    (profile.verificationStatus || "").toUpperCase() === "VERIFIED";

  return (
    <div className="min-h-screen bg-[#070707] text-white py-10 px-4">
      <div className="max-w-4xl mx-auto space-y-8">
        <Link
          href="/events"
          className="inline-flex items-center gap-1.5 text-xs font-mono text-white/60 hover:text-[#9ee04a]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Explore Events</span>
        </Link>

        <HostTrustCard
          displayName={profile.displayName || "Slotty Organizer"}
          organisationName={profile.organisationName}
          bio={profile.bio}
          isVerified={verified}
          socials={profile.socials}
        />

        <div className="space-y-4">
          <h2 className="text-lg font-extrabold tracking-tight">Events by this Organizer</h2>
          {!profile.events || profile.events.length === 0 ? (
            <p className="text-xs font-mono text-white/50">No public events listed yet.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {profile.events.map((ev) => (
                <Link
                  key={ev.slug}
                  href={`/events/${ev.slug}`}
                  className="rounded-2xl border border-white/15 bg-[#0f0f0f] hover:border-[#9ee04a] p-5 space-y-2 transition-colors"
                >
                  <p className="text-sm font-extrabold text-white">{ev.title}</p>
                  <p className="inline-flex items-center gap-1.5 text-xs font-mono text-[#9ee04a]">
                    <Calendar className="h-3.5 w-3.5" />
                    <span>
                      {ev.city || "Nigeria"}
                      {ev.startsAt
                        ? ` • ${new Date(ev.startsAt).toLocaleDateString("en-NG")}`
                        : ""}
                    </span>
                  </p>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}