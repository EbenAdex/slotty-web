"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Loader2 } from "lucide-react";
import { signInWithGoogleIdToken } from "@/lib/slotty-auth-security";
import {
  getDirectorCodeErrorMessage,
  isInvalidDirectorCodeError,
} from "@/lib/director-codes";
import { ApiError } from "@/lib/api-client";

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              theme?: "outline" | "filled_blue" | "filled_black";
              size?: "large" | "medium" | "small";
              width?: number;
              shape?: "rectangular" | "pill";
              text?: "signin_with" | "continue_with";
            }
          ) => void;
        };
      };
    };
  }
}

export function GoogleSignInButton({
  redirectTo = "/events",
  directorCode,
  onSuccess,
  onDirectorCodeInvalid,
}: {
  redirectTo?: string;
  directorCode?: string;
  onSuccess?: () => void;
  onDirectorCodeInvalid?: (err: unknown) => void;
}) {
  const router = useRouter();
  const buttonContainerRef = useRef<HTMLDivElement | null>(null);
  const latestPropsRef = useRef({
    redirectTo,
    directorCode,
    onSuccess,
    onDirectorCodeInvalid,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "";

  useEffect(() => {
    latestPropsRef.current = {
      redirectTo,
      directorCode,
      onSuccess,
      onDirectorCodeInvalid,
    };
  }, [redirectTo, directorCode, onSuccess, onDirectorCodeInvalid]);

  useEffect(() => {
    if (!clientId || typeof window === "undefined") return;

    let cancelled = false;

    const initGoogle = () => {
      if (cancelled || !window.google?.accounts?.id || !buttonContainerRef.current) {
        return;
      }

      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: async (response) => {
          if (!response.credential) {
            setError("Google did not return a valid ID token.");
            return;
          }
          setError(null);
          setSubmitting(true);
          try {
            await signInWithGoogleIdToken(
              response.credential,
              latestPropsRef.current.directorCode
            );
            if (latestPropsRef.current.onSuccess) {
              latestPropsRef.current.onSuccess();
            } else {
              router.push(latestPropsRef.current.redirectTo);
              router.refresh();
            }
          } catch (err) {
            if (isInvalidDirectorCodeError(err)) {
              if (latestPropsRef.current.onDirectorCodeInvalid) {
                latestPropsRef.current.onDirectorCodeInvalid(err);
              } else {
                setError(
                  getDirectorCodeErrorMessage(
                    err,
                    "That director code is no longer valid. Try another code or continue without one."
                  )
                );
              }
              return;
            }
            setError(
              err instanceof ApiError ? err.message : "Google sign-in failed."
            );
          } finally {
            setSubmitting(false);
          }
        },
      });

      buttonContainerRef.current.innerHTML = "";
      window.google.accounts.id.renderButton(buttonContainerRef.current, {
        theme: "filled_black",
        size: "large",
        shape: "rectangular",
        text: "continue_with",
        width: 320,
      });
    };

    if (window.google?.accounts?.id) {
      initGoogle();
      return () => {
        cancelled = true;
      };
    }

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existingScript) {
      existingScript.addEventListener("load", initGoogle);
      return () => {
        cancelled = true;
        existingScript.removeEventListener("load", initGoogle);
      };
    }

    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = initGoogle;
    document.head.appendChild(script);

    return () => {
      cancelled = true;
    };
  }, [clientId, router]);

  if (!clientId) return null;

  return (
    <div className="space-y-2.5">
      <div className="flex justify-center">
        {submitting ? (
          <div className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-[#151515] px-4 py-2.5 text-xs font-mono text-white/80">
            <Loader2 className="h-4 w-4 animate-spin text-[#9ee04a]" />
            <span>Signing in with Google...</span>
          </div>
        ) : (
          <div ref={buttonContainerRef} className="min-h-[42px]" />
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-mono text-rose-300 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}