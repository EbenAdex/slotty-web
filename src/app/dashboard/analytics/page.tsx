"use client";

import { useEffect, useState } from "react";
import { BarChart3, Loader2 } from "lucide-react";
import { EventAnalyticsView } from "@/components/analytics/EventAnalyticsView";
import { fetchEventAnalyticsApi, fetchEventAttendeesApi, EventAnalyticsData, AttendeeRecord } from "@/services/analytics";

export default function AnalyticsPage() {
  const [analytics, setAnalytics] = useState<EventAnalyticsData | null>(null);
  const [attendees, setAttendees] = useState<AttendeeRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetchEventAnalyticsApi("evt-001"),
      fetchEventAttendeesApi("evt-001"),
    ])
      .then(([analyticsRes, attendeesRes]) => {
        setAnalytics(analyticsRes);
        setAttendees(attendeesRes);
      })
      .catch((err) => console.error("Analytics fetch error:", err))
      .finally(() => setIsLoading(false));
  }, []);

  if (isLoading) {
    return (
      <div className="py-20 text-center space-y-3">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-600 mx-auto" />
        <p className="text-xs text-slate-500">Loading sales velocity & attendee manifest...</p>
      </div>
    );
  }

  if (!analytics) {
    return <div className="py-12 text-center text-xs text-rose-600">Failed to load analytics data.</div>;
  }

  return (
    <div className="max-w-6xl mx-auto space-y-8 py-6 pb-12 px-4">
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-6 w-6 text-emerald-600" />
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Event Sales & Attendance Analytics
          </h1>
        </div>
        <p className="text-xs sm:text-sm text-slate-600">
          Track sales velocity, tier revenue breakdowns, transparent platform fee deductions, and export attendee manifests.
        </p>
      </div>

      <EventAnalyticsView analytics={analytics} attendees={attendees} />
    </div>
  );
}