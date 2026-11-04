"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Mail, KeyRound, Loader2, AlertCircle, ArrowLeft } from "lucide-react";
import {
  requestOtpSchema,
  verifyOtpSchema,
  RequestOtpInput,
  VerifyOtpInput,
} from "@/lib/validators/auth";
import { useAuth } from "@/components/shared/AuthProvider";

export function LoginForm() {
  const router = useRouter();
  const { login } = useAuth();

  const [step, setStep] = useState<"REQUEST" | "VERIFY">("REQUEST");
  const [identifier, setIdentifier] = useState("");
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Step 1 Form
  const requestForm = useForm<RequestOtpInput>({
    resolver: zodResolver(requestOtpSchema),
    defaultValues: { identifier: "" },
  });

  // Step 2 Form
  const verifyForm = useForm<VerifyOtpInput>({
    resolver: zodResolver(verifyOtpSchema),
    defaultValues: { code: "" },
  });

 // Inside LoginForm.tsx

const handleRequestOtp = async (data: RequestOtpInput) => {
  setServerError(null);
  setIsSubmitting(true);

  try {
    const response = await fetch("/api/v1/auth/request-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });

    const contentType = response.headers.get("content-type");
    if (!contentType || !contentType.includes("application/json")) {
      throw new Error("Received an unexpected non-JSON response from server.");
    }

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.message || "Failed to send verification code.");
    }

    setIdentifier(data.identifier);
    setStep("VERIFY");
  } catch (err) {
    setServerError(err instanceof Error ? err.message : "Something went wrong.");
  } finally {
    setIsSubmitting(false);
  }
};

const handleVerifyOtp = async (data: VerifyOtpInput) => {
  setServerError(null);
  setIsSubmitting(true);

  try {
    const response = await fetch("/api/v1/auth/verify-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier, code: data.code }),
    });

    const contentType = response.headers.get("content-type");
    if (!contentType || !contentType.includes("application/json")) {
      throw new Error("Received an unexpected non-JSON response from server.");
    }

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.message || "Invalid or expired verification code.");
    }

    login(result.data.user, result.data.token);
    router.push("/tickets");
  } catch (err) {
    setServerError(err instanceof Error ? err.message : "Verification failed.");
  } finally {
    setIsSubmitting(false);
  }
};

  return (
    <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-sm space-y-6">
      {serverError && (
        <div className="rounded-lg bg-red-50 border border-red-200 p-3.5 text-xs text-red-700 flex items-center gap-2.5">
          <AlertCircle className="h-4 w-4 flex-shrink-0 text-red-500" />
          <span>{serverError}</span>
        </div>
      )}

      {step === "REQUEST" ? (
        <form onSubmit={requestForm.handleSubmit(handleRequestOtp)} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">Email or Phone Number</label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="e.g. alex@example.com or +2348012345678"
                {...requestForm.register("identifier")}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-transparent placeholder:text-slate-400"
              />
            </div>
            {requestForm.formState.errors.identifier && (
              <p className="text-xs text-red-600">
                {requestForm.formState.errors.identifier.message}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 px-4 rounded-xl text-sm transition-colors disabled:opacity-50"
          >
            {isSubmitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <span>Send Verification Code</span>
            )}
          </button>
        </form>
      ) : (
        <form onSubmit={verifyForm.handleSubmit(handleVerifyOtp)} className="space-y-4">
          <button
            type="button"
            onClick={() => {
              setStep("REQUEST");
              setServerError(null);
            }}
            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:text-emerald-700 mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Change {identifier}</span>
          </button>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">Enter 6-Digit Code</label>
            <p className="text-xs text-slate-500">
              We sent a code to <span className="font-semibold text-slate-800">{identifier}</span>. (Use <code className="bg-slate-100 px-1 py-0.5 rounded text-emerald-700 font-mono">123456</code> for testing)
            </p>

            <div className="relative">
              <KeyRound className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                maxLength={6}
                placeholder="123456"
                {...verifyForm.register("code")}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm tracking-widest font-mono focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-transparent"
              />
            </div>
            {verifyForm.formState.errors.code && (
              <p className="text-xs text-red-600">
                {verifyForm.formState.errors.code.message}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 px-4 rounded-xl text-sm transition-colors disabled:opacity-50"
          >
            {isSubmitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <span>Verify & Continue</span>
            )}
          </button>
        </form>
      )}
    </div>
  );
}