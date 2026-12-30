"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") {
      console.error("[Global error]", error);
    }
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#0a0a0a",
          color: "#ffffff",
          fontFamily: "system-ui, -apple-system, sans-serif",
          padding: "1rem",
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: "420px",
            border: "1px solid rgba(255,255,255,0.12)",
            backgroundColor: "#111111",
            borderRadius: "16px",
            padding: "24px",
            textAlign: "center",
          }}
        >
          <h2 style={{ margin: 0, fontSize: "20px", fontWeight: 700 }}>
            Something went wrong
          </h2>
          <p style={{ marginTop: "8px", fontSize: "14px", color: "rgba(255,255,255,0.7)" }}>
            The app ran into an unexpected error. Please try reloading.
          </p>
          <div style={{ marginTop: "20px", display: "flex", gap: "12px", justifyContent: "center" }}>
            <button
              type="button"
              onClick={reset}
              style={{
                backgroundColor: "#9ee04a",
                color: "#000000",
                border: "none",
                borderRadius: "8px",
                padding: "10px 16px",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Try Again
            </button>
            <Link
              href="/"
              style={{
                color: "#ffffff",
                border: "1px solid rgba(255,255,255,0.2)",
                borderRadius: "8px",
                padding: "10px 16px",
                fontWeight: 600,
                textDecoration: "none",
              }}
            >
              Go Home
            </Link>
          </div>
        </div>
      </body>
    </html>
  );
}