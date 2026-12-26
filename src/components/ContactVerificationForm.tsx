"use client";

import { useEffect, useState } from "react";
import {
  confirmContactVerification,
  ContactKind,
  formatContactValue,
  requestContactVerification,
  UserProfile,
} from "@/lib/api/contactVerification";

interface Props {
  kind: ContactKind;
  initialValue?: string | null;
  accessToken: string;
  onVerified: (user: UserProfile) => void;
}

function getErrorDetails(err: unknown): { status?: number; message?: string } {
  if (typeof err !== "object" || err === null) {
    return { message: typeof err === "string" ? err : undefined };
  }

  const message =
    "message" in err && typeof err.message === "string"
      ? err.message
      : undefined;

  let status: number | undefined;
  if ("status" in err && typeof err.status === "number") {
    status = err.status;
  } else if ("statusCode" in err && typeof err.statusCode === "number") {
    status = err.statusCode;
  }

  return { status, message };
}

export function ContactVerificationForm({
  kind,
  initialValue,
  accessToken,
  onVerified,
}: Props) {
  const [value, setValue] = useState(initialValue ?? "");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"INPUT" | "OTP">("INPUT");
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const normalized = formatContactValue(kind, value);

  async function sendCode() {
    setError(null);

    if (kind === "PHONE" && !/^\+[1-9]\d{7,14}$/.test(normalized)) {
      setError("Enter a valid phone number (e.g. 08031234567 or +2348031234567).");
      return;
    }

    setLoading(true);
    try {
      await requestContactVerification(accessToken, kind, value);
      setStep("OTP");
      setCooldown(60);
    } catch (err: unknown) {
      const { status, message } = getErrorDetails(err);
      if (status === 409) {
        setError(
          `That ${kind.toLowerCase()} is already linked to another Slotty account.`
        );
      } else {
        setError(message || "Could not send verification code.");
      }
    } finally {
      setLoading(false);
    }
  }

  function handleSendCode(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void sendCode();
  }

  async function handleConfirm(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const updatedUser = await confirmContactVerification(
        accessToken,
        kind,
        value,
        code
      );
      onVerified(updatedUser);
    } catch (err: unknown) {
      const { message } = getErrorDetails(err);
      setError(message || "Invalid or expired verification code.");
    } finally {
      setLoading(false);
    }
  }

  if (step === "INPUT") {
    return (
      <form onSubmit={handleSendCode} className="space-y-3">
        <label className="block text-sm font-medium">
          {kind === "PHONE" ? "Phone number" : "Email address"}
        </label>
        <input
          type={kind === "PHONE" ? "tel" : "email"}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={kind === "PHONE" ? "08031234567" : "you@example.com"}
          required
          className="w-full rounded-lg border px-3 py-2 text-sm"
        />
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button
          type="submit"
          disabled={loading}
          className="rounded-lg bg-black px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {loading ? "Sending..." : "Send code"}
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={handleConfirm} className="space-y-3">
      <p className="text-sm text-neutral-600">
        Enter the code sent to <span className="font-medium">{normalized}</span>.
      </p>
      <input
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        placeholder="123456"
        maxLength={6}
        required
        className="w-full rounded-lg border px-3 py-2 text-sm tracking-widest"
      />
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={loading || code.trim().length < 4}
          className="rounded-lg bg-black px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {loading ? "Verifying..." : "Verify"}
        </button>
        <button
          type="button"
          disabled={cooldown > 0 || loading}
          onClick={() => void sendCode()}
          className="text-sm underline disabled:opacity-50"
        >
          {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
        </button>
        <button
          type="button"
          onClick={() => {
            setStep("INPUT");
            setCode("");
            setError(null);
          }}
          className="text-sm text-neutral-500"
        >
          Change {kind.toLowerCase()}
        </button>
      </div>
    </form>
  );
}