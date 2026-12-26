export interface HostSocials {
  instagram: string | null;
  twitter: string | null;
  tiktok: string | null;
  website: string | null;
}

export type SocialPlatform = "instagram" | "twitter" | "tiktok";

function trimSocial(value: string | null | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

function safeHttpUrl(raw: string): string | null {
  const value = trimSocial(raw);
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export function normalizeSocialUrl(
  platform: SocialPlatform,
  value: string | null | undefined
): string | null {
  const trimmed = trimSocial(value);
  if (!trimmed) return null;

  if (/^https?:\/\//i.test(trimmed)) {
    return safeHttpUrl(trimmed);
  }

  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return null;

  const handle = trimmed.replace(/^@/, "").replace(/^\/+|\/+$/g, "");
  if (!handle) return null;

  if (platform === "instagram") return `https://instagram.com/${encodeURIComponent(handle)}`;
  if (platform === "twitter") return `https://x.com/${encodeURIComponent(handle)}`;
  return `https://tiktok.com/@${encodeURIComponent(handle)}`;
}

export function normalizeWebsiteUrl(value: string | null | undefined): string | null {
  const trimmed = trimSocial(value);
  if (!trimmed) return null;

  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
    return null;
  }

  return safeHttpUrl(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
}

export function normalizeSocialPayload(socials: {
  instagram?: string | null;
  twitter?: string | null;
  tiktok?: string | null;
  website?: string | null;
}): HostSocials {
  return {
    instagram: normalizePayloadSocial("instagram", socials.instagram),
    twitter: normalizePayloadSocial("twitter", socials.twitter),
    tiktok: normalizePayloadSocial("tiktok", socials.tiktok),
    website: normalizeWebsiteUrl(socials.website),
  };
}

function normalizePayloadSocial(
  platform: SocialPlatform,
  value: string | null | undefined
): string | null {
  const trimmed = trimSocial(value);
  if (!trimmed) return null;

  if (/^https?:\/\//i.test(trimmed)) {
    return safeHttpUrl(trimmed);
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return null;

  const normalized = normalizeSocialUrl(platform, trimmed);
  return normalized ? trimmed : null;
}
