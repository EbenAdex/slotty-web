import { EventWizard } from "@/components/host/EventWizard";

export default function HostPage() {
  return (
    <div className="space-y-6 py-6 pb-12">
      <div className="text-center max-w-xl mx-auto space-y-2">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
          Host a New Event
        </h1>
        <p className="text-xs sm:text-sm text-slate-600">
          Configure ticket tiers, lock venue capacity, and start issuing verified digital passes in minutes.
        </p>
      </div>

      <EventWizard />
    </div>
  );
}