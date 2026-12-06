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

  constructor(message: string, status: number, code?: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

// Single-flight refresh lock to respect single-use refresh tokens
let activeRefreshPromise: Promise<string | null> | null = null;

async function rotateAccessToken(): Promise<string | null> {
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

  const response = await fetch(url, {
    ...rest,
    headers: requestHeaders,
    body:
      body === undefined
        ? undefined
        : body instanceof FormData
        ? body
        : JSON.stringify(body),
  });

  // Attempt single-use token rotation on 401
  if (response.status === 401 && !skipAuth && !_retried) {
    const newAccessToken = await rotateAccessToken();
    if (newAccessToken) {
      return apiRequestWithMeta<T>(endpoint, { ...options, _retried: true });
    }
  }

  const contentType = response.headers.get("content-type") || "";
  const isJson = contentType.includes("application/json");
  const payload = isJson ? await response.json().catch(() => null) : await response.text().catch(() => null);

  if (!response.ok) {
    const errObj = payload && typeof payload === "object" ? (payload as Record<string, unknown>) : null;
    const nestedError =
      errObj?.error && typeof errObj.error === "object"
        ? (errObj.error as Record<string, unknown>)
        : null;

    const rawMsg = errObj?.message;
    const message = Array.isArray(rawMsg)
      ? rawMsg.join(", ")
      : typeof rawMsg === "string"
      ? rawMsg
      : `Request failed (${response.status})`;

    throw new ApiError(
      message,
      response.status,
      typeof nestedError?.code === "string" ? nestedError.code : undefined,
      nestedError?.details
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
