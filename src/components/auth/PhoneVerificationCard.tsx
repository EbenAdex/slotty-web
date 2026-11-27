"use client";

import { useState, useEffect } from "react";
import { Phone, CheckCircle2, Loader2, ShieldCheck, Send } from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api-client";

interface UserMeDto {
  phone?: string | null;
  phoneVerified?: boolean;
  isPhoneVerified?: boolean;
}

interface PhoneVerificationCardProps {
  defaultPhone?: string;
  onVerified?: (verifiedPhone: string) => void;
}

function normalizeNigerianPhone(raw: string): string {
  const cleaned = raw.replace(/[\s()-]/g, "");
  if (cleaned.startsWith("+")) return cleaned;
  if (cleaned.startsWith("234") && cleaned.length >= 13) return `+${cleaned}`;
  if (cleaned.startsWith("0") && cleaned.length === 11) {
    return `+234${cleaned.slice(1)}`;
  }
  return cleaned;
}

export function PhoneVerificationCard({
  defaultPhone = "",
  onVerified,
}: PhoneVerificationCardProps) {
  const [phoneInput, setPhoneInput] = useState(defaultPhone);
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"INPUT" | "CODE" | "VERIFIED">("INPUT");
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiRequest<UserMeDto>("/api/v1/users/me")
      .then((me) => {
        if (!active || !me) return;
        if (me.phone) setPhoneInput(me.phone);
        if (me.phoneVerified || me.isPhoneVerified) {
          setStep("VERIFIED");
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingProfile(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const normalized = normalizeNigerianPhone(phoneInput.trim());
    if (!normalized || normalized.length < 10) {
      setErrorMsg("Enter a valid Nigerian phone number (e.g. 08031234567 or +2348031234567).");
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest("/api/v1/auth/contact/request", {
        method: "POST",
        body: {
          kind: "PHONE",
          value: normalized,
        },
      });
      setPhoneInput(normalized);
      setStep("CODE");
      setInfoMsg(`Verification code sent to ${normalized}.`);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : "Could not send phone verification code."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const normalized = normalizeNigerianPhone(phoneInput.trim());
    if (!code.trim()) {
      setErrorMsg("Enter the 6-digit SMS verification code.");
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest("/api/v1/auth/contact/confirm", {
        method: "POST",
        body: {
          kind: "PHONE",
          value: normalized,
          code: code.trim(),
        },
      });
      setStep("VERIFIED");
      setInfoMsg("Phone number verified. Host onboarding is now unlocked.");
      onVerified?.(normalized);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : "Invalid or expired verification code."
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingProfile) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-5 flex items-center gap-2 text-xs font-mono text-white/60">
        <Loader2 className="h-4 w-4 animate-spin text-[#9ee04a]" />
        <span>Checking phone verification status...</span>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-6 text-white space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#9ee04a] font-bold">
            <Phone className="h-4 w-4" />
            <span>Phone Verification (Host Requirement)</span>
          </div>
          <p className="text-xs text-white/70">
            Verify a Nigerian mobile number via SMS OTP to activate Host Vibe Check and publish
            events.
          </p>
        </div>

        {step === "VERIFIED" && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#9ee04a]/50 bg-[#9ee04a]/15 px-3 py-1 text-[11px] font-mono font-bold text-[#9ee04a] shrink-0">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>VERIFIED</span>
          </span>
        )}
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-mono text-rose-300">
          {errorMsg}
        </div>
      )}

      {infoMsg && (
        <div className="rounded-xl border border-[#9ee04a]/40 bg-[#9ee04a]/10 p-3 text-xs font-mono text-[#9ee04a]">
          {infoMsg}
        </div>
      )}

      {step === "VERIFIED" ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-xs font-mono">
          <span className="text-white/80">
            Verified Number: <strong className="text-white">{phoneInput}</strong>
          </span>
          <button
            type="button"
            onClick={() => {
              setCode("");
              setStep("INPUT");
              setInfoMsg(null);
            }}
            className="text-[#9ee04a] hover:underline font-bold"
          >
            Change Number
          </button>
        </div>
      ) : step === "INPUT" ? (
        <form onSubmit={handleRequestOtp} className="flex flex-col sm:flex-row gap-3">
          <input
            type="tel"
            required
            value={phoneInput}
            onChange={(e) => setPhoneInput(e.target.value)}
            placeholder="08031234567 or +2348031234567"
            className="flex-1 rounded-xl border border-white/15 bg-[#161616] px-4 py-2.5 text-sm font-mono text-white placeholder:text-white/40 focus:border-[#9ee04a] focus:outline-none"
          />
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] disabled:opacity-50 px-5 py-2.5 text-xs font-mono font-extrabold uppercase tracking-wider text-black transition-colors"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            <span>{submitting ? "Sending..." : "Send SMS Code"}</span>
          </button>
        </form>
      ) : (
        <form onSubmit={handleConfirmOtp} className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              inputMode="numeric"
              required
              maxLength={8}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Enter 6-digit OTP"
              className="flex-1 rounded-xl border border-white/15 bg-[#161616] px-4 py-2.5 text-sm font-mono tracking-widest text-white placeholder:text-white/40 focus:border-[#9ee04a] focus:outline-none"
            />
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] disabled:opacity-50 px-5 py-2.5 text-xs font-mono font-extrabold uppercase tracking-wider text-black transition-colors"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ShieldCheck className="h-4 w-4" />
              )}
              <span>{submitting ? "Verifying..." : "Confirm Code"}</span>
            </button>
          </div>
          <div className="flex items-center justify-between text-[11px] font-mono text-white/50">
            <span>Sent to {phoneInput}</span>
            <button
              type="button"
              onClick={() => {
                setStep("INPUT");
                setErrorMsg(null);
              }}
              className="text-[#9ee04a] hover:underline"
            >
              Edit phone number
            </button>
          </div>
        </form>
      )}
    </div>
  );
}