"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Route error:", error);
  }, [error]);

  return (
    <div className="min-h-[60vh] bg-[#070707] text-white flex flex-col items-center justify-center gap-4 px-4 text-center">
      <p className="text-xs font-mono uppercase tracking-widest text-rose-400">
        Something went wrong
      </p>
      <h1 className="text-2xl font-black tracking-tight">Could not load this page</h1>
      <p className="text-xs font-mono text-white/55 max-w-md">
        {error.message || "Please try again or head back to live events."}
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] px-5 py-2.5 text-xs font-mono font-extrabold uppercase text-black"
        >
          Try Again
        </button>
        <Link
          href="/"
          className="rounded-xl border border-white/15 bg-white/5 hover:border-[#9ee04a] px-5 py-2.5 text-xs font-mono font-bold uppercase text-white"
        >
          Go Home
        </Link>
      </div>
    </div>
  );
}