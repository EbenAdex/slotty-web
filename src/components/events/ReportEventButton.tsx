"use client";

import { ReportEventModal } from "@/components/events/ReportEventModal";

interface ReportEventButtonProps {
  eventId: string;
  eventTitle: string;
}

export function ReportEventButton({ eventId, eventTitle }: ReportEventButtonProps) {
  return <ReportEventModal eventId={eventId} eventTitle={eventTitle} />;
}
