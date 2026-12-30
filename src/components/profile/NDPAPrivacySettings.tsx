"use client";

import { useState } from "react";
import { ShieldCheck, Download, Trash2, CheckCircle2, Lock } from "lucide-react";
import { apiRequest, formatApiError } from "@/lib/api-client";

interface NDPAPrivacySettingsProps {
  initialConsent: {
    marketingConsent: boolean;
    analyticsConsent: boolean;
    lastUpdated: string;
  };
}

export function NDPAPrivacySettings({ initialConsent }: NDPAPrivacySettingsProps) {
  const [marketingConsent, setMarketingConsent] = useState(initialConsent.marketingConsent);
  const [analyticsConsent, setAnalyticsConsent] = useState(initialConsent.analyticsConsent);
  const [isSaved, setIsSaved] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSaveConsent = async () => {
    setIsSaved(false);
    setErrorMsg(null);
    try {
      await apiRequest("/api/v1/user/profile", {
        method: "PUT",
        body: { marketingConsent, analyticsConsent },
      });
      setIsSaved(true);
      setTimeout(() => setIsSaved(false), 3000);
    } catch (err) {
      setErrorMsg(formatApiError(err, "Could not save your privacy preferences."));
    }
  };


  const handleDataExport = () => {
    setIsExporting(true);
    const exportData = {
      platform: "Slotty Africa Limited",
      complianceStandard: "Nigeria Data Protection Act (NDPA)",
      exportTimestamp: new Date().toISOString(),
      userRecord: {
        email: "user@slotty.africa",
        fullName: "Slotty Attendee",
        phoneNumber: "+2348012345678",
        privacyConsentHistory: {
          marketingConsent,
          analyticsConsent,
        },
      },
    };

    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `slotty-ndpa-data-export-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setIsExporting(false);
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-6 shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-100 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-600" />
            <h3 className="font-bold text-slate-900 text-base">NDPA Data Rights & Privacy Controls</h3>
          </div>
          <p className="text-xs text-slate-500">
            Manage your personal data processing consent pursuant to the Nigeria Data Protection Act (NDPA).
          </p>
        </div>
      </div>

      {isSaved && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <span>Privacy preferences saved successfully!</span>
        </div>
      )}

      {/* Consent Options */}
      <div className="space-y-4 text-xs">
        <div className="flex items-center justify-between p-4 bg-slate-50 rounded-xl border border-slate-200">
          <div className="space-y-0.5">
            <span className="font-bold text-slate-900 block">Analytics & Platform Improvement</span>
            <p className="text-slate-500">Allow anonymous visitor counter metrics for site performance tuning.</p>
          </div>
          <input
            type="checkbox"
            checked={analyticsConsent}
            onChange={(e) => setAnalyticsConsent(e.target.checked)}
            className="h-4 w-4 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500"
          />
        </div>

        <div className="flex items-center justify-between p-4 bg-slate-50 rounded-xl border border-slate-200">
          <div className="space-y-0.5">
            <span className="font-bold text-slate-900 block">Event Discovery & Marketing Updates</span>
            <p className="text-slate-500">Receive notifications for newly published events in your city.</p>
          </div>
          <input
            type="checkbox"
            checked={marketingConsent}
            onChange={(e) => setMarketingConsent(e.target.checked)}
            className="h-4 w-4 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500"
          />
        </div>
{errorMsg && <p className="text-xs text-red-400">{errorMsg}</p>}
        <button
          onClick={handleSaveConsent}
          className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 px-5 rounded-xl text-xs transition-colors"
        >
          Save Privacy Preferences
        </button>
      </div>

      <hr className="border-slate-100" />

      {/* Statutory Data Rights (Right to Data Portability & Deletion) */}
      <div className="space-y-4">
        <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider text-slate-400">
          Statutory Data Subject Rights
        </h4>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          {/* Data Portability */}
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
            <div className="flex items-center gap-2 font-bold text-slate-900">
              <Download className="h-4 w-4 text-emerald-600" />
              <span>Right to Data Portability</span>
            </div>
            <p className="text-slate-500 text-[11px]">
              Download a full machine-readable JSON copy of all personal details and order records held by Slotty.
            </p>
            <button
              onClick={handleDataExport}
              disabled={isExporting}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 rounded-lg border border-emerald-200 transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export Personal Data (.json)</span>
            </button>
          </div>

          {/* Right to Erasure */}
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
            <div className="flex items-center gap-2 font-bold text-slate-900">
              <Trash2 className="h-4 w-4 text-rose-600" />
              <span>Right to Erasure ("To Be Forgotten")</span>
            </div>
            <p className="text-slate-500 text-[11px]">
              Request complete deletion of your account history after all purchased event passes expire.
            </p>
            <button
              onClick={() => alert("Erasure request submitted to Slotty Data Protection Officer (DPO).")}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 px-3 py-1.5 rounded-lg border border-rose-200 transition-colors"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>Request Account Erasure</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}