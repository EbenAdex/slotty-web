"use client";

import { useState, useEffect, useCallback, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  User,
  Building2,
  Mail,
  Lock,
  KeyRound,
  Eye,
  EyeOff,
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
  ShieldAlert,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import { GoogleSignInButton } from "@/components/GoogleSignInButton";
import { useAuth } from "@/components/shared/AuthProvider";
import { apiRequest, ApiError, getStoredTokens, setStoredTokens } from "@/lib/api-client";
import {
  clearRememberedIdentifier,
  getRememberedIdentifier,
  saveRememberedIdentifier,
} from "@/lib/remember-login";
import { DirectorCodeInput } from "@/components/shared/DirectorCodeInput";
import {
  getDirectorCodeErrorMessage,
  isInvalidDirectorCodeError,
} from "@/lib/director-codes";
import type { ValidatedDirectorCode } from "@/types/director-codes";

function AuthPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { registerUser, verifyOtpAndSignIn, requestSignInOtp, loginWithPassword, refreshUser } =
    useAuth();

  const initialMode = searchParams.get("mode") === "signin" ? "SIGNIN" : "SIGNUP";
  const isTimeoutRedirect = searchParams.get("reason") === "timeout";

  const [mode, setMode] = useState<"SIGNUP" | "SIGNIN" | "ADMIN">(initialMode);
  const [signinMethod, setSigninMethod] = useState<"PASSWORD" | "OTP">("PASSWORD");
  const [otpSent, setOtpSent] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Secret 5-tap logo counter for Super-Admin access
  const [logoTapCount, setLogoTapCount] = useState(0);

  // Sign Up fields
  const [preferredName, setPreferredName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [otpInput, setOtpInput] = useState("");

  // Sign In fields
  const [loginIdentifier, setLoginIdentifier] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginOtp, setLoginOtp] = useState("");
  const [rememberIdentifier, setRememberIdentifier] = useState(true);
  const [hasRememberedId, setHasRememberedId] = useState(false);
  const [directorCodeResult, setDirectorCodeResult] =
    useState<ValidatedDirectorCode | null>(null);
  const [directorCodeResetKey, setDirectorCodeResetKey] = useState(0);
  const [clearInitialDirectorCode, setClearInitialDirectorCode] = useState(false);

  // Secret Admin fields
  const [adminIdentifier, setAdminIdentifier] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [adminTotp, setAdminTotp] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(
    isTimeoutRedirect
      ? "You were redirected to Sign In after 30 minutes of inactivity."
      : null
  );

  const handleDirectorCodeInvalid = useCallback((err: unknown) => {
    setDirectorCodeResult(null);
    setClearInitialDirectorCode(true);
    setDirectorCodeResetKey((prev) => prev + 1);
    setErrorMsg(
      getDirectorCodeErrorMessage(
        err,
        "That director code is no longer valid. Try another code or continue without one."
      )
    );
  }, []);

  const handleGoogleSuccess = useCallback(async () => {
    await refreshUser();
    router.push("/");
    router.refresh();
  }, [refreshUser, router]);

  useEffect(() => {
    const requested = searchParams.get("mode");
    if (requested === "signin") setMode("SIGNIN");
    if (requested === "signup") setMode("SIGNUP");
  }, [searchParams]);

  useEffect(() => {
    const saved = getRememberedIdentifier();
    setHasRememberedId(Boolean(saved));
    if (saved) {
      setLoginIdentifier((prev) => prev || saved);
    }
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const handleSecretLogoTap = () => {
    const next = logoTapCount + 1;
    if (next >= 5) {
      setLogoTapCount(0);
      setMode("ADMIN");
      setErrorMsg(null);
      setInfoMsg("Restricted Super-Admin Gateway Unlocked.");
    } else {
      setLogoTapCount(next);
    }
  };

  const handleStartSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (!preferredName.trim()) {
      setErrorMsg("Preferred Name is compulsory.");
      return;
    }
    if (!email.trim() || !email.includes("@")) {
      setErrorMsg("Please enter a valid email address.");
      return;
    }
    if (password.length < 8) {
      setErrorMsg("Please choose a password with at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      await registerUser({
        fullName: preferredName.trim(),
        companyName: companyName.trim() || undefined,
        email: email.trim(),
        password,
        ...(directorCodeResult ? { directorCode: directorCodeResult.code } : {}),
      });
      setOtpSent(true);
      setOtpInput("");
      setResendCooldown(30);
      setInfoMsg(`Verification code sent to ${email.trim()}. Enter the 6-digit code below.`);
    } catch (err) {
      if (isInvalidDirectorCodeError(err)) {
        handleDirectorCodeInvalid(err);
        return;
      }
      setErrorMsg(
        err instanceof ApiError ? err.message : "Could not send verification code. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendCode = async (targetIdentifier: string) => {
    if (resendCooldown > 0 || resending || !targetIdentifier.trim()) return;
    setErrorMsg(null);
    setResending(true);
    try {
      await requestSignInOtp(targetIdentifier.trim());
      setResendCooldown(30);
      setInfoMsg(`A fresh one-time code was sent to ${targetIdentifier.trim()}.`);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Failed to resend code.");
    } finally {
      setResending(false);
    }
  };

  const handleVerifySignUpOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await verifyOtpAndSignIn({
        identifier: email.trim(),
        code: otpInput.trim(),
        pendingCompanyName: companyName.trim() || undefined,
      });
      if (rememberIdentifier) {
        saveRememberedIdentifier(email.trim());
        setHasRememberedId(true);
      } else {
        clearRememberedIdentifier();
        setHasRememberedId(false);
      }
      router.push("/");
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Invalid or expired verification code.");
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasswordSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await loginWithPassword(loginIdentifier, loginPassword);
      if (rememberIdentifier) {
        saveRememberedIdentifier(loginIdentifier);
        setHasRememberedId(true);
      } else {
        clearRememberedIdentifier();
        setHasRememberedId(false);
      }
      router.push("/");
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Sign in failed. Check your credentials.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestLoginOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      await requestSignInOtp(loginIdentifier);
      setOtpSent(true);
      setResendCooldown(30);
      setInfoMsg(`One-time sign-in code sent to ${loginIdentifier.trim()}.`);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Could not send sign-in code.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyLoginOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await verifyOtpAndSignIn({
        identifier: loginIdentifier,
        code: loginOtp,
      });
      if (rememberIdentifier) {
        saveRememberedIdentifier(loginIdentifier);
        setHasRememberedId(true);
      } else {
        clearRememberedIdentifier();
        setHasRememberedId(false);
      }
      router.push("/");
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Invalid or expired code.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSecretAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const tokens = await loginWithPassword(adminIdentifier, adminPassword);
      if (!tokens.user.roles?.includes("ADMIN")) {
        setStoredTokens(null, null);
        await refreshUser();
        setErrorMsg("Access denied: this account does not hold Super-Admin privileges.");
        return;
      }

      if (adminTotp.trim().length === 6) {
        const mfaRes = await apiRequest<{ accessToken: string }>("/api/v1/auth/mfa/verify", {
          method: "POST",
          body: { code: adminTotp.trim() },
        });
        const { refreshToken } = getStoredTokens();
        setStoredTokens(mfaRes.accessToken, refreshToken);
      }

      router.push("/admin");
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Admin authentication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[85vh] bg-[#070707] text-white flex items-center justify-center py-12 px-4">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-3">
          {/* Tapping the logo 5 times unlocks the hidden Super-Admin portal */}
          <div className="flex justify-center">
            <button
              type="button"
              onClick={handleSecretLogoTap}
              className="focus:outline-none select-none"
              aria-label="Slotty"
            >
              <Logo className="h-10 w-auto" />
            </button>
          </div>

          <h1 className="text-2xl font-extrabold tracking-tight text-white">
            {mode === "ADMIN"
              ? "Restricted Admin Gateway"
              : mode === "SIGNUP"
              ? "Create Your Slotty Account"
              : "Log In to Slotty"}
          </h1>
          <p className="text-xs text-white/60">
            {mode === "ADMIN"
              ? "Authorized Slotty Africa Limited governance access only."
              : mode === "SIGNUP"
              ? "Enter your preferred name, choose your password, and verify your one-time email code."
              : "Access your tickets, receipts, and event dashboard."}
          </p>
        </div>

        {/* Standard User Mode Switcher (Admin mode stays completely hidden unless unlocked) */}
        {mode !== "ADMIN" && (
          <div className="grid grid-cols-2 p-1 rounded-xl bg-[#111111] border border-white/10">
            <button
              type="button"
              onClick={() => {
                setMode("SIGNUP");
                setOtpSent(false);
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className={`py-2.5 rounded-lg text-xs font-mono font-extrabold uppercase tracking-wider transition-colors ${
                mode === "SIGNUP" ? "bg-[#9ee04a] text-black" : "text-white/70 hover:text-white"
              }`}
            >
              Sign Up
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("SIGNIN");
                setOtpSent(false);
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className={`py-2.5 rounded-lg text-xs font-mono font-extrabold uppercase tracking-wider transition-colors ${
                mode === "SIGNIN" ? "bg-[#9ee04a] text-black" : "text-white/70 hover:text-white"
              }`}
            >
              Log In
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="p-3.5 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-300 text-xs font-mono">
            {errorMsg}
          </div>
        )}

        {infoMsg && (
          <div className="p-3.5 rounded-xl border border-[#9ee04a]/40 bg-[#9ee04a]/10 text-[#9ee04a] text-xs font-mono">
            {infoMsg}
          </div>
        )}

        {mode !== "ADMIN" && (
          <GoogleSignInButton
            redirectTo="/"
            directorCode={
              mode === "SIGNUP" ? directorCodeResult?.code : undefined
            }
            onSuccess={handleGoogleSuccess}
            onDirectorCodeInvalid={handleDirectorCodeInvalid}
          />
        )}

        {/* SECRET SUPER-ADMIN PORTAL */}
        {mode === "ADMIN" && (
          <form
            onSubmit={handleSecretAdminLogin}
            className="rounded-2xl border border-amber-500/40 bg-[#0f0f0f] p-6 space-y-4"
          >
            <div className="flex items-center justify-between text-xs font-mono text-amber-300">
              <span className="inline-flex items-center gap-1.5 font-bold uppercase">
                <ShieldAlert className="h-4 w-4" />
                <span>Super-Admin Login</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setMode("SIGNIN");
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className="text-white/60 hover:text-white underline"
              >
                Exit
              </button>
            </div>

            <div>
              <label className="block text-xs font-mono font-bold text-white mb-1.5">
                Admin Email *
              </label>
              <input
                type="email"
                required
                value={adminIdentifier}
                onChange={(e) => setAdminIdentifier(e.target.value)}
                placeholder="admin@slotty.africa"
                className="w-full px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white focus:outline-none focus:border-amber-400"
              />
            </div>

            <div>
              <label className="block text-xs font-mono font-bold text-white mb-1.5">
                Admin Password *
              </label>
              <input
                type="password"
                required
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white focus:outline-none focus:border-amber-400"
              />
            </div>

            <div>
              <label className="block text-xs font-mono font-bold text-white mb-1.5">
                Authenticator TOTP Code (6 Digits)
              </label>
              <input
                id="signup-one-time-code"
                name="one-time-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={adminTotp}
                onChange={(e) => setAdminTotp(e.target.value.replace(/\D/g, ""))}
                placeholder="Optional if enrolling 2FA next"
                className="w-full px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm font-mono tracking-widest text-white focus:outline-none focus:border-amber-400"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-black text-xs font-mono font-extrabold uppercase tracking-wider flex items-center justify-center gap-2"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <span>Enter Admin Console</span>}
            </button>
          </form>
        )}

        {/* SIGN UP STEP 1 */}
        {mode === "SIGNUP" && !otpSent && (
          <form
            onSubmit={handleStartSignUp}
            className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-6 space-y-4"
          >
            <div>
              <label className="flex items-center justify-between text-xs font-mono font-bold text-white mb-1.5">
                <span>Preferred Name</span>
                <span className="text-[#9ee04a] text-[10px] uppercase">Compulsory *</span>
              </label>
              <div className="relative">
                <User className="h-4 w-4 text-white/40 absolute left-3.5 top-3" />
                <input
                  type="text"
                  required
                  value={preferredName}
                  onChange={(e) => setPreferredName(e.target.value)}
                  placeholder="e.g. Ada Obi"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[#9ee04a]"
                />
              </div>
            </div>

            <div>
              <label className="flex items-center justify-between text-xs font-mono font-bold text-white mb-1.5">
                <span>Company / Brand Name</span>
                <span className="text-white/45 text-[10px] uppercase">Optional</span>
              </label>
              <div className="relative">
                <Building2 className="h-4 w-4 text-white/40 absolute left-3.5 top-3" />
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Optional company or event brand"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[#9ee04a]"
                />
              </div>
            </div>

            <div>
              <label className="flex items-center justify-between text-xs font-mono font-bold text-white mb-1.5">
                <span>Email Address</span>
                <span className="text-[#9ee04a] text-[10px] uppercase">Compulsory *</span>
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-white/40 absolute left-3.5 top-3" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[#9ee04a]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-mono font-bold text-white mb-1.5">
                Create Password *
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 text-white/40 absolute left-3.5 top-3" />
                <input
                  id="signup-password"
                  name="new-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[#9ee04a]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-2.5 text-white/50 hover:text-white"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-mono font-bold text-white mb-1.5">
                Confirm Password *
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 text-white/40 absolute left-3.5 top-3" />
                <input
                  id="signup-confirm-password"
                  name="confirm-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[#9ee04a]"
                />
              </div>
            </div>

            <DirectorCodeInput
              key={`signup-director-code-${directorCodeResetKey}`}
              context="signup"
              initialCode={
                clearInitialDirectorCode ? "" : (searchParams.get("code") ?? "")
              }
              onValidated={setDirectorCodeResult}
              disabled={submitting}
            />

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] disabled:opacity-60 text-black text-xs font-mono font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Sending Verification Code...</span>
                </>
              ) : (
                <>
                  <span>Send One-Time Code</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>
        )}

        {/* SIGN UP STEP 2: ENTER EMAILED ONE-TIME CODE */}
        {mode === "SIGNUP" && otpSent && (
          <form
            onSubmit={handleVerifySignUpOtp}
            className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-6 space-y-4"
          >
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="text-white/70">Verify Code for {email}</span>
              <button
                type="button"
                onClick={() => setOtpSent(false)}
                className="text-[#9ee04a] underline"
              >
                Change Email
              </button>
            </div>

            <div>
              <label className="block text-xs font-mono font-bold text-white mb-1.5">
                One-Time Verification Code *
              </label>
              <div className="relative">
                <KeyRound className="h-4 w-4 text-white/40 absolute left-3.5 top-3" />
                <input
                  type="text"
                  maxLength={6}
                  required
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ""))}
                  placeholder="Enter 6-digit code"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm font-mono tracking-widest text-white placeholder:text-white/35 focus:outline-none focus:border-[#9ee04a]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] disabled:opacity-60 text-black text-xs font-mono font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Activating Account...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Verify &amp; Finish Sign Up</span>
                </>
              )}
            </button>

            <div className="pt-1 flex items-center justify-between text-[11px] font-mono text-white/60">
              <span>Didn&apos;t receive the email?</span>
              <button
                type="button"
                disabled={resendCooldown > 0 || resending}
                onClick={() => handleResendCode(email)}
                className="inline-flex items-center gap-1.5 text-[#9ee04a] disabled:text-white/40 hover:underline"
              >
                <RefreshCw className={`h-3 w-3 ${resending ? "animate-spin" : ""}`} />
                <span>{resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend Code"}</span>
              </button>
            </div>
          </form>
        )}

        {/* LOG IN WORKFLOW */}
        {mode === "SIGNIN" && (
          <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-6 space-y-4">
            <div className="flex gap-2 text-[11px] font-mono">
              <button
                type="button"
                onClick={() => {
                  setSigninMethod("PASSWORD");
                  setOtpSent(false);
                  setErrorMsg(null);
                }}
                className={`px-3 py-1.5 rounded-lg border ${
                  signinMethod === "PASSWORD"
                    ? "border-[#9ee04a] text-[#9ee04a] bg-[#9ee04a]/10 font-bold"
                    : "border-white/10 text-white/60"
                }`}
              >
                Password Log In
              </button>
              <button
                type="button"
                onClick={() => {
                  setSigninMethod("OTP");
                  setOtpSent(false);
                  setErrorMsg(null);
                }}
                className={`px-3 py-1.5 rounded-lg border ${
                  signinMethod === "OTP"
                    ? "border-[#9ee04a] text-[#9ee04a] bg-[#9ee04a]/10 font-bold"
                    : "border-white/10 text-white/60"
                }`}
              >
                One-Time Code Log In
              </button>
            </div>

            {signinMethod === "PASSWORD" ? (
              <form method="post" onSubmit={handlePasswordSignIn} className="space-y-4">
                <div>
                  <label className="block text-xs font-mono font-bold text-white mb-1.5">
                    Email or Phone Number
                  </label>
                  <div className="relative">
                    <Mail className="h-4 w-4 text-white/40 absolute left-3.5 top-3" />
                    <input
                      id="login-username"
                      name="username"
                      type="text"
                      autoComplete="username"
                      required
                      value={loginIdentifier}
                      onChange={(e) => setLoginIdentifier(e.target.value)}
                      placeholder="ada@example.com or 08031234567"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[#9ee04a]"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-mono font-bold text-white">
                      Password
                    </label>
                    <Link
                      href="/forgot-password"
                      className="text-xs font-mono text-[#9ee04a] hover:text-[#b2ee62]"
                    >
                      Forgot password?
                    </Link>
                  </div>
                  <div className="relative">
                    <Lock className="h-4 w-4 text-white/40 absolute left-3.5 top-3" />
                    <input
                      id="login-password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[#9ee04a]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 top-2.5 text-white/50 hover:text-white"
                      aria-label="Toggle password visibility"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 text-xs font-mono">
                  <label className="inline-flex items-center gap-2 text-white/70">
                    <input
                      type="checkbox"
                      checked={rememberIdentifier}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setRememberIdentifier(checked);
                        if (!checked) {
                          clearRememberedIdentifier();
                          setHasRememberedId(false);
                        }
                      }}
                      className="h-4 w-4 accent-[#9ee04a]"
                    />
                    <span>Remember my email/phone</span>
                  </label>
                  {hasRememberedId && (
                    <button
                      type="button"
                      onClick={() => {
                        clearRememberedIdentifier();
                        setHasRememberedId(false);
                        setLoginIdentifier("");
                        setRememberIdentifier(true);
                      }}
                      className="text-white/50 hover:text-[#9ee04a] underline"
                    >
                      Clear
                    </button>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] disabled:opacity-60 text-black text-xs font-mono font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors"
                >
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <span>Log In</span>}
                </button>
              </form>
            ) : !otpSent ? (
              <form method="post" onSubmit={handleRequestLoginOtp} className="space-y-4">
                <div>
                  <label className="block text-xs font-mono font-bold text-white mb-1.5">
                    Email or Nigerian Phone Number
                  </label>
                  <div className="relative">
                    <Mail className="h-4 w-4 text-white/40 absolute left-3.5 top-3" />
                    <input
                      id="otp-login-username"
                      name="username"
                      type="text"
                      autoComplete="username"
                      required
                      value={loginIdentifier}
                      onChange={(e) => setLoginIdentifier(e.target.value)}
                      placeholder="ada@example.com or 08031234567"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[#9ee04a]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] disabled:opacity-60 text-black text-xs font-mono font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors"
                >
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <span>Send One-Time Code</span>}
                </button>
              </form>
            ) : (
              <form method="post" onSubmit={handleVerifyLoginOtp} className="space-y-4">
                <div>
                  <label className="block text-xs font-mono font-bold text-white mb-1.5">
                    Enter 6-Digit Sign-In Code
                  </label>
                  <div className="relative">
                    <KeyRound className="h-4 w-4 text-white/40 absolute left-3.5 top-3" />
                    <input
                      id="login-one-time-code"
                      name="one-time-code"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      required
                      value={loginOtp}
                      onChange={(e) => setLoginOtp(e.target.value.replace(/\D/g, ""))}
                      placeholder="123456"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-white/15 bg-[#161616] text-sm font-mono tracking-widest text-white placeholder:text-white/35 focus:outline-none focus:border-[#9ee04a]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] disabled:opacity-60 text-black text-xs font-mono font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors"
                >
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <span>Verify &amp; Log In</span>}
                </button>
              </form>
            )}
          </div>
        )}

        <div className="flex items-center justify-center gap-2 text-[11px] font-mono text-white/50">
          <ShieldCheck className="h-4 w-4 text-[#9ee04a]" />
          <span>Connected to Slotty Live API • NDPA 2023 Protected</span>
        </div>
      </div>
    </div>
  );
}

export default function AuthPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[85vh] bg-[#070707] text-white flex items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-[#9ee04a]" />
        </div>
      }
    >
      <AuthPageContent />
    </Suspense>
  );
}