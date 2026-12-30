import { apiRequest, setStoredTokens } from "@/lib/api-client";

export interface AuthTokenResponseDto {
  accessToken?: string;
  refreshToken?: string;
  user?: {
    id: string;
    email?: string;
    fullName?: string;
    role?: string;
  };
}

export interface ActiveSessionDto {
  id: string;
  device?: string;
  userAgent?: string;
  browser?: string;
  os?: string;
  ipAddress?: string;
  ip?: string;
  location?: string;
  isCurrent?: boolean;
  current?: boolean;
  createdAt?: string;
  lastActiveAt?: string;
  updatedAt?: string;
}

export async function signInWithGoogleIdToken(
  idToken: string,
  directorCode?: string
) {
  const trimmedCode = directorCode?.trim();
  const res = await apiRequest<AuthTokenResponseDto>("/api/v1/auth/google", {
    method: "POST",
    skipAuth: true,
    body: {
      idToken,
      credential: idToken,
      ...(trimmedCode ? { directorCode: trimmedCode } : {}),
    },
  });

  if (res?.accessToken && res?.refreshToken) {
    setStoredTokens(res.accessToken, res.refreshToken);
  }
  return res;
}

export function requestPasswordResetCode(email: string) {
  return apiRequest<{ message?: string }>("/api/v1/auth/password/forgot", {
    method: "POST",
    skipAuth: true,
    body: { identifier: email.trim().toLowerCase() },
  });
}

export function resetPasswordWithCode(payload: {
  email: string;
  code: string;
  newPassword: string;
}) {
  return apiRequest<{ message?: string }>("/api/v1/auth/password/reset", {
    method: "POST",
    skipAuth: true,
    body: {
      identifier: payload.email.trim().toLowerCase(),
      code: payload.code.trim(),
      newPassword: payload.newPassword,
    },
  });
}

export async function getActiveSessions(): Promise<ActiveSessionDto[]> {
  const res = await apiRequest<ActiveSessionDto[] | { items?: ActiveSessionDto[] }>(
    "/api/v1/auth/sessions"
  );
  return Array.isArray(res) ? res : res?.items || [];
}

export function revokeSessionById(sessionId: string) {
  return apiRequest<{ revoked?: boolean }>(
    `/api/v1/auth/sessions/${encodeURIComponent(sessionId)}`,
    { method: "DELETE" }
  );
}