"use client";

import { useState, useEffect } from "react";

let mswInitPromise: Promise<void> | null = null;

async function enableMocking() {
  if (typeof window === "undefined") return;

  if (!mswInitPromise) {
    mswInitPromise = (async () => {
      try {
        const { worker } = await import("@/mocks/browser");
        await (worker.start as any)({
          onUnhandledRequest(req: any, print: any) {
            const url = new URL(req.url);
            // Ignore Next.js internals, HMR, and external images
            if (
              url.pathname.startsWith("/_next") ||
              url.hostname.includes("unsplash.com") ||
              url.protocol === "ws:" ||
              url.protocol === "wss:"
            ) {
              return;
            }
            if (url.pathname.startsWith("/api") && print) {
              print.warning();
            }
          },
        });
      } catch (err) {
        console.warn("[MSW] Initialization warning:", err);
      }
    })();
  }

  return mswInitPromise;
}

function MSWDevLoader({ children }: { children: React.ReactNode }) {
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    enableMocking().finally(() => setIsReady(true));
  }, []);

  if (!isReady) {
    return null;
  }

  return <>{children}</>;
}

export function MSWProvider({ children }: { children: React.ReactNode }) {
  if (process.env.NODE_ENV !== "development") {
    return <>{children}</>;
  }

  return <MSWDevLoader>{children}</MSWDevLoader>;
}