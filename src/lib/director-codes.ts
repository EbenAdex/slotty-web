import { ApiError, apiRequest } from "@/lib/api-client";
import type {
  AdminNotificationRecord,
  CreateDirectorCodePayload,
  CreateDirectorPayload,
  DirectorAttributionEventType,
  DirectorAttributionRecord,
  DirectorCodeNotePayload,
  DirectorCodeRecord,
  DirectorCodeStatus,
  DirectorProfile,
  UpdateDirectorCodePayload,
  UpdateDirectorPayload,
  ValidateDirectorCodePayload,
  ValidateDirectorCodeResponse,
} from "@/types/director-codes";

export const STANDARD_FEE_BPS = 500; // 5%
export const DIRECTOR_FEE_BPS = 300; // 3%
export const MAX_ACTIVE_DIRECTORS = 5;

export interface DirectorOrderDiscount {
  code: string;
  originalFeeMinor: number;
  discountedFeeMinor: number;
  savingsMinor: number;
}

export function normalizeDirectorCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "-")
    .replace(/[^A-Z0-9_-]/g, "");
}

export function formatBpsPercent(bps: number): string {
  const pct = bps / 100;
  return Number.isInteger(pct)
    ? `${pct}%`
    : `${pct.toFixed(2).replace(/\.?0+$/, "")}%`;
}

export function formatMinorCurrency(minor: number, currency = "NGN"): string {
  const major = minor / 100;
  try {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency,
      minimumFractionDigits: major % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(major);
  } catch {
    return `${currency} ${major.toFixed(2)}`;
  }
}

export function resolveDirectorCodeStatus(
  record: Pick<
    DirectorCodeRecord,
    "status" | "isActive" | "startsAt" | "expiresAt" | "maxUses" | "usedCount"
  >,
  nowMs: number = Date.now()
): DirectorCodeStatus {
  if (record.status) return record.status;
  if (!record.isActive) return "PAUSED";
  if (record.startsAt) {
    const startMs = Date.parse(record.startsAt);
    if (!Number.isNaN(startMs) && nowMs < startMs) return "SCHEDULED";
  }
  if (record.expiresAt) {
    const endMs = Date.parse(record.expiresAt);
    if (!Number.isNaN(endMs) && nowMs > endMs) return "EXPIRED";
  }
  if (
    record.maxUses !== null &&
    record.maxUses !== undefined &&
    record.usedCount >= record.maxUses
  ) {
    return "EXHAUSTED";
  }
  return "LIVE";
}

export function generateDirectorCodeCandidate(directorName: string): string {
  const prefix =
    directorName
      .toUpperCase()
      .replace(/[^A-Z]/g, "")
      .slice(0, 4) || "DIR";
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    const bytes = new Uint8Array(4);
    crypto.getRandomValues(bytes);
    for (const b of bytes) suffix += alphabet[b % alphabet.length];
  } else {
    for (let i = 0; i < 4; i += 1) {
      suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
  }
  return `${prefix}-${suffix}`;
}

export function getDirectorCodeErrorMessage(
  err: unknown,
  fallback: string
): string {
  if (err instanceof ApiError) return err.message;
  if (
    typeof err === "object" &&
    err !== null &&
    "message" in err &&
    typeof err.message === "string"
  ) {
    return err.message;
  }
  return fallback;
}

export function isInvalidDirectorCodeError(err: unknown): boolean {
  if (err instanceof ApiError) {
    if (err.code === "DIRECTOR_CODE_INVALID") return true;
    const detailsCode =
      typeof err.details === "object" &&
      err.details !== null &&
      "code" in err.details &&
      typeof (err.details as { code?: unknown }).code === "string"
        ? (err.details as { code: string }).code
        : undefined;
    if (detailsCode === "DIRECTOR_CODE_INVALID") return true;
    if (err.status === 422 && /director\s*code/i.test(err.message)) return true;
    return false;
  }

  if (typeof err !== "object" || err === null) return false;
  const e = err as {
    status?: number;
    statusCode?: number;
    code?: string;
    message?: string;
    details?: { code?: string };
    data?: { code?: string; errorCode?: string };
    error?: { code?: string };
  };
  const status = e.status ?? e.statusCode;
  const code =
    e.code ??
    e.details?.code ??
    e.data?.code ??
    e.data?.errorCode ??
    e.error?.code;
  return (
    code === "DIRECTOR_CODE_INVALID" ||
    (status === 422 &&
      typeof e.message === "string" &&
      /director\s*code/i.test(e.message))
  );
}

function isDirectorOrderDiscount(value: unknown): value is DirectorOrderDiscount {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.code === "string" &&
    v.code.length > 0 &&
    typeof v.originalFeeMinor === "number" &&
    Number.isFinite(v.originalFeeMinor) &&
    typeof v.discountedFeeMinor === "number" &&
    Number.isFinite(v.discountedFeeMinor) &&
    typeof v.savingsMinor === "number" &&
    Number.isFinite(v.savingsMinor)
  );
}

export function extractOrderDirectorDiscount(
  source: unknown
): DirectorOrderDiscount | null {
  if (typeof source !== "object" || source === null) return null;
  const obj = source as Record<string, unknown>;
  if (isDirectorOrderDiscount(obj.directorDiscount)) {
    return obj.directorDiscount;
  }
  if (typeof obj.order === "object" && obj.order !== null) {
    const order = obj.order as Record<string, unknown>;
    if (isDirectorOrderDiscount(order.directorDiscount)) {
      return order.directorDiscount;
    }
  }
  if (typeof obj.data === "object" && obj.data !== null) {
    const data = obj.data as Record<string, unknown>;
    if (isDirectorOrderDiscount(data.directorDiscount)) {
      return data.directorDiscount;
    }
    if (typeof data.order === "object" && data.order !== null) {
      const nestedOrder = data.order as Record<string, unknown>;
      if (isDirectorOrderDiscount(nestedOrder.directorDiscount)) {
        return nestedOrder.directorDiscount;
      }
    }
  }
  return null;
}

const DISCOUNT_STORAGE_PREFIX = "slotty_director_discount_";

export function saveOrderDirectorDiscount(
  reference: string,
  discount: DirectorOrderDiscount | null
): void {
  if (typeof window === "undefined" || !reference || !discount) return;
  try {
    window.sessionStorage.setItem(
      `${DISCOUNT_STORAGE_PREFIX}${reference}`,
      JSON.stringify(discount)
    );
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function loadOrderDirectorDiscount(
  reference: string
): DirectorOrderDiscount | null {
  if (typeof window === "undefined" || !reference) return null;
  try {
    const raw = window.sessionStorage.getItem(
      `${DISCOUNT_STORAGE_PREFIX}${reference}`
    );
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isDirectorOrderDiscount(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function unwrapList<T>(res: unknown): T[] {
  if (Array.isArray(res)) return res as T[];
  if (typeof res === "object" && res !== null) {
    const obj = res as Record<string, unknown>;
    if (Array.isArray(obj.data)) return obj.data as T[];
    if (Array.isArray(obj.items)) return obj.items as T[];
  }
  return [];
}

/** Always returns HTTP 200: check result.valid */
export function validateDirectorCode(
  payload: ValidateDirectorCodePayload
): Promise<ValidateDirectorCodeResponse> {
  return apiRequest<ValidateDirectorCodeResponse>(
    "/api/v1/director-codes/validate",
    {
      method: "POST",
      body: {
        ...payload,
        code: normalizeDirectorCode(payload.code),
      },
    }
  );
}

// Directors (max 5 active)
export async function getAdminDirectors(): Promise<DirectorProfile[]> {
  const res = await apiRequest<unknown>("/api/v1/admin/directors");
  return unwrapList<DirectorProfile>(res);
}

export function createAdminDirector(
  payload: CreateDirectorPayload
): Promise<DirectorProfile> {
  return apiRequest<DirectorProfile>("/api/v1/admin/directors", {
    method: "POST",
    body: payload,
  });
}

export function updateAdminDirector(
  id: string,
  payload: UpdateDirectorPayload
): Promise<DirectorProfile> {
  return apiRequest<DirectorProfile>(
    `/api/v1/admin/directors/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      body: payload,
    }
  );
}

// Director Codes
export async function getAdminDirectorCodes(params?: {
  directorId?: string;
  isActive?: boolean;
}): Promise<DirectorCodeRecord[]> {
  const qs = new URLSearchParams();
  if (params?.directorId) qs.set("directorId", params.directorId);
  if (typeof params?.isActive === "boolean") {
    qs.set("isActive", String(params.isActive));
  }
  const query = qs.toString();
  const res = await apiRequest<unknown>(
    query ? `/api/v1/admin/director-codes?${query}` : "/api/v1/admin/director-codes"
  );
  return unwrapList<DirectorCodeRecord>(res);
}

export function createAdminDirectorCode(
  payload: CreateDirectorCodePayload
): Promise<DirectorCodeRecord> {
  return apiRequest<DirectorCodeRecord>("/api/v1/admin/director-codes", {
    method: "POST",
    body: {
      ...payload,
      code: normalizeDirectorCode(payload.code),
    },
  });
}

export function updateAdminDirectorCode(
  id: string,
  payload: UpdateDirectorCodePayload
): Promise<DirectorCodeRecord> {
  const body: UpdateDirectorCodePayload = { ...payload };
  if (body.code !== undefined) body.code = normalizeDirectorCode(body.code);
  return apiRequest<DirectorCodeRecord>(
    `/api/v1/admin/director-codes/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      body,
    }
  );
}

export function activateAdminDirectorCode(
  id: string,
  payload: DirectorCodeNotePayload = {}
): Promise<DirectorCodeRecord> {
  return apiRequest<DirectorCodeRecord>(
    `/api/v1/admin/director-codes/${encodeURIComponent(id)}/activate`,
    {
      method: "POST",
      body: {
        note: payload.note?.trim() || "Activated by admin on director request",
      },
    }
  );
}

export function deactivateAdminDirectorCode(
  id: string,
  payload: DirectorCodeNotePayload = {}
): Promise<DirectorCodeRecord> {
  return apiRequest<DirectorCodeRecord>(
    `/api/v1/admin/director-codes/${encodeURIComponent(id)}/deactivate`,
    {
      method: "POST",
      body: {
        note: payload.note?.trim() || "Paused by admin",
      },
    }
  );
}

// Attributions
export async function getAdminDirectorAttributions(params?: {
  page?: number;
  limit?: number;
  order?: "asc" | "desc";
  directorId?: string;
  eventType?: DirectorAttributionEventType;
}): Promise<DirectorAttributionRecord[]> {
  const qs = new URLSearchParams();
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  if (params?.order) qs.set("order", params.order);
  if (params?.directorId) qs.set("directorId", params.directorId);
  if (params?.eventType) qs.set("eventType", params.eventType);
  const query = qs.toString();
  const res = await apiRequest<unknown>(
    query
      ? `/api/v1/admin/director-codes/attributions?${query}`
      : "/api/v1/admin/director-codes/attributions"
  );
  return unwrapList<DirectorAttributionRecord>(res);
}

// Admin Notifications
export async function getAdminNotifications(params?: {
  page?: number;
  limit?: number;
  order?: "asc" | "desc";
  unread?: boolean;
}): Promise<AdminNotificationRecord[]> {
  const qs = new URLSearchParams();
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  if (params?.order) qs.set("order", params.order);
  if (typeof params?.unread === "boolean") {
    qs.set("unread", String(params.unread));
  }
  const query = qs.toString();
  const res = await apiRequest<unknown>(
    query ? `/api/v1/admin/notifications?${query}` : "/api/v1/admin/notifications"
  );
  return unwrapList<AdminNotificationRecord>(res);
}

export function markAdminNotificationRead(id: string): Promise<null> {
  return apiRequest<null>(
    `/api/v1/admin/notifications/${encodeURIComponent(id)}/read`,
    { method: "POST" }
  );
}

// Compatibility with the existing admin director-codes page.
export const MAX_DIRECTORS = MAX_ACTIVE_DIRECTORS;

export function getDirectorCodeStatus(
  record: Parameters<typeof resolveDirectorCodeStatus>[0],
  nowMs?: number
): DirectorCodeStatus {
  const status = resolveDirectorCodeStatus(record, nowMs);
  return status === "LIVE" ? ("ACTIVE" as DirectorCodeStatus) : status;
}

export function toggleAdminDirectorCode(
  id: string,
  payload: DirectorCodeNotePayload & { isActive: boolean }
): Promise<DirectorCodeRecord> {
  return payload.isActive
    ? activateAdminDirectorCode(id, payload)
    : deactivateAdminDirectorCode(id, payload);
}