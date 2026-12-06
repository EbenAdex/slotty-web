"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { getStoredTokens } from "@/lib/api-client";
import {
  getMyConsents,
  recordConsentDecision,
  recordAnonymousPageview,
} from "@/lib/slotty-discovery";

const CONSENT_STORAGE_KEY = "slotty_cookie_consent_v1";

export function TelemetryAndConsent() {
  const pathname = usePathname();
  const [showBanner, setShowBanner] = useState(false);

  // Anonymous pageview telemetry
  useEffect(() => {
    if (!pathname) return;
    recordAnonymousPageview({
      path: pathname,
      referrer: typeof document !== "undefined" ? document.referrer || undefined : undefined,
    }).catch(() => {});
  }, [pathname]);

  // Check local + server consent history
  useEffect(() => {
    const saved = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (saved) return;

    const { accessToken } = getStoredTokens();
    if (!accessToken) {
      setShowBanner(true);
      return;
    }

    getMyConsents()
      .then((records) => {
        if (records.length > 0) {
          window.localStorage.setItem(CONSENT_STORAGE_KEY, "synced");
        } else {
          setShowBanner(true);
        }
      })
      .catch(() => {
        setShowBanner(true);
      });
  }, []);

  const handleDecision = async (granted: boolean) => {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, granted ? "accepted" : "essential");
    setShowBanner(false);

    const { accessToken } = getStoredTokens();
    if (accessToken) {
      await Promise.all([
        recordConsentDecision({ category: "essential", granted: true, version: "v1" }),
        recordConsentDecision({ category: "analytics", granted, version: "v1" }),
      ]).catch(() => {});
    }
  };

  if (!showBanner) return null;

  return (
    <div className="fixed bottom-4 left-4 right-4 z-40 mx-auto max-w-3xl rounded-2xl border border-white/20 bg-[#111111]/95 backdrop-blur-md p-4 sm:p-5 shadow-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
      <div className="space-y-1">
        <p className="text-xs font-mono uppercase tracking-wider text-[#9ee04a]">
          NDPR Privacy & Telemetry Consent
        </p>
        <p className="text-xs text-white/75">
          Slotty uses essential session storage for cryptographic passes and optional
          analytics to improve event discovery.
        </p>
      </div>
      <div className="flex shrink-0 gap-2">
        <button
          type="button"
          onClick={() => handleDecision(false)}
          className="rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-mono font-bold uppercase text-white/80 hover:text-white"
        >
          Essential Only
        </button>
        <button
          type="button"
          onClick={() => handleDecision(true)}
          className="rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] px-4 py-2 text-xs font-mono font-extrabold uppercase text-black"
        >
          Accept All
        </button>
      </div>
    </div>
  );
}