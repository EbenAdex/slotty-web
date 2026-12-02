"use client";

import Link from "next/link";
import { BadgeCheck, ExternalLink, Globe } from "lucide-react";

export interface HostSocials {
  instagram?: string | null;
  twitter?: string | null;
  tiktok?: string | null;
  website?: string | null;
}

interface HostTrustCardProps {
  hostId?: string;
  displayName: string;
  organisationName?: string;
  bio?: string;
  isVerified?: boolean;
  socials?: HostSocials | null;
}

function formatSocialUrl(platform: "instagram" | "twitter" | "tiktok", handle: string): string {
  const clean = handle.trim().replace(/^@/, "");
  if (clean.startsWith("http://") || clean.startsWith("https://")) return clean;
  if (platform === "instagram") return `https://instagram.com/${clean}`;
  if (platform === "twitter") return `https://x.com/${clean}`;
  return `https://tiktok.com/@${clean}`;
}

export function HostTrustCard({
  hostId,
  displayName,
  organisationName,
  bio,
  isVerified = false,
  socials,
}: HostTrustCardProps) {
  const hasSocials = Boolean(
    socials?.instagram || socials?.twitter || socials?.tiktok || socials?.website
  );

  return (
    <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 text-white space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-wider text-white/50">
            Organized By
          </p>
          <div className="flex items-center gap-2 mt-0.5">
            <h3 className="text-base font-extrabold">{displayName}</h3>
            {isVerified && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#9ee04a]/40 bg-[#9ee04a]/15 px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase text-[#9ee04a]">
                <BadgeCheck className="h-3.5 w-3.5" />
                <span>Verified Host</span>
              </span>
            )}
          </div>
          {organisationName && (
            <p className="text-xs font-mono text-white/60 mt-0.5">{organisationName}</p>
          )}
        </div>

        {hostId && (
          <Link
            href={`/hosts/${encodeURIComponent(hostId)}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 hover:border-[#9ee04a] px-3 py-1.5 text-[11px] font-mono font-bold uppercase text-white hover:text-[#9ee04a] transition-colors"
          >
            <span>Host Profile</span>
            <ExternalLink className="h-3 w-3" />
          </Link>
        )}
      </div>

      {bio && <p className="text-xs text-white/70 leading-relaxed">{bio}</p>}

      {hasSocials ? (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {socials?.instagram && (
            <a
              href={formatSocialUrl("instagram", socials.instagram)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#161616] hover:border-[#9ee04a] px-3 py-1.5 text-xs font-mono text-white/85 hover:text-[#9ee04a] transition-colors"
            >
              <span>Instagram</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
          {socials?.twitter && (
            <a
              href={formatSocialUrl("twitter", socials.twitter)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#161616] hover:border-[#9ee04a] px-3 py-1.5 text-xs font-mono text-white/85 hover:text-[#9ee04a] transition-colors"
            >
              <span>X (Twitter)</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
          {socials?.tiktok && (
            <a
              href={formatSocialUrl("tiktok", socials.tiktok)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#161616] hover:border-[#9ee04a] px-3 py-1.5 text-xs font-mono text-white/85 hover:text-[#9ee04a] transition-colors"
            >
              <span>TikTok</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
          {socials?.website && (
            <a
              href={
                socials.website.startsWith("http")
                  ? socials.website
                  : `https://${socials.website}`
              }
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#161616] hover:border-[#9ee04a] px-3 py-1.5 text-xs font-mono text-white/85 hover:text-[#9ee04a] transition-colors"
            >
              <Globe className="h-3 w-3" />
              <span>Website</span>
            </a>
          )}
        </div>
      ) : (
        <p className="text-[11px] font-mono text-white/40">
          No public social handles linked yet.
        </p>
      )}
    </div>
  );
}