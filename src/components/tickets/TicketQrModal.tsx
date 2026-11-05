"use client";

import { QRCodeSVG } from "qrcode.react";
import { X, Calendar, MapPin, Download, CheckCircle2, ShieldCheck } from "lucide-react";
import { DigitalTicket } from "@/types";
import { formatDate } from "@/lib/utils";

interface TicketQrModalProps {
  ticket: DigitalTicket | null;
  onClose: () => void;
}

export function TicketQrModal({ ticket, onClose }: TicketQrModalProps) {
  if (!ticket) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
      <div className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-100 space-y-0">
        {/* Header Bar */}
        <div className="bg-slate-900 text-white p-5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
            <span className="font-bold text-sm tracking-tight">Slotty Verified Entry Pass</span>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-full text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Pass Body */}
        <div className="p-6 space-y-6 text-center">
          <div>
            <span className="inline-block bg-emerald-50 text-emerald-700 text-[10px] font-bold uppercase tracking-wider px-3 py-1 rounded-full border border-emerald-200 mb-2">
              {ticket.tierName}
            </span>
            <h3 className="font-extrabold text-slate-900 text-lg leading-snug">
              {ticket.eventTitle}
            </h3>
          </div>

          {/* QR Code Container */}
          <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200 inline-block shadow-inner">
            <QRCodeSVG
              value={ticket.qrCodeData}
              size={180}
              level="H"
              includeMargin={true}
              className="mx-auto"
            />
            <p className="mt-3 font-mono text-[11px] text-slate-500 font-bold uppercase tracking-wider">
              {ticket.orderReference}
            </p>
          </div>

          {/* Details Metadata */}
          <div className="space-y-2 text-left bg-slate-50 p-4 rounded-xl border border-slate-100 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-emerald-600 flex-shrink-0" />
              <span>{formatDate(ticket.startDate)}</span>
            </div>
            <div className="flex items-start gap-2">
              <MapPin className="h-4 w-4 text-emerald-600 flex-shrink-0 mt-0.5" />
              <span>{ticket.venue}</span>
            </div>
            <div className="pt-2 border-t border-slate-200 flex justify-between items-center text-[11px]">
              <span className="text-slate-500">Attendee</span>
              <span className="font-semibold text-slate-900">{ticket.attendeeName}</span>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="flex-1 flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 text-white font-bold py-3 px-4 rounded-xl text-xs transition-colors"
            >
              <Download className="h-4 w-4" />
              <span>Save / Print Pass</span>
            </button>
          </div>

          <div className="flex items-center justify-center gap-1.5 text-[11px] text-emerald-600 font-medium">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Present code at gate scanner for entry</span>
          </div>
        </div>
      </div>
    </div>
  );
}