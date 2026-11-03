"use client";

import { useEffect, useState } from "react";

export function MSWProvider({ children }: { children: React.ReactNode }) {
  const [isReady, setIsReady] = useState(() => {
    // If not in development or mocks are disabled, start as ready immediately
    return (
      process.env.NODE_ENV !== "development" ||
      process.env.NEXT_PUBLIC_ENABLE_API_MOCKS !== "true"
    );
  });

  useEffect(() => {
    if (!isReady && typeof window !== "undefined") {
      import("@/mocks/browser").then(({ worker }) => {
        worker.start().then(() => {
          setIsReady(true);
        });
      });
    }
  }, [isReady]);

  if (!isReady) return null;

  return <>{children}</>;
}