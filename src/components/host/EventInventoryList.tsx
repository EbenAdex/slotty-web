"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ExternalLink, ShieldAlert, Eye, PauseCircle, PlayCircle } from "lucide-react";
import { Event } from "@/types";
import { formatCurrency, formatDate } from "@/lib/utils";
import { getEffectiveEventStatus } from "@/lib/event-expiry";

interface EventInventoryListProps {
  events: Event[];
  onRequestExpansion: (event: Event) => void;
}

export function EventInventoryList({ events, onRequestExpansion }: EventInventoryListProps) {
  const [eventList, setEventList] = useState<Event[]>(events);

  const toggleStatus = (id: string) => {
    setEventList((prev) =>
      prev.map((evt) => {
        if (evt.id === id) {
          const newStatus = evt.status === "PUBLISHED" ? "DRAFT" : "PUBLISHED";
          return { ...evt, status: newStatus as any };
        }
        return evt;
      })
    );
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm space-y-0">
      <div className="p-5 border-b border-slate-100 flex items-center justify-between">
        <div>
          <h3 className="font-bold text-slate-900 text-base">Active Hosted Events</h3>
          <p className="text-xs text-slate-500">
            Manage ticket inventory breakdowns, toggle sales, and request capacity expansions.
          </p>
        </div>
      </div>

      <div className="divide-y divide-slate-100">
        {eventList.map((event) => {
       const totalSold = event.totalSold ?? event.ticketsSold ?? 0;
const isSoldOut = totalSold >= event.totalCapacity;
const fillPercentage = Math.round((totalSold / event.totalCapacity) * 100);
          return (
            <div key={event.id} className="p-5 space-y-4 hover:bg-slate-50/50 transition-colors">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                {/* Event Basic Info */}
                <div className="flex items-center gap-4">
                  <div className="relative h-14 w-20 rounded-xl overflow-hidden bg-slate-100 flex-shrink-0">
                    <Image
                      src={event.bannerUrl}
                      alt={event.title}
                      fill
                      className="object-cover"
                      sizes="80px"
                    />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-bold text-slate-900 text-sm">{event.title}</h4>
                    {(() => {
                      const effectiveStatus = getEffectiveEventStatus(event);
                      return (
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        effectiveStatus === "PUBLISHED"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                      {effectiveStatus}
                      </span>
                      );
                    })()}
                    </div>
                    <p className="text-xs text-slate-500">
                      {formatDate(event.startDate)} • {event.venue}
                    </p>
                  </div>
                </div>

                {/* Event Action Controls */}
                <div className="flex items-center gap-2 self-start sm:self-auto">
                  <button
                    onClick={() => toggleStatus(event.id)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg transition-colors"
                  >
                    {event.status === "PUBLISHED" ? (
                      <>
                        <PauseCircle className="h-3.5 w-3.5 text-amber-600" />
                        <span>Pause Sales</span>
                      </>
                    ) : (
                      <>
                        <PlayCircle className="h-3.5 w-3.5 text-emerald-600" />
                        <span>Resume Sales</span>
                      </>
                    )}
                  </button>

                  <button
                    onClick={() => onRequestExpansion(event)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 bg-amber-50 hover:bg-amber-100 px-3 py-1.5 rounded-lg border border-amber-200 transition-colors"
                  >
                    <ShieldAlert className="h-3.5 w-3.5 text-amber-600" />
                    <span>Expand Cap</span>
                  </button>

                  <Link
                    href={`/events/${event.slug}`}
                    target="_blank"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-lg transition-colors"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>
              </div>

              {/* Progress & Tier Detail Grid */}
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">
                    Capacity Status: <strong className="text-slate-900">{event.totalSold}</strong> / {event.totalCapacity} sold
                  </span>
                  <span className="font-bold text-emerald-600">{fillPercentage}% filled</span>
                </div>

                <div className="w-full bg-slate-200 rounded-full h-2">
                  <div
                    className={`h-2 rounded-full transition-all ${
                      isSoldOut ? "bg-red-500" : "bg-emerald-600"
                    }`}
                    style={{ width: `${Math.min(fillPercentage, 100)}%` }}
                  />
                </div>

                {/* Tier Breakdown */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-200 text-xs">
                  {event.ticketTiers.map((tier) => (
                    <div key={tier.id} className="bg-white p-2.5 rounded-lg border border-slate-200 flex justify-between items-center">
                      <div>
                        <p className="font-semibold text-slate-800 text-[11px]">{tier.name}</p>
                        <p className="text-[10px] text-slate-500">
                          {tier.price > 0 ? formatCurrency(tier.price) : "Free"}
                        </p>
                      </div>
                      <div className="text-right">
                        <span className="font-bold text-slate-900 text-xs">
                        {tier.soldCount} / {tier.capacity ?? tier.totalQuantity}
                        </span>
                        <p className="text-[10px] text-slate-400">sold</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}