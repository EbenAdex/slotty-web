"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  KeyRound,
  Mail,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
} from "lucide-react";
import {
  requestPasswordResetCode,
  resetPasswordWithCode,
} from "@/lib/slotty-auth-security";
import { ApiError } from "@/lib/api-client";
import {
  getRememberedIdentifier,
  saveRememberedIdentifier,
} from "@/lib/remember-login";

export default function ForgotPasswordPage() {
  const [step, setStep] = useState<"request" | "confirm" | "done">("request");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const remembered = getRememberedIdentifier();
    if (remembered) setEmail(remembered);
  }, []);

  const handleRequestCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setError(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      const res = await requestPasswordResetCode(email);
      setInfoMsg(
        res?.message ||
          "If an account exists for that email, a reset code has been dispatched."
      );
      setStep("confirm");
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not send reset code."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || newPassword.length < 8) {
      setError("Enter the verification code and a password of at least 8 characters.");
      return;
    }
    setError(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      await resetPasswordWithCode({
        email,
        code,
        newPassword,
      });
      if (email.includes("@")) saveRememberedIdentifier(email);
      setStep("done");
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Password reset failed. Check your code."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#070707] text-white flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#0f0f0f] p-7 space-y-5">
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 text-xs font-mono text-white/60 hover:text-[#9ee04a]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Sign In</span>
        </Link>

        <div className="space-y-1.5">
          <div className="h-10 w-10 rounded-xl border border-[#9ee04a]/40 bg-[#9ee04a]/15 flex items-center justify-center text-[#9ee04a]">
            <KeyRound className="h-5 w-5" />
          </div>
          <h1 className="text-2xl font-black tracking-tight pt-1">Reset Password</h1>
          <p className="text-xs text-white/65">
            {step === "request"
              ? "Enter your account email to receive a one-time password recovery code."
              : step === "confirm"
              ? `Enter the recovery code sent to ${email} and choose a new password.`
              : "Your password has been updated. You can now sign in with your new credentials."}
          </p>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-mono text-rose-300 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {infoMsg && step !== "done" && (
          <div className="rounded-xl border border-[#9ee04a]/40 bg-[#9ee04a]/10 p-3 text-xs font-mono text-[#9ee04a] flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{infoMsg}</span>
          </div>
        )}

        {step === "request" && (
          <form method="post" onSubmit={handleRequestCode} className="space-y-4">
            <div>
              <label className="block text-xs font-mono text-white/75 mb-1">
                Account Email *
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="reset-email"
                  name="username"
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-white/15 bg-[#171717] pl-10 pr-3.5 py-2.5 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] py-2.5 text-xs font-mono font-extrabold uppercase text-black"
            >
              {submitting ? "Sending Code..." : "Send Reset Code"}
            </button>
          </form>
        )}

        {step === "confirm" && (
          <form method="post" onSubmit={handleConfirmReset} className="space-y-4">
            <div>
              <label className="block text-xs font-mono text-white/75 mb-1">
                Recovery Code *
              </label>
              <input
                id="reset-one-time-code"
                name="one-time-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Enter 6-digit code"
                className="w-full rounded-xl border border-white/15 bg-[#171717] px-3.5 py-2.5 text-sm font-mono tracking-widest text-white focus:border-[#9ee04a] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-mono text-white/75 mb-1">
                New Password (min. 8 characters) *
              </label>
              <div className="relative">
                <input
                  id="reset-new-password"
                  name="new-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-white/15 bg-[#171717] pl-3.5 pr-10 py-2.5 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-white/50 hover:text-white"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setStep("request");
                  setError(null);
                  setInfoMsg(null);
                }}
                className="rounded-xl border border-white/15 px-3.5 py-2.5 text-xs font-mono uppercase text-white/70"
              >
                Resend
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] py-2.5 text-xs font-mono font-extrabold uppercase text-black"
              >
                {submitting ? "Updating..." : "Set New Password"}
              </button>
            </div>
          </form>
        )}

        {step === "done" && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#9ee04a]/40 bg-[#9ee04a]/10 p-3.5 text-xs font-mono text-[#9ee04a] flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Password reset complete.</span>
            </div>
            <Link
              href="/login"
              className="block w-full text-center rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] py-2.5 text-xs font-mono font-extrabold uppercase text-black"
            >
              Continue to Sign In
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}