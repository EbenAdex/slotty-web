import { apiRequest } from "@/lib/api-client";

export type ContactKind = "EMAIL" | "PHONE";

export interface UserProfile {
  id: string;
  fullName?: string;
  email: string | null;
  phone: string | null;
  emailVerified: boolean;
  phoneVerified: boolean;
  hasPassword: boolean;
  roles: Array<"ATTENDEE" | "HOST" | "GATE_STAFF" | "ADMIN">;
  status: "ACTIVE" | "SUSPENDED" | "DELETED";
  socials: {
    instagram?: string | null;
    twitter?: string | null;
    tiktok?: string | null;
    website?: string | null;
  };
  createdAt: string;
}

export function normalizeNgPhone(raw: string): string {
  const cleaned = raw.replace(/[\s\-()]/g, "");
  if (/^\+2340[789]\d{9}$/.test(cleaned)) {
    return `+234${cleaned.slice(5)}`;
  }
  if (/^0[789]\d{9}$/.test(cleaned)) {
    return `+234${cleaned.slice(1)}`;
  }
  if (/^234[789]\d{9}$/.test(cleaned)) {
    return `+${cleaned}`;
  }
  if (/^[789]\d{9}$/.test(cleaned)) {
    return `+234${cleaned}`;
  }
  return cleaned;
}

export function formatContactValue(kind: ContactKind, raw: string): string {
  return kind === "PHONE" ? normalizeNgPhone(raw) : raw.trim().toLowerCase();
}

async function postAuth<T>(
  path: string,
  body: Record<string, unknown>
): Promise<T> {
  return apiRequest<T>(path, {
    method: "POST",
    body,
  });
}

export function requestContactVerification(
  _accessToken: string,
  kind: ContactKind,
  rawValue: string
) {
  return postAuth<null>("/api/v1/auth/contact/request", {
    kind,
    value: formatContactValue(kind, rawValue),
  });
}

export function confirmContactVerification(
  _accessToken: string,
  kind: ContactKind,
  rawValue: string,
  code: string
) {
  return postAuth<UserProfile>("/api/v1/auth/contact/confirm", {
    kind,
    value: formatContactValue(kind, rawValue),
    code: code.trim(),
  });
}