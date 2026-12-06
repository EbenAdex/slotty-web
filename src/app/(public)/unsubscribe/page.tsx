"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { MailX, CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import { unsubscribeHostNotifications } from "@/lib/slotty-discovery";
import { ApiError } from "@/lib/api-client";

function UnsubscribeContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || undefined;
  const hostId = searchParams.get("hostId") || undefined;
  const [email, setEmail] = useState(searchParams.get("email") || "");

  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleUnsubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await unsubscribeHostNotifications({
        token,
        hostId,
        email: email.trim() || undefined,
      });
      setDone(true);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Could not process unsubscribe request."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#070707] text-white flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#0f0f0f] p-7 space-y-5">
        <div className="space-y-2 text-center">
          <MailX className="h-10 w-10 text-[#9ee04a] mx-auto" />
          <h1 className="text-xl font-black">Manage Organizer Broadcasts</h1>
          <p className="text-xs text-white/65">
            Opt out of marketing announcements from this event organizer while still
            receiving your essential QR ticket passes.
          </p>
        </div>

        {done ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#9ee04a]/40 bg-[#9ee04a]/10 p-3.5 text-xs font-mono text-[#9ee04a] flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>You have been unsubscribed from this organizer&apos;s broadcasts.</span>
            </div>
            <Link
              href="/events"
              className="block w-full text-center rounded-xl bg-[#9ee04a] py-2.5 text-xs font-mono font-extrabold uppercase text-black"
            >
              Back to Slotty
            </Link>
          </div>
        ) : (
          <form onSubmit={handleUnsubscribe} className="space-y-4">
            {error && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-mono text-rose-300 flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {!token && (
              <div>
                <label className="block text-xs font-mono text-white/75 mb-1">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-white/15 bg-[#181818] p-3 text-sm text-white focus:border-[#9ee04a] focus:outline-none"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] py-2.5 text-xs font-mono font-extrabold uppercase text-black"
            >
              {submitting ? "Updating Preferences..." : "Confirm Unsubscribe"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default function UnsubscribePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#070707] text-white flex items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-[#9ee04a]" />
        </div>
      }
    >
      <UnsubscribeContent />
    </Suspense>
  );
}