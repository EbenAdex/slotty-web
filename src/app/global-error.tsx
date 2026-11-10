"use client";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body>
        <main className="flex min-h-screen items-center justify-center p-6 text-center">
          <div className="space-y-4">
            <h1 className="text-2xl font-bold">Something went wrong</h1>
            <p>Please try again.</p>
            <button
              type="button"
              onClick={reset}
              className="rounded-lg bg-emerald-600 px-4 py-2 font-semibold text-white"
            >
              Try again
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
