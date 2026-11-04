import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { Calendar, MapPin, CheckCircle2 } from "lucide-react";
import { getEventBySlug } from "@/lib/api/events";
import { formatDate } from "@/lib/utils";
import { TicketSelector } from "@/components/events/TicketSelector";
import { EventInfoSection } from "@/components/events/EventInfoSection";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const event = await getEventBySlug(slug);

  if (!event) {
    return {
      title: "Event Not Found - Slotty",
      description: "The requested event could not be found.",
    };
  }

  return {
    title: `${event.title} - Slotty Africa`,
    description: event.description.slice(0, 160),
    openGraph: {
      title: event.title,
      description: event.description.slice(0, 160),
      url: `https://slotty.africa/events/${event.slug}`,
      siteName: "Slotty Africa",
      images: [
        {
          url: event.bannerUrl,
          width: 1200,
          height: 630,
          alt: event.title,
        },
      ],
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: event.title,
      description: event.description.slice(0, 160),
      images: [event.bannerUrl],
    },
  };
}

export default async function EventPage({ params }: PageProps) {
  const { slug } = await params;
  const event = await getEventBySlug(slug);

  if (!event) {
    notFound();
  }

  return (
    <div className="space-y-8 pb-12">
      {/* Banner & Header */}
      <div className="space-y-6">
        <div className="relative aspect-[21/9] w-full rounded-2xl overflow-hidden bg-slate-100 shadow-sm">
          <Image
            src={event.bannerUrl}
            alt={event.title}
            fill
            priority
            className="object-cover"
            sizes="(max-width: 1200px) 100vw, 1200px"
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="bg-emerald-50 text-emerald-700 text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full border border-emerald-200">
              {event.category}
            </span>
            <div className="flex items-center gap-1 text-xs text-slate-500 font-medium">
              <span>Hosted by {event.hostName}</span>
              {event.hostVerified && (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 fill-emerald-100" />
              )}
            </div>
          </div>

          <h1 className="text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
            {event.title}
          </h1>

          <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm text-slate-600 pt-1">
            <div className="flex items-center gap-1.5">
              <Calendar className="h-4 w-4 text-emerald-600" />
              <span>{formatDate(event.startDate)}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <MapPin className="h-4 w-4 text-emerald-600" />
              <span>{event.venue}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Grid: Left Details & Right Sticky Ticket Selector */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
        <div className="lg:col-span-2">
          <EventInfoSection event={event} />
        </div>

        <div className="lg:col-span-1">
          <TicketSelector event={event} />
        </div>
      </div>
    </div>
  );
}