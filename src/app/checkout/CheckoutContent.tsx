"use client";

import { useState, useEffect } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useAuth } from "@/components/shared/AuthProvider";
import { SlottyEvent, MOCK_EVENTS } from "@/lib/eventsStore";
import { formatCurrency } from "@/lib/utils";

export default function CheckoutContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const eventSlug = searchParams.get("event") || "detty-december-wave-lagos";
  const { user } = useAuth();

  const [event, setEvent] = useState<SlottyEvent | null>(null);

  useEffect(() => {
    const found = MOCK_EVENTS.find((e) => e.slug === eventSlug) || MOCK_EVENTS[0];
    setEvent(found);
  }, [eventSlug]);

  if (!event) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
        <p className="font-mono text-xs text-stone-400">Loading event details...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white p-6 max-w-4xl mx-auto space-y-6">
      <div className="border-b border-stone-800 pb-4">
        <h1 className="text-2xl font-bold font-serif">{event.title}</h1>
        <p className="text-xs font-mono text-emerald-400">{event.venueName} • {event.city}</p>
      </div>

      <div className="bg-stone-900 border border-stone-800 p-6 rounded-2xl space-y-4">
        <h2 className="text-lg font-bold font-serif">Order Summary</h2>
        <div className="flex justify-between text-sm font-mono border-b border-stone-800 pb-2">
          <span>Attendee</span>
          <span>{user?.fullName || "Guest Attendee"}</span>
        </div>
        <div className="flex justify-between text-sm font-mono border-b border-stone-800 pb-2">
          <span>Platform Fee (0.5% + ₦50)</span>
          <span>{formatCurrency(100)}</span>
        </div>
        <button
          type="button"
          onClick={() => router.push(`/tickets`)}
          className="w-full py-3 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-mono font-bold text-xs uppercase rounded-xl transition-all"
        >
          Complete Order with Paystack
        </button>
      </div>
    </div>
  );
}