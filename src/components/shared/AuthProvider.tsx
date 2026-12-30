"use client";

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { apiRequest, getStoredTokens, setStoredTokens } from "@/lib/api-client";
import { AuthTokensDto, HostProfileResponseDto, UserResponseDto } from "@/types/api";

export interface SlottySessionUser extends UserResponseDto {
  companyName?: string;
  hostProfile?: HostProfileResponseDto | null;
}

interface AuthContextValue {
  user: SlottySessionUser | null;
  hasAccount: boolean;
  isLoading: boolean;
  refreshUser: () => Promise<void>;
  registerUser: (params: {
    fullName: string;
    email: string;
    phone?: string;
    password?: string;
    companyName?: string;
    directorCode?: string;
  }) => Promise<void>;
  verifyOtpAndSignIn: (params: {
    identifier: string;
    code: string;
    pendingCompanyName?: string;
  }) => Promise<AuthTokensDto>;
  requestSignInOtp: (identifier: string) => Promise<void>;
  loginWithPassword: (identifier: string, password: string) => Promise<AuthTokensDto>;
  updateUserDetails: (params: {
    fullName?: string;
    companyName?: string;
  }) => Promise<void>;
  changePassword: (params: { currentPassword?: string; newPassword: string }) => Promise<void>;
  logout: (allDevices?: boolean) => Promise<void>;
  signOut: () => Promise<void>;
}

const COMPANY_PREF_KEY = "slotty_company_pref_v1";
const HAS_ACCOUNT_KEY = "slotty_has_account_v1";
const INACTIVITY_LIMIT_MS = 30 * 60 * 1000; // 30 minutes

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  const [user, setUser] = useState<SlottySessionUser | null>(null);
  const [hasAccount, setHasAccount] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState(true);

  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastActivityRef = useRef<number>(Date.now());

  const markHasAccount = useCallback(() => {
    setHasAccount(true);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(HAS_ACCOUNT_KEY, "true");
    }
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const remembered = window.localStorage.getItem(HAS_ACCOUNT_KEY) === "true";
      if (remembered) setHasAccount(true);
    }
  }, []);

  const fetchCurrentUser = useCallback(async () => {
    const { accessToken, refreshToken } = getStoredTokens();
    if (!accessToken && !refreshToken) {
      setUser(null);
      setIsLoading(false);
      return;
    }

    try {
      const me = await apiRequest<UserResponseDto>("/api/v1/users/me");
      let hostProfile: HostProfileResponseDto | null = null;

      if (me.roles?.includes("HOST")) {
        hostProfile = await apiRequest<HostProfileResponseDto>("/api/v1/hosts/me").catch(() => null);
      }

      const savedCompany =
        typeof window !== "undefined" ? window.localStorage.getItem(COMPANY_PREF_KEY) || undefined : undefined;

      markHasAccount();
      setUser({
        ...me,
        hostProfile,
        companyName: hostProfile?.organisationName || savedCompany,
      });
    } catch {
      setStoredTokens(null, null);
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, [markHasAccount]);

  useEffect(() => {
    fetchCurrentUser();
  }, [fetchCurrentUser]);

  const logout = useCallback(async (allDevices = false) => {
    try {
      await apiRequest<null>(allDevices ? "/api/v1/auth/logout-all" : "/api/v1/auth/logout", {
        method: "POST",
      });
    } catch {
      // Clear local tokens even if session already expired
    } finally {
      setStoredTokens(null, null);
      setUser(null);
    }
  }, []);

  // 30-Minute Inactivity Watchdog -> redirects to Login Page
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (pathname === "/login") return;

    const triggerTimeoutRedirect = async () => {
      const { accessToken, refreshToken } = getStoredTokens();
      if (accessToken || refreshToken) {
        await logout(false);
      }
      router.push("/login?mode=signin&reason=timeout");
    };

    const resetIdleTimer = () => {
      const now = Date.now();
      if (now - lastActivityRef.current < 1000 && idleTimerRef.current) {
        return;
      }
      lastActivityRef.current = now;

      if (idleTimerRef.current) {
        clearTimeout(idleTimerRef.current);
      }
      idleTimerRef.current = setTimeout(triggerTimeoutRedirect, INACTIVITY_LIMIT_MS);
    };

    resetIdleTimer();

    const events: (keyof WindowEventMap)[] = [
      "mousemove",
      "mousedown",
      "keydown",
      "scroll",
      "touchstart",
      "click",
    ];

    events.forEach((evt) => window.addEventListener(evt, resetIdleTimer, { passive: true }));

    return () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      events.forEach((evt) => window.removeEventListener(evt, resetIdleTimer));
    };
  }, [pathname, logout, router]);

  const registerUser = useCallback(
    async (params: {
      fullName: string;
      email: string;
      phone?: string;
      password?: string;
      companyName?: string;
      directorCode?: string;
    }) => {
      if (typeof window !== "undefined") {
        if (params.companyName?.trim()) {
          window.localStorage.setItem(COMPANY_PREF_KEY, params.companyName.trim());
        } else {
          window.localStorage.removeItem(COMPANY_PREF_KEY);
        }
      }

      const trimmedDirectorCode = params.directorCode?.trim();

      await apiRequest<null>("/api/v1/auth/register", {
        method: "POST",
        skipAuth: true,
        body: {
          fullName: params.fullName.trim(),
          email: params.email.trim().toLowerCase(),
          ...(params.phone?.trim() ? { phone: params.phone.trim() } : {}),
          ...(params.password ? { password: params.password } : {}),
          ...(trimmedDirectorCode ? { directorCode: trimmedDirectorCode } : {}),
        },
      });
    },
    []
  );

  const verifyOtpAndSignIn = useCallback(
    async (params: { identifier: string; code: string; pendingCompanyName?: string }) => {
      const tokens = await apiRequest<AuthTokensDto>("/api/v1/auth/otp/verify", {
        method: "POST",
        skipAuth: true,
        body: {
          identifier: params.identifier.trim().toLowerCase(),
          code: params.code.trim(),
        },
      });

      setStoredTokens(tokens.accessToken, tokens.refreshToken);
      markHasAccount();

      let hostProfile: HostProfileResponseDto | null = null;
      if (tokens.user.roles?.includes("HOST")) {
        hostProfile = await apiRequest<HostProfileResponseDto>("/api/v1/hosts/me").catch(() => null);
      }

      if (typeof window !== "undefined" && params.pendingCompanyName?.trim()) {
        window.localStorage.setItem(COMPANY_PREF_KEY, params.pendingCompanyName.trim());
      }

      const savedCompany =
        typeof window !== "undefined" ? window.localStorage.getItem(COMPANY_PREF_KEY) || undefined : undefined;

      setUser({
        ...tokens.user,
        hostProfile,
        companyName: hostProfile?.organisationName || savedCompany,
      });

      return tokens;
    },
    [markHasAccount]
  );

  const requestSignInOtp = useCallback(async (identifier: string) => {
    await apiRequest<null>("/api/v1/auth/otp/request", {
      method: "POST",
      skipAuth: true,
      body: { identifier: identifier.trim().toLowerCase() },
    });
  }, []);

  const loginWithPassword = useCallback(
    async (identifier: string, password: string) => {
      const tokens = await apiRequest<AuthTokensDto>("/api/v1/auth/login", {
        method: "POST",
        skipAuth: true,
        body: {
          identifier: identifier.trim().toLowerCase(),
          password,
        },
      });

      setStoredTokens(tokens.accessToken, tokens.refreshToken);
      markHasAccount();

      let hostProfile: HostProfileResponseDto | null = null;
      if (tokens.user.roles?.includes("HOST")) {
        hostProfile = await apiRequest<HostProfileResponseDto>("/api/v1/hosts/me").catch(() => null);
      }

      const savedCompany =
        typeof window !== "undefined" ? window.localStorage.getItem(COMPANY_PREF_KEY) || undefined : undefined;

      setUser({
        ...tokens.user,
        hostProfile,
        companyName: hostProfile?.organisationName || savedCompany,
      });

      return tokens;
    },
    [markHasAccount]
  );

  const updateUserDetails = useCallback(
    async (params: { fullName?: string; companyName?: string }) => {
      let updatedUser: UserResponseDto | null = null;

      if (params.fullName?.trim()) {
        updatedUser = await apiRequest<UserResponseDto>("/api/v1/users/me", {
          method: "PATCH",
          body: { fullName: params.fullName.trim() },
        });
      }

      if (params.companyName !== undefined && typeof window !== "undefined") {
        const trimmedCompany = params.companyName.trim();
        if (trimmedCompany) {
          window.localStorage.setItem(COMPANY_PREF_KEY, trimmedCompany);
        } else {
          window.localStorage.removeItem(COMPANY_PREF_KEY);
        }

        if (user?.roles?.includes("HOST")) {
          await apiRequest<HostProfileResponseDto>("/api/v1/hosts/me", {
            method: "PATCH",
            body: {
              organisationName: trimmedCompany,
              ...(params.fullName?.trim() ? { displayName: params.fullName.trim() } : {}),
            },
          }).catch(() => null);
        }
      }

      setUser((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          ...(updatedUser || {}),
          companyName:
            params.companyName !== undefined
              ? params.companyName.trim() || undefined
              : prev.companyName,
        };
      });
    },
    [user?.roles]
  );

  const changePassword = useCallback(
    async (params: { currentPassword?: string; newPassword: string }) => {
      await apiRequest<null>("/api/v1/auth/password/change", {
        method: "POST",
        body: {
          ...(params.currentPassword ? { currentPassword: params.currentPassword } : {}),
          newPassword: params.newPassword,
        },
      });
    },
    []
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        hasAccount,
        isLoading,
        refreshUser: fetchCurrentUser,
        registerUser,
        verifyOtpAndSignIn,
        requestSignInOtp,
        loginWithPassword,
        updateUserDetails,
        changePassword,
        logout,
        signOut: () => logout(false),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}