import Image from "next/image";
import { Calendar, MapPin, QrCode } from "lucide-react";
import { DigitalTicket } from "@/types";
import { formatDate } from "@/lib/utils";

interface TicketCardProps {
  ticket: DigitalTicket;
  onSelect: (ticket: DigitalTicket) => void;
}

export function TicketCard({ ticket, onSelect }: TicketCardProps) {
  const isUsed = ticket.status === "USED";

  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm hover:shadow-md transition-all flex flex-col sm:flex-row">
      <div className="relative aspect-[16/9] sm:w-48 bg-slate-100 flex-shrink-0">
        <Image
          src={ticket.eventBanner}
          alt={ticket.eventTitle}
          fill
          className="object-cover"
          sizes="(max-width: 640px) 100vw, 192px"
        />
        <div className="absolute top-3 left-3 bg-slate-900/80 backdrop-blur-md text-white text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-md">
          {ticket.tierName}
        </div>
      </div>

      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-bold text-slate-400">
              {ticket.orderReference}
            </span>
            <span
              className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                isUsed ? "bg-slate-100 text-slate-500" : "bg-emerald-50 text-emerald-700"
              }`}
            >
              {ticket.status}
            </span>
          </div>

          <h3 className="font-bold text-slate-900 text-base line-clamp-1">{ticket.eventTitle}</h3>

          <div className="space-y-1 text-xs text-slate-600">
            <div className="flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-slate-400 flex-shrink-0" />
              <span>{formatDate(ticket.startDate)}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-slate-400 flex-shrink-0" />
              <span className="truncate">{ticket.venue}</span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onSelect(ticket)}
          className="inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 px-4 rounded-xl text-xs transition-colors"
        >
          <QrCode className="h-4 w-4" />
          <span>View Ticket QR Pass</span>
        </button>
      </div>
    </div>
  );
}