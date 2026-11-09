import Link from "next/link";
import Image from "next/image";
import { Calendar, MapPin, CheckCircle2 } from "lucide-react";
import { Event } from "@/types";
import { formatCurrency, formatDate } from "@/lib/utils";

interface EventCardProps {
  event: Event;
}

export function EventCard({ event }: EventCardProps) {
  const prices = event.ticketTiers.map((tier) => tier.price);
  const minPrice = prices.length > 0 ? Math.min(...prices) : 0;

 const totalSold = event.totalSold ?? event.ticketsSold ?? 0;
const isSoldOut = totalSold >= event.totalCapacity || event.status === "SOLD_OUT";
const isSellingFast = !isSoldOut && totalSold / event.totalCapacity >= 0.7;
  return (
    <Link
      href={`/events/${event.slug}`}
      className="group flex flex-col bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm hover:shadow-md transition-all"
    >
      <div className="relative aspect-[16/9] w-full bg-slate-100 overflow-hidden">
        <Image
          src={event.bannerUrl}
          alt={event.title}
          fill
          className="object-cover group-hover:scale-105 transition-transform duration-300"
          sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
        />

        <div className="absolute top-3 right-3 flex gap-1.5">
          {isSoldOut ? (
            <span className="bg-rose-600 text-white text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full shadow">
              Sold Out
            </span>
          ) : isSellingFast ? (
            <span className="bg-amber-500 text-white text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full shadow">
              Selling Fast
            </span>
          ) : (
            <span className="bg-emerald-600 text-white text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full shadow">
              Tickets Available
            </span>
          )}
        </div>

        <div className="absolute bottom-3 left-3 bg-slate-900/80 backdrop-blur-md text-white text-xs font-semibold px-2.5 py-1 rounded-md">
          {event.category}
        </div>
      </div>

      <div className="p-4 flex flex-col flex-1 justify-between gap-3">
        <div className="space-y-1.5">
          <div className="flex items-center gap-1 text-xs text-slate-500 font-medium">
            <span>{event.hostName}</span>
            {event.hostVerified && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 fill-emerald-100" />}
          </div>

          <h3 className="font-bold text-slate-900 text-base line-clamp-1 group-hover:text-emerald-600 transition-colors">
            {event.title}
          </h3>
        </div>

        <div className="space-y-1 text-xs text-slate-600">
          <div className="flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5 text-slate-400 flex-shrink-0" />
            <span className="truncate">{formatDate(event.startDate)}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-slate-400 flex-shrink-0" />
            <span className="truncate">{event.venue}</span>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
          <span className="text-xs text-slate-500 font-medium">Ticket Price</span>
          <span className="font-bold text-slate-900 text-sm">
            {minPrice === 0 ? "Free" : `From ${formatCurrency(minPrice)}`}
          </span>
        </div>
      </div>
    </Link>
  );
}