"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import {
  QrCode,
  Download,
  CalendarPlus,
  MapPin,
  Calendar,
  Loader2,
  X,
  ShieldCheck,
  Ticket,
} from "lucide-react";
import { API_BASE_URL, apiRequest, getStoredTokens } from "@/lib/api-client";
import { useAuth } from "@/components/shared/AuthProvider";
import { TicketDetailDto, TicketDto, formatNairaFromMinor } from "@/types/api";

export default function MyTicketsPage() {
  const { user, isLoading: authLoading } = useAuth();
  const [tickets, setTickets] = useState<TicketDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTicket, setActiveTicket] = useState<TicketDetailDto | null>(null);
  const [loadingQr, setLoadingQr] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setTickets([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    apiRequest<TicketDto[]>("/api/v1/tickets")
      .then((list) => setTickets(Array.isArray(list) ? list : []))
      .catch(() => setTickets([]))
      .finally(() => setLoading(false));
  }, [user, authLoading]);

  const handleOpenQr = async (ticketId: string) => {
    setLoadingQr(true);
    try {
      const detail = await apiRequest<TicketDetailDto>(
        `/api/v1/tickets/${encodeURIComponent(ticketId)}`
      );
      setActiveTicket(detail);
    } finally {
      setLoadingQr(false);
    }
  };

  const handleAuthenticatedDownload = async (ticketId: string, kind: "pdf" | "calendar.ics") => {
    const { accessToken } = getStoredTokens();
    const res = await fetch(`${API_BASE_URL}/api/v1/tickets/${encodeURIComponent(ticketId)}/${kind}`, {
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = kind === "pdf" ? `slotty-ticket-${ticketId}.pdf` : `slotty-event-${ticketId}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-[#070707] text-white py-10 px-4">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="border-b border-white/10 pb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-mono uppercase tracking-widest text-[#9ee04a]">
              Cryptographic Entry Wallet
            </p>
            <h1 className="text-3xl font-black tracking-tight mt-1">My Tickets</h1>
          </div>

          <Link
            href="/events"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#9ee04a] text-black text-xs font-mono font-extrabold uppercase"
          >
            <Ticket className="h-4 w-4" />
            <span>Browse More Events</span>
          </Link>
        </div>

        {!user && !authLoading ? (
          <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-10 text-center space-y-4">
            <p className="text-base font-bold">Sign in to access your QR ticket passes</p>
            <Link
              href="/login"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#9ee04a] text-black text-xs font-mono font-extrabold uppercase"
            >
              Sign In / Verify Email
            </Link>
          </div>
        ) : loading ? (
          <div className="py-16 flex items-center justify-center gap-2 font-mono text-xs text-white/60">
            <Loader2 className="h-5 w-5 animate-spin text-[#9ee04a]" />
            <span>Loading your QR passes...</span>
          </div>
        ) : tickets.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-[#0f0f0f] p-10 text-center space-y-3">
            <p className="text-lg font-bold">No tickets issued yet</p>
            <p className="text-xs text-white/60">
              Tickets you reserve or purchase will appear here with instant gate QR codes.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {tickets.map((t) => (
              <div
                key={t.id}
                className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 flex flex-col justify-between gap-5"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono font-bold text-[#9ee04a]">#{t.id}</span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase ${
                        t.status === "VALID"
                          ? "bg-[#9ee04a]/20 text-[#9ee04a]"
                          : "bg-white/10 text-white/60"
                      }`}
                    >
                      {t.status}
                    </span>
                  </div>

                  <h2 className="text-lg font-extrabold text-white">{t.event.title}</h2>

                  <div className="text-xs text-white/70 space-y-1">
                    <p className="font-mono text-white">
                      {t.ticketTypeName} • {formatNairaFromMinor(t.unitPriceMinor)}
                    </p>
                    <p className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-[#9ee04a]" />
                      <span>
                        {new Date(t.event.startAt).toLocaleString("en-NG", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </span>
                    </p>
                    <p className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-[#9ee04a]" />
                      <span>
                        {t.event.isVirtual
                          ? "Virtual Event"
                          : [t.event.venueName, t.event.city].filter(Boolean).join(", ")}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-white/10">
                  <button
                    type="button"
                    disabled={loadingQr}
                    onClick={() => handleOpenQr(t.id)}
                    className="flex-1 py-2.5 px-3 rounded-xl bg-[#9ee04a] hover:bg-[#b2ee62] text-black text-xs font-mono font-extrabold uppercase flex items-center justify-center gap-1.5"
                  >
                    <QrCode className="h-4 w-4" />
                    <span>Show Gate QR</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleAuthenticatedDownload(t.id, "pdf")}
                    title="Download PDF Ticket"
                    className="p-2.5 rounded-xl border border-white/15 bg-white/5 hover:border-[#9ee04a] text-white"
                  >
                    <Download className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleAuthenticatedDownload(t.id, "calendar.ics")}
                    title="Add to Calendar"
                    className="p-2.5 rounded-xl border border-white/15 bg-white/5 hover:border-[#9ee04a] text-white"
                  >
                    <CalendarPlus className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Signed QR Pass Modal */}
      {activeTicket && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-[#0f0f0f] border border-[#9ee04a]/50 text-white rounded-2xl max-w-sm w-full p-6 space-y-5 relative">
            <button
              type="button"
              aria-label="Close QR pass"
              onClick={() => setActiveTicket(null)}
              className="absolute right-4 top-4 p-1.5 rounded-lg text-white/60 hover:bg-white/10"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="space-y-1">
              <p className="text-[11px] font-mono uppercase text-[#9ee04a]">
                {activeTicket.ticketTypeName}
              </p>
              <h2 className="text-lg font-extrabold">{activeTicket.event.title}</h2>
              <p className="text-xs font-mono text-white/60">Holder: {activeTicket.holderName}</p>
            </div>

            <div className="bg-white p-4 rounded-2xl flex items-center justify-center">
              <img
                src={activeTicket.qrImageDataUrl}
                alt={`QR code for ${activeTicket.id}`}
                className="w-56 h-56 object-contain"
              />
            </div>

            <div className="p-3 rounded-xl bg-black/60 border border-white/10 text-center space-y-1">
              <p className="text-[10px] font-mono uppercase text-white/50">Signed QR Payload</p>
              <p className="text-xs font-mono text-[#9ee04a] break-all select-all">
                {activeTicket.qrPayload}
              </p>
            </div>

            <div className="flex items-center justify-center gap-2 text-[11px] font-mono text-white/50">
              <ShieldCheck className="h-4 w-4 text-[#9ee04a]" />
              <span>Single-Entry Anti-Passback Token</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}