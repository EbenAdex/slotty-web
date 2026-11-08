"use client";

import { useEffect, useState } from "react";
import { Sparkles, Clock, CheckCircle2, ShieldAlert, PlusCircle, Loader2 } from "lucide-react";
import { EventCreationWizard } from "@/components/host/EventCreationWizard";
import { VibeCheckModal } from "@/components/auth/VibeCheckModal";
import { useAuth } from "@/components/shared/AuthProvider";

export default function HostPage() {
  const { user } = useAuth();
  const [vibeStatus, setVibeStatus] = useState<"APPROVED" | "PENDING_REVIEW" | "UNSUBMITTED" | "REJECTED">("UNSUBMITTED");
  const [isLoading, setIsLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const fetchVibeStatus = () => {
    if (!user) return;
    setIsLoading(true);
    fetch(`/api/v1/user/vibe-check?email=${encodeURIComponent(user.email)}`)
      .then((res) => res.json())
      .then((res) => {
        if (res.success) {
          setVibeStatus(res.data.vibeCheckStatus || "UNSUBMITTED");
        }
      })
      .finally(() => setIsLoading(false));
  };

  useEffect(() => {
    fetchVibeStatus();
  }, [user]);

  if (isLoading) {
    return (
      <div className="py-20 text-center space-y-3">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-600 mx-auto" />
        <p className="text-xs text-slate-500">Checking host Vibe Check status...</p>
      </div>
    );
  }

  // State 1: User is Vibe Check Approved -> Render Event Creation Wizard
  if (vibeStatus === "APPROVED") {
    return <EventCreationWizard />;
  }

  // State 2: User Vibe Check is Pending, Unsubmitted, or Rejected
  return (
    <div className="max-w-3xl mx-auto py-12 px-4 space-y-8">
      <div className="text-center space-y-3">
        <div className="inline-flex items-center gap-2 px-3 py-1 bg-emerald-100 text-emerald-800 rounded-full text-xs font-bold">
          <Sparkles className="h-4 w-4 text-emerald-600" />
          <span>Host Verification Gateway</span>
        </div>
        <h1 className="text-3xl font-black text-slate-900 tracking-tight">Host an Event on Slotty</h1>
        <p className="text-xs sm:text-sm text-slate-600 max-w-lg mx-auto">
          Slotty ensures capacity enforcement and NDPA trust by verifying event hosts through a quick 1-minute Vibe Check.
        </p>
      </div>

      {vibeStatus === "PENDING_REVIEW" ? (
        <div className="bg-amber-50 border border-amber-200 rounded-3xl p-8 text-center space-y-4 shadow-sm">
          <div className="h-12 w-12 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto animate-pulse">
            <Clock className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h3 className="font-bold text-slate-900 text-lg">Vibe Check Pending Review</h3>
            <p className="text-xs text-slate-600 max-w-md mx-auto">
              Your host profile application is currently queued in our Super-Admin approval engine. Verification usually takes under 2 hours.
            </p>
          </div>
        </div>
      ) : vibeStatus === "REJECTED" ? (
        <div className="bg-rose-50 border border-rose-200 rounded-3xl p-8 text-center space-y-4 shadow-sm">
          <div className="h-12 w-12 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center mx-auto">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h3 className="font-bold text-slate-900 text-lg">Application Needs Attention</h3>
            <p className="text-xs text-slate-600 max-w-md mx-auto">
              Your previous Vibe Check application was not approved. Please reach out to support@slotty.africa or resubmit your profile details.
            </p>
          </div>
          <button
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white font-bold py-3 px-6 rounded-xl text-xs transition-colors"
          >
            Resubmit Vibe Check
          </button>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-6 shadow-sm">
          <div className="h-14 w-14 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
            <PlusCircle className="h-7 w-7" />
          </div>
          <div className="space-y-2">
            <h3 className="font-bold text-slate-900 text-xl">Ready to Host Your First Event?</h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Complete your quick Vibe Check to unlock event creation, digital ticketing portals, automated payouts, and gate scanner access.
            </p>
          </div>
          <button
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold py-3.5 px-8 rounded-2xl text-xs transition-colors shadow-lg"
          >
            <Sparkles className="h-4 w-4" />
            <span>Start 1-Minute Vibe Check</span>
          </button>
        </div>
      )}

      {user && (
        <VibeCheckModal
          userEmail={user.email}
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          onSubmitted={fetchVibeStatus}
        />
      )}
    </div>
  );
}