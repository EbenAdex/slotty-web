"use client";

import { useState, useEffect } from "react";

export function MSWProvider({ children }: { children: React.ReactNode }) {
  const useMocks =
    process.env.NODE_ENV === "development" &&
    process.env.NEXT_PUBLIC_USE_MOCKS === "true";

  const [isReady, setIsReady] = useState(!useMocks);

  useEffect(() => {
    if (!useMocks || typeof window === "undefined") {
      setIsReady(true);
      return;
    }

    import("@/mocks/browser")
      .then(({ worker }) => {
        return (worker.start as any)({
          onUnhandledRequest: "bypass",
        });
      })
      .catch((err) => console.warn("[MSW] Startup warning:", err))
      .finally(() => setIsReady(true));
  }, [useMocks]);

  if (!isReady) {
    return null;
  }

  return <>{children}</>;
}