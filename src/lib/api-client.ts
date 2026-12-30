import { ApiEnvelope, PaginationMetaDto } from "@/types/api";

function getApiBaseUrl(): string {
  const explicit = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");
  if (explicit) return explicit;

  if (typeof window === "undefined") {
    return (process.env.BACKEND_URL || "http://localhost:3001").replace(/\/$/, "");
  }

  // Same-origin in browser -> routed via vercel.json "/api/(.*)" rewrite to "backend"
  return "";
}

export const API_BASE_URL = getApiBaseUrl();

const ACCESS_TOKEN_KEY = "slotty_access_token_v1";
const REFRESH_TOKEN_KEY = "slotty_refresh_token_v1";

export function getStoredTokens(): { accessToken: string | null; refreshToken: string | null } {
  if (typeof window === "undefined") return { accessToken: null, refreshToken: null };
  return {
    accessToken: window.localStorage.getItem(ACCESS_TOKEN_KEY),
    refreshToken: window.localStorage.getItem(REFRESH_TOKEN_KEY),
  };
}

export function setStoredTokens(accessToken: string | null, refreshToken: string | null): void {
  if (typeof window === "undefined") return;
  if (accessToken) {
    window.localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
  } else {
    window.localStorage.removeItem(ACCESS_TOKEN_KEY);
  }

  if (refreshToken) {
    window.localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  } else {
    window.localStorage.removeItem(REFRESH_TOKEN_KEY);
  }
}

export class ApiError extends Error {
  status: number;
  code?: string;
  details?: unknown;
  rawMessage?: string;
  readonly isFormatted: boolean;

  constructor(
    message: string,
    status: number,
    code?: string,
    details?: unknown,
    rawMessage?: string,
    isFormatted = false
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
    this.rawMessage = rawMessage;
    this.isFormatted = isFormatted;
  }
}

const ERROR_CODE_MESSAGES: Record<string, string> = {
  NETWORK_ERROR: "Couldn't connect to the server. Check your internet connection and try again.",
  VALIDATION_FAILED: "Please check your entries and try again.",
  UNAUTHORIZED: "Please log in to continue.",
  FORBIDDEN: "You don't have permission to do that.",
  NOT_FOUND: "We couldn't find what you're looking for.",
  CONFLICT: "This action conflicts with existing data. Refresh and try again.",
  RATE_LIMITED: "Too many requests. Please wait a moment and try again.",
  INTERNAL_ERROR: "Something went wrong on our end. Please try again in a moment.",
  SERVICE_UNAVAILABLE: "Our service is temporarily unavailable. Please try again shortly.",

  ACCOUNT_SUSPENDED: "Your account has been suspended. Contact support for help.",
  INVALID_CREDENTIALS: "Incorrect email, phone number, or password.",
  OTP_INVALID: "That verification code is incorrect. Please check and try again.",
  OTP_EXPIRED: "That verification code has expired. Please request a new one.",
  OTP_ATTEMPTS_EXCEEDED: "Too many incorrect codes. Please request a new one.",
  REFRESH_TOKEN_INVALID: "Your session has expired. Please log in again.",
  REFRESH_TOKEN_REUSED: "Your session expired for security reasons. Please log in again.",
  MFA_REQUIRED: "Please complete two-factor verification to continue.",
  MFA_INVALID: "That authentication code is incorrect. Please try again.",
  IDENTITY_CONFLICT: "An account with this email or phone number already exists.",

  EVENT_NOT_SELLABLE: "Tickets aren't currently available for this event.",
  EVENT_INVALID_TRANSITION: "This event status can't be changed right now. Refresh and try again.",
  TICKET_TYPE_NOT_ON_SALE: "This ticket tier isn't currently on sale.",
  CAPACITY_EXCEEDED: "Not enough tickets remain for this tier.",
  HOST_CAPACITY_LIMIT_EXCEEDED:
    "That capacity exceeds the current limit. Submit a capacity request to increase it.",
  CAPACITY_REDUCTION_NOT_ALLOWED:
    "Capacity can't be reduced below tickets already sold or reserved.",
  ORDER_QUANTITY_INVALID: "Please select a valid ticket quantity.",
  TOO_MANY_PENDING_ORDERS:
    "You have too many unpaid orders. Complete or cancel one before trying again.",
  RESERVATION_EXPIRED: "Your ticket hold expired. Please select your tickets again.",
  ORDER_NOT_PAYABLE: "This order can no longer be paid for.",

  PAYMENT_PROVIDER_ERROR: "We couldn't reach the payment provider. Please try again.",
  WEBHOOK_SIGNATURE_INVALID: "We couldn't verify this payment event. Please try again.",

  REFUND_NOT_ALLOWED: "This order isn't eligible for a refund.",
  PAYOUT_NOT_ALLOWED: "Payouts aren't available for this account or event right now.",
  INSUFFICIENT_BALANCE: "Insufficient available balance for this request.",
  HOST_FUNDS_REQUIRED: "Available host funds are required to complete this action.",
  BANK_ACCOUNT_UNDER_REVIEW: "Your payout bank account is still under review.",
  DIRECTOR_CODE_INVALID: "That director code isn't valid or has expired.",
  INSTANT_SETTLEMENT_NOT_ELIGIBLE: "This account isn't eligible for instant settlement yet.",
  SECOND_APPROVAL_REQUIRED: "A second admin approval is required to complete this action.",
  SELF_APPROVAL_NOT_ALLOWED: "You can't approve your own request.",
  HOST_NOT_VERIFIED: "Please complete host verification before doing this.",
  BANK_NAME_MISMATCH: "Your bank account name doesn't match your verified host name.",
  PAYOUT_ACCOUNT_REQUIRED:
    "Link and verify a payout bank account before creating paid tickets.",
  TRANSACTIONS_UNAVAILABLE: "Our service is temporarily unavailable. Please try again shortly.",
};

const ALWAYS_MASK_CODES = new Set([
  "INTERNAL_ERROR",
  "SERVICE_UNAVAILABLE",
  "TRANSACTIONS_UNAVAILABLE",
  "WEBHOOK_SIGNATURE_INVALID",
]);

const STATUS_MESSAGES: Record<number, string> = {
  400: "Please check your entries and try again.",
  401: "Please log in to continue.",
  403: "You don't have permission to do that.",
  404: "We couldn't find what you're looking for.",
  408: "The request timed out. Please try again.",
  409: "This action conflicts with existing data. Refresh and try again.",
  413: "The uploaded file or request is too large.",
  422: "Please check your entries and try again.",
  429: "Too many requests. Please wait a moment and try again.",
  500: "Something went wrong on our end. Please try again in a moment.",
  502: "Our service is temporarily unavailable. Please try again shortly.",
  503: "Our service is temporarily unavailable. Please try again shortly.",
  504: "The server took too long to respond. Please try again.",
};

const GENERIC_MESSAGES = new Set([
  "validation failed",
  "invalid credentials",
  "authentication required",
  "unauthorized",
  "forbidden",
  "not found",
  "bad request",
  "conflict",
  "too many requests",
  "internal server error",
  "service unavailable",
  "bad gateway",
  "gateway timeout",
  "unprocessable entity",
]);

const FIELD_LABELS: Record<string, string> = {
  identifier: "Email or phone number",
  email: "Email address",
  phone: "Phone number",
  password: "Password",
  confirmPassword: "Confirm password",
  otp: "Verification code",
  code: "Code",
  directorCode: "Director code",
  accountNumber: "Account number",
  nuban: "Account number",
  bankCode: "Bank",
  title: "Event title",
  description: "Description",
  venue: "Venue",
  city: "City",
  state: "State",
  category: "Category",
  startAt: "Start date and time",
  endAt: "End date and time",
  bannerUrl: "Event banner",
  ticketTypes: "Ticket tiers",
  requestedCapacity: "Requested capacity",
  capacity: "Capacity",
  price: "Price",
  quantity: "Quantity",
};

const SINGULAR_SEGMENT_LABELS: Record<string, string> = {
  ticketTypes: "ticket tier",
  tiers: "tier",
  items: "item",
  questions: "question",
  attachments: "attachment",
};

const IGNORED_ERROR_KEYS = new Set([
  "code",
  "status",
  "statusCode",
  "success",
  "correlationId",
  "name",
  "stack",
  "timestamp",
  "path",
  "method",
  "error",
  "isFormatted",
  "rawMessage",
]);

const TECHNICAL_LEAK_RE =
  /(MongoServerError|MongoError|E11000|CastError|ObjectId|MongooseError|Prisma|SyntaxError|TypeError|ReferenceError|ECONNRESET|ETIMEDOUT|ECONNREFUSED|ENOTFOUND|socket hang up|failed to fetch|networkerror|<!doctype|<html|\bat\s+\S+\s*\(.*:\d+:\d+\))/i;

const NETWORK_ERROR_RE =
  /(ECONNRESET|ETIMEDOUT|ECONNREFUSED|ENOTFOUND|socket hang up|failed to fetch|networkerror|load failed)/i;

const ROUTE_MISMATCH_RE = /^Cannot (GET|POST|PUT|PATCH|DELETE) \//i;

interface ErrorDetailObject {
  field?: string;
  property?: string;
  path?: string | string[];
  message?: string;
  constraints?: Record<string, string>;
  children?: unknown[];
}

interface ParsedValidation {
  field: string;
  priority: number; // 1 = required, 2 = type/format, 3 = bounds/length, 4 = other
  text: string;
  isSchemaBug?: boolean;
}

function ensureSentence(text: string): string {
  const cleaned = text.trim();
  if (!cleaned) return "";
  const capitalized = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  return /[.!?]$/.test(capitalized) ? capitalized : `${capitalized}.`;
}

function humanizeField(rawField: string): string {
  const stripped = rawField.replace(/^(body|query|params)\./i, "");
  if (FIELD_LABELS[stripped]) return FIELD_LABELS[stripped];

  const segments = stripped.split(".").filter(Boolean);
  if (segments.length > 1) {
    const parts = segments.map((seg, idx) => {
      if (/^\d+$/.test(seg)) return String(Number(seg) + 1);
      const nextIsIndex = /^\d+$/.test(segments[idx + 1] ?? "");
      if (nextIsIndex && SINGULAR_SEGMENT_LABELS[seg]) {
        return SINGULAR_SEGMENT_LABELS[seg];
      }
      const mapped = FIELD_LABELS[seg];
      if (mapped) return mapped.toLowerCase();
      return seg
        .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
        .replace(/[_-]+/g, " ")
        .toLowerCase();
    });
    return ensureSentence(parts.join(" ")).replace(/\.$/, "");
  }

  return stripped
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^./, (c) => c.toUpperCase());
}

function parseValidationString(raw: string): ParsedValidation | null {
  const original = raw.trim();
  if (!original || GENERIC_MESSAGES.has(original.toLowerCase())) return null;

  if (/^property\s+\S+\s+should not exist$/i.test(original) || ROUTE_MISMATCH_RE.test(original)) {
    return { field: "__schema__", priority: 0, text: original, isSchemaBug: true };
  }

  const isArrayEach = /^each value in\s+/i.test(original);
  const msg = isArrayEach ? original.replace(/^each value in\s+/i, "") : original;

  const match = msg.match(
    /^([a-zA-Z0-9_.\[\]-]+)\s+(should not be empty|must not be empty|is required|must be.+|must not be.+)$/i
  );
  if (!match) {
    return {
      field: original.toLowerCase(),
      priority: 4,
      text: ensureSentence(original),
    };
  }

  const rawField = match[1];
  const rule = match[2].trim();
  const label = humanizeField(rawField);
  const lower = label.toLowerCase();

  if (/^(should not be empty|must not be empty|is required)$/i.test(rule)) {
    return { field: rawField, priority: 1, text: `${label} is required.` };
  }
  if (/^must be (an email|a valid email)/i.test(rule)) {
    return { field: rawField, priority: 2, text: "Please enter a valid email address." };
  }
  if (/^must be (a valid phone|a phone number)/i.test(rule)) {
    return { field: rawField, priority: 2, text: "Please enter a valid phone number." };
  }
  if (/^must be a url address/i.test(rule)) {
    return { field: rawField, priority: 2, text: `Please enter a valid URL for ${lower}.` };
  }

  const minLen = rule.match(/^must be longer than or equal to (\d+) characters?$/i);
  if (minLen) {
    return {
      field: rawField,
      priority: 3,
      text: `${label} must be at least ${minLen[1]} characters.`,
    };
  }
  const maxLen = rule.match(/^must be shorter than or equal to (\d+) characters?$/i);
  if (maxLen) {
    return {
      field: rawField,
      priority: 3,
      text: `${label} must be ${maxLen[1]} characters or fewer.`,
    };
  }
  const minVal = rule.match(/^must not be less than (-?\d+(?:\.\d+)?)$/i);
  if (minVal) {
    return { field: rawField, priority: 3, text: `${label} must be at least ${minVal[1]}.` };
  }
  const maxVal = rule.match(/^must not be greater than (-?\d+(?:\.\d+)?)$/i);
  if (maxVal) {
    return { field: rawField, priority: 3, text: `${label} cannot exceed ${maxVal[1]}.` };
  }
  if (/^must be (one of the following values|a valid enum value)/i.test(rule)) {
    return {
      field: rawField,
      priority: 2,
      text: isArrayEach ? `Please choose valid values for ${lower}.` : `Please choose a valid ${lower}.`,
    };
  }
  if (/^must be (a valid iso 8601 date|a date)/i.test(rule)) {
    return { field: rawField, priority: 2, text: `Please enter a valid date for ${lower}.` };
  }
  if (/^must be (a string|a number|an integer|a boolean|an array|an object)/i.test(rule)) {
    return {
      field: rawField,
      priority: 2,
      text: isArrayEach ? `Please enter valid values for ${lower}.` : `Please enter a valid ${lower}.`,
    };
  }

  return {
    field: rawField,
    priority: 4,
    text: ensureSentence(`${label} ${rule}`),
  };
}

function prefixIfMissing(field: string, msg: string): string {
  const trimmed = msg.trim();
  if (!field || trimmed.toLowerCase().startsWith(field.toLowerCase())) {
    return trimmed;
  }
  return `${field} ${trimmed}`;
}

function collectRawMessages(payload: unknown, allowPlainMap = false, parentPath = ""): string[] {
  if (!payload) return [];
  if (typeof payload === "string") return [payload];

  if (Array.isArray(payload)) {
    return payload.flatMap((item) => {
      if (typeof item === "string") return [prefixIfMissing(parentPath, item)];
      if (!item || typeof item !== "object") return [];

      const d = item as ErrorDetailObject;
      const ownField = Array.isArray(d.path)
        ? d.path.join(".")
        : (d.field ?? d.property ?? d.path ?? "");
      const fieldPath = parentPath && ownField ? `${parentPath}.${ownField}` : (ownField || parentPath);

      const collected: string[] = [];
      if (typeof d.message === "string" && d.message.trim()) {
        collected.push(prefixIfMissing(fieldPath, d.message));
      }
      if (d.constraints && typeof d.constraints === "object") {
        for (const msg of Object.values(d.constraints)) {
          if (typeof msg === "string" && msg.trim()) {
            collected.push(prefixIfMissing(fieldPath, msg));
          }
        }
      }
      if (Array.isArray(d.children) && d.children.length > 0) {
        collected.push(...collectRawMessages(d.children, false, fieldPath));
      }
      return collected;
    });
  }

  if (typeof payload !== "object") return [];

  const obj = payload as Record<string, unknown>;
  const errObj =
    obj.error && typeof obj.error === "object"
      ? (obj.error as Record<string, unknown>)
      : {};

  const raw =
    errObj.details ??
    errObj.errors ??
    errObj.fieldErrors ??
    errObj.fields ??
    errObj.issues ??
    errObj.messages ??
    obj.details ??
    obj.errors ??
    obj.fieldErrors ??
    obj.fields ??
    obj.issues ??
    obj.messages ??
    obj.message;

  if (Array.isArray(raw)) return collectRawMessages(raw, false, parentPath);
  if (typeof raw === "string") return [raw];

  const candidateMap =
    raw && typeof raw === "object"
      ? (raw as Record<string, unknown>)
      : allowPlainMap
        ? obj
        : null;
  if (!candidateMap) return [];

  return Object.entries(candidateMap)
    .filter(([field]) => !IGNORED_ERROR_KEYS.has(field))
    .flatMap(([field, value]) => {
      const nextPath = parentPath ? `${parentPath}.${field}` : field;
      if (Array.isArray(value)) {
        return collectRawMessages(value, false, nextPath);
      }
      if (typeof value === "string" && value.trim()) {
        return [prefixIfMissing(nextPath, value)];
      }
      return [];
    });
}

function resolveUserErrorMessage(
  input: {
    status?: number;
    code?: string;
    rawMessage?: string;
    details?: unknown;
    retryAfter?: string | null;
  },
  fallback = "Something went wrong. Please try again."
): { message: string; isBug: boolean } {
  const { status, code, rawMessage, details, retryAfter } = input;

  if (code === "NETWORK_ERROR") {
    return { message: ERROR_CODE_MESSAGES.NETWORK_ERROR, isBug: false };
  }

  if (status === 429 || code === "RATE_LIMITED") {
    const secs = retryAfter ? Number(retryAfter) : NaN;
    if (Number.isFinite(secs) && secs > 0 && secs <= 300) {
      const rounded = Math.ceil(secs);
      return {
        message: `Too many requests. Please wait ${rounded} second${rounded === 1 ? "" : "s"} and try again.`,
        isBug: false,
      };
    }
    return { message: ERROR_CODE_MESSAGES.RATE_LIMITED, isBug: false };
  }

  if ((typeof status === "number" && status >= 500) || (code && ALWAYS_MASK_CODES.has(code))) {
    const masked =
      (code && ERROR_CODE_MESSAGES[code]) ||
      (typeof status === "number" && STATUS_MESSAGES[status]) ||
      ERROR_CODE_MESSAGES.INTERNAL_ERROR;
    return { message: masked, isBug: true };
  }

  const rawMessages = details ? collectRawMessages(details, true) : [];
  const parsed = rawMessages
    .map(parseValidationString)
    .filter((item): item is ParsedValidation => item !== null);

  if (parsed.some((p) => p.isSchemaBug)) {
    return {
      message: "We couldn't submit that right now. Please refresh and try again.",
      isBug: true,
    };
  }

  const bestByField = new Map<string, ParsedValidation>();
  for (const item of parsed) {
    if (TECHNICAL_LEAK_RE.test(item.text)) continue;
    const existing = bestByField.get(item.field);
    if (!existing || item.priority < existing.priority) {
      bestByField.set(item.field, item);
    }
  }

  const validationTexts = Array.from(bestByField.values())
    .slice(0, 3)
    .map((item) => item.text);
  if (validationTexts.length > 0) {
    return { message: validationTexts.join(" "), isBug: false };
  }

  const trimmedRaw = rawMessage?.trim() ?? "";
  if (trimmedRaw) {
    if (ROUTE_MISMATCH_RE.test(trimmedRaw)) {
      return {
        message: "This feature isn't available right now. Please try again later.",
        isBug: true,
      };
    }
    if (NETWORK_ERROR_RE.test(trimmedRaw)) {
      return { message: ERROR_CODE_MESSAGES.NETWORK_ERROR, isBug: false };
    }
    if (TECHNICAL_LEAK_RE.test(trimmedRaw)) {
      return { message: "Something went wrong. Please try again.", isBug: true };
    }
    if (!GENERIC_MESSAGES.has(trimmedRaw.toLowerCase()) && !/^Request failed \(\d+\)$/i.test(trimmedRaw)) {
      return { message: ensureSentence(trimmedRaw), isBug: false };
    }
  }

  if (code && ERROR_CODE_MESSAGES[code]) {
    return { message: ERROR_CODE_MESSAGES[code], isBug: false };
  }
  if (typeof status === "number" && STATUS_MESSAGES[status]) {
    return { message: STATUS_MESSAGES[status], isBug: false };
  }
  return { message: fallback, isBug: false };
}

export function formatApiError(
  err: unknown,
  fallback = "Something went wrong. Please try again."
): string {
  if (err instanceof ApiError && err.isFormatted) {
    return err.message || fallback;
  }
  if (typeof err === "string") {
    return resolveUserErrorMessage({ rawMessage: err }, fallback).message;
  }
  if (!err || typeof err !== "object") {
    return fallback;
  }

  const e = err as {
    status?: number;
    code?: string;
    message?: string;
    details?: unknown;
    data?: unknown;
    response?: unknown;
  };

  return resolveUserErrorMessage(
    {
      status: e.status,
      code: e.code,
      rawMessage: typeof e.message === "string" ? e.message : undefined,
      details: e.details ?? e.data ?? e.response,
    },
    fallback
  ).message;
}

// Single-flight refresh lock to respect single-use refresh tokens
let activeRefreshPromise: Promise<string | null> | null = null;

export async function rotateAccessToken(): Promise<string | null> {
  if (activeRefreshPromise) return activeRefreshPromise;

  activeRefreshPromise = (async () => {
    const { refreshToken } = getStoredTokens();
    if (!refreshToken) return null;

    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken }),
      });

      if (!response.ok) {
        setStoredTokens(null, null);
        return null;
      }

      const envelope = (await response.json()) as ApiEnvelope<{
        accessToken: string;
        refreshToken: string;
      }>;

      if (envelope?.data?.accessToken && envelope?.data?.refreshToken) {
        setStoredTokens(envelope.data.accessToken, envelope.data.refreshToken);
        return envelope.data.accessToken;
      }

      setStoredTokens(null, null);
      return null;
    } catch {
      return null;
    } finally {
      activeRefreshPromise = null;
    }
  })();

  return activeRefreshPromise;
}

interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  skipAuth?: boolean;
  _retried?: boolean;
}

export async function apiRequestWithMeta<T>(
  endpoint: string,
  options: RequestOptions = {}
): Promise<{ data: T; meta?: PaginationMetaDto; message: string }> {
  const { body, headers, skipAuth = false, _retried = false, ...rest } = options;

  const normalizedPath = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  const url = `${API_BASE_URL}${normalizedPath}`;

  const requestHeaders = new Headers(headers);
  if (body !== undefined && !(body instanceof FormData) && !requestHeaders.has("Content-Type")) {
    requestHeaders.set("Content-Type", "application/json");
  }

  if (!skipAuth) {
    const { accessToken } = getStoredTokens();
    if (accessToken && !requestHeaders.has("Authorization")) {
      requestHeaders.set("Authorization", `Bearer ${accessToken}`);
    }
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...rest,
      headers: requestHeaders,
      body:
        body === undefined
          ? undefined
          : body instanceof FormData
          ? body
          : JSON.stringify(body),
    });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw err;
    }
    const rawMsg = err instanceof Error ? err.message : undefined;
    if (process.env.NODE_ENV !== "production") {
      console.warn("[API network error]", { endpoint: normalizedPath, error: rawMsg });
    }
    throw new ApiError(
      ERROR_CODE_MESSAGES.NETWORK_ERROR,
      0,
      "NETWORK_ERROR",
      undefined,
      rawMsg,
      true
    );
  }

  // Attempt single-use token rotation on 401
  if (response.status === 401 && !skipAuth && !_retried) {
    const newAccessToken = await rotateAccessToken();
    if (newAccessToken) {
      return apiRequestWithMeta<T>(endpoint, { ...options, _retried: true });
    }
  }

  const contentType = response.headers.get("content-type") || "";
  const isJson = contentType.includes("application/json");
  const payload = isJson
    ? await response.json().catch(() => null)
    : await response.text().catch(() => null);

  if (!response.ok) {
    const errObj =
      payload && typeof payload === "object" ? (payload as Record<string, unknown>) : null;
    const nestedError =
      errObj?.error && typeof errObj.error === "object"
        ? (errObj.error as Record<string, unknown>)
        : null;

    const code = typeof nestedError?.code === "string" ? nestedError.code : undefined;
    const rawMsg = errObj?.message;
    const rawMessage =
      typeof rawMsg === "string"
        ? rawMsg
        : Array.isArray(rawMsg)
          ? rawMsg.map(String).join("; ")
          : typeof payload === "string"
            ? payload.slice(0, 300)
            : `Request failed (${response.status})`;

    const rawDetails =
      nestedError?.details ??
      errObj?.details ??
      (Array.isArray(rawMsg) ? rawMsg : undefined);

    const resolved = resolveUserErrorMessage({
      status: response.status,
      code,
      rawMessage,
      details: rawDetails,
      retryAfter: response.headers.get("retry-after"),
    });

    if (resolved.isBug && process.env.NODE_ENV !== "production") {
      console.warn("[API error]", {
        endpoint: normalizedPath,
        status: response.status,
        code,
        rawMessage,
        details: rawDetails,
      });
    }

    throw new ApiError(
      resolved.message,
      response.status,
      code,
      rawDetails,
      rawMessage,
      true
    );
  }

  if (payload && typeof payload === "object" && "data" in payload) {
    const env = payload as ApiEnvelope<T>;
    return {
      data: env.data,
      meta: env.meta,
      message: env.message || "OK",
    };
  }

  return {
    data: payload as T,
    message: "OK",
  };
}

export async function apiRequest<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  const res = await apiRequestWithMeta<T>(endpoint, options);
  return res.data;
}

export async function apiRequestBlob(
  endpoint: string,
  options: RequestOptions = {}
): Promise<Blob> {
  const { body, headers, skipAuth = false, _retried = false, ...rest } = options;

  const normalizedPath = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  const url = `${API_BASE_URL}${normalizedPath}`;

  const requestHeaders = new Headers(headers);
  if (body !== undefined && !(body instanceof FormData) && !requestHeaders.has("Content-Type")) {
    requestHeaders.set("Content-Type", "application/json");
  }

  if (!skipAuth) {
    const { accessToken } = getStoredTokens();
    if (accessToken && !requestHeaders.has("Authorization")) {
      requestHeaders.set("Authorization", `Bearer ${accessToken}`);
    }
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...rest,
      headers: requestHeaders,
      body:
        body === undefined
          ? undefined
          : body instanceof FormData
          ? body
          : JSON.stringify(body),
    });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw err;
    }
    const rawMsg = err instanceof Error ? err.message : undefined;
    if (process.env.NODE_ENV !== "production") {
      console.warn("[API network error]", { endpoint: normalizedPath, error: rawMsg });
    }
    throw new ApiError(
      ERROR_CODE_MESSAGES.NETWORK_ERROR,
      0,
      "NETWORK_ERROR",
      undefined,
      rawMsg,
      true
    );
  }

  if (response.status === 401 && !skipAuth && !_retried) {
    const newAccessToken = await rotateAccessToken();
    if (newAccessToken) {
      return apiRequestBlob(endpoint, { ...options, _retried: true });
    }
  }

  if (!response.ok) {
    const contentType = response.headers.get("content-type") || "";
    const payload = contentType.includes("application/json")
      ? await response.json().catch(() => null)
      : await response.text().catch(() => null);

    const errObj =
      payload && typeof payload === "object" ? (payload as Record<string, unknown>) : null;
    const nestedError =
      errObj?.error && typeof errObj.error === "object"
        ? (errObj.error as Record<string, unknown>)
        : null;

    const code = typeof nestedError?.code === "string" ? nestedError.code : undefined;
    const rawMsg = errObj?.message;
    const rawMessage =
      typeof rawMsg === "string"
        ? rawMsg
        : Array.isArray(rawMsg)
          ? rawMsg.map(String).join("; ")
          : typeof payload === "string"
            ? payload.slice(0, 300)
            : `Request failed (${response.status})`;

    const rawDetails =
      nestedError?.details ??
      errObj?.details ??
      (Array.isArray(rawMsg) ? rawMsg : undefined);

    const resolved = resolveUserErrorMessage({
      status: response.status,
      code,
      rawMessage,
      details: rawDetails,
      retryAfter: response.headers.get("retry-after"),
    });

    if (resolved.isBug && process.env.NODE_ENV !== "production") {
      console.warn("[API error]", {
        endpoint: normalizedPath,
        status: response.status,
        code,
        rawMessage,
        details: rawDetails,
      });
    }

    throw new ApiError(resolved.message, response.status, code, rawDetails, rawMessage, true);
  }

  return response.blob();
}