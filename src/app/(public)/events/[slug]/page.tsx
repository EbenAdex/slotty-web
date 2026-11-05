import Image from "next/image";
import { notFound } from "next/navigation";
import { Calendar, MapPin, ShieldCheck, UserCheck } from "lucide-react";
import { MOCK_EVENTS } from "@/lib/eventsStore";
import { TicketSelector } from "@/components/events/TicketSelector";
import { formatDate } from "@/lib/utils";

interface EventPageProps {
  params: Promise<{ slug: string }>;
}

export default async function EventLandingPage({ params }: EventPageProps) {
  const { slug } = await params;
  const event = MOCK_EVENTS.find((e) => e.slug === slug);

  if (!event) {
    notFound();
  }

  return (
    <div className="max-w-4xl mx-auto space-y-8 py-6 pb-12">
      {/* Event Header Banner */}
      <div className="relative aspect-[21/9] w-full rounded-3xl overflow-hidden bg-slate-900 shadow-md">
        <Image
          src={event.bannerUrl}
          alt={event.title}
          fill
          priority
          className="object-cover opacity-90"
          sizes="(max-width: 1200px) 100vw, 1200px"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-transparent" />
        <div className="absolute bottom-6 left-6 right-6 text-white space-y-1">
          <span className="inline-block bg-emerald-600 text-white text-[10px] font-bold uppercase tracking-wider px-3 py-1 rounded-full mb-1">
            {event.category}
          </span>
          <h1 className="text-xl sm:text-3xl font-extrabold tracking-tight">{event.title}</h1>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-5 gap-8 items-start">
        {/* Left Column: Event Overview & Host Info */}
        <div className="md:col-span-3 space-y-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900">About This Event</h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed whitespace-pre-line">
              {event.description}
            </p>

            <div className="pt-4 border-t border-slate-100 space-y-3 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-emerald-600 flex-shrink-0" />
                <span>{formatDate(event.startDate)}</span>
              </div>
              <div className="flex items-start gap-2">
                <MapPin className="h-4 w-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                <span>{event.venue}, {event.city}</span>
              </div>
              <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                <UserCheck className="h-4 w-4 text-emerald-600 flex-shrink-0" />
                <span>
                  Hosted by <strong className="text-slate-900">{event.hostName}</strong>
                </span>
               {event.hostVerified && (
  <span title="Verified Host">
    <ShieldCheck className="h-4 w-4 text-emerald-600 inline ml-1" />
  </span>
)}
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Ticket Selector Panel */}
        <div className="md:col-span-2">
          <TicketSelector event={event} />
        </div>
      </div>
    </div>
  );
}