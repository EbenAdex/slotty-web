import { ShieldCheck, Info, RotateCcw, Lock } from "lucide-react";
import { Event } from "@/types";

interface EventInfoSectionProps {
  event: Event;
}

export function EventInfoSection({ event }: EventInfoSectionProps) {
  return (
    <div className="space-y-8">
      {/* About Section */}
      <div className="space-y-3">
        <h2 className="text-xl font-bold text-slate-900">About This Event</h2>
        <p className="text-slate-600 leading-relaxed whitespace-pre-line text-sm sm:text-base">
          {event.description}
        </p>
      </div>

      {/* Good to Know / Venue Rules */}
      <div className="space-y-4 bg-slate-100/70 rounded-xl p-5 border border-slate-200">
        <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
          <Info className="h-4 w-4 text-emerald-600" />
          <span>Good to Know</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-slate-600">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="h-4 w-4 text-emerald-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-slate-800">Verified Host</p>
              <p>Organized by {event.hostName}. Verified by Slotty Africa.</p>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <Lock className="h-4 w-4 text-emerald-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-slate-800">Guaranteed Entry</p>
              <p>Unique secure QR code generated upon payment confirmation.</p>
            </div>
          </div>
           
           <div className="flex items-center gap-2 p-3 bg-slate-50 border border-slate-200 rounded-2xl text-xs text-slate-600">
  <ShieldCheck className="h-4 w-4 text-emerald-600 flex-shrink-0" />
  <span>
    <strong>Refund Policy:</strong> All sales are final. Tickets are non-refundable unless the event is officially cancelled by the host.
  </span>
</div>

          <div className="flex items-start gap-2.5">
            <RotateCcw className="h-4 w-4 text-emerald-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-slate-800">Refund Policy</p>
              <p>Refunds are managed directly according to the host policy.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}