"use client";

import { useState, useEffect } from "react";

let mswInitPromise: Promise<void> | null = null;

async function enableMocking() {
  if (typeof window === "undefined") return;

  if (!mswInitPromise) {
    mswInitPromise = (async () => {
      const { worker } = await import("@/mocks/browser");
      await (worker.start as any)({ onUnhandledRequest: "bypass" });
    })();
  }

  return mswInitPromise;
}

function MSWDevLoader({ children }: { children: React.ReactNode }) {
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    enableMocking().then(() => setIsReady(true));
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