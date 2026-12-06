"use client";

import React, { useState, useMemo } from "react";
import {
  ShieldCheck,
  Download,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  Plus,
  Lock,
} from "lucide-react";
import { useAdminConsole, PrivacyRequestItem } from "@/components/admin/AdminContext";
import { getSlaCountdown, maskEmail } from "@/components/admin/admin-types";
import { MockTag, StatusBadge, TicketCard } from "@/components/admin/TicketCard";

interface ConsentRecord {
  id: string;
  userEmail: string;
  policyVersion: string;
  purpose: string;
  granted: boolean;
  recordedAt: string;
}

interface BreachLogItem {
  id: string;
  title: string;
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  affectedUsersCount: number;
  detectedAt: string;
  ndpcReported: boolean;
  summary: string;
}

const FALLBACK_DSR_REQUESTS: PrivacyRequestItem[] = [
  {
    id: "dsr-301",
    userId: "usr-101",
    userEmail: "chidinma.okafor@example.ng",
    type: "ACCESS",
    status: "OPEN",
    details: "Requesting full export of ticket orders, check-in timestamps, and consent history.",
    createdAt: new Date(Date.now() - 3600 * 1000 * 24 * 6).toISOString(),
  },
  {
    id: "dsr-302",
    userId: "usr-109",
    userEmail: "kemi.balogun@lagos.ng",
    type: "DELETION",
    status: "OPEN",
    details: "Account erasure request after event attendance completed.",
    createdAt: new Date(Date.now() - 3600 * 1000 * 24 * 27).toISOString(),
  },
];

const SIMULATED_CONSENTS: ConsentRecord[] = [
  {
    id: "con-1",
    userEmail: "chidinma.okafor@example.ng",
    policyVersion: "NDPA-2026.2",
    purpose: "Ticketing Fulfillment & Paystack Checkout",
    granted: true,
    recordedAt: "2026-11-28T19:10:00Z",
  },
  {
    id: "con-2",
    userEmail: "tunde.bakare@eventsng.com",
    policyVersion: "NDPA-2026.2",
    purpose: "Host KYC & NIBSS Subaccount Settlement",
    granted: true,
    recordedAt: "2026-11-10T09:14:00Z",
  },
];

const INITIAL_BREACHES: BreachLogItem[] = [
  {
    id: "br-01",
    title: "Automated Rate-Limit Alert on Public Event Slug Endpoint",
    severity: "LOW",
    affectedUsersCount: 0,
    detectedAt: new Date(Date.now() - 3600 * 1000 * 14).toISOString(),
    ndpcReported: false,
    summary: "Blocked scraping IP range; zero PII or authentication tokens exposed.",
  },
];

export default function AdminPrivacyCompliancePage() {
  const {
    staffRole,
    canAccessSection,
    privacyRequests,
    searchQuery,
    openActionModal,
    recordAudit,
    notifySuccess,
  } = useAdminConsole();

  const [tab, setTab] = useState<"DSR" | "CONSENTS" | "BREACHES" | "EXPORT">("DSR");
  const [dsrOverrides, setDsrOverrides] = useState<Record<string, string>>({});
  const [breaches, setBreaches] = useState<BreachLogItem[]>(INITIAL_BREACHES);
  const [newBreachTitle, setNewBreachTitle] = useState("");
  const [newBreachSeverity, setNewBreachSeverity] = useState<BreachLogItem["severity"]>("MEDIUM");
  const [newBreachAffected, setNewBreachAffected] = useState("0");
  const [newBreachSummary, setNewBreachSummary] = useState("");
  const [exportTarget, setExportTarget] = useState("");

  const mergedRequests = useMemo(() => {
    const base = privacyRequests.length > 0 ? privacyRequests : FALLBACK_DSR_REQUESTS;
    return base.map((item) => ({
      ...item,
      status: dsrOverrides[item.id] ?? item.status,
    }));
  }, [privacyRequests, dsrOverrides]);

  if (!canAccessSection("privacy")) {
    return (
      <TicketCard variant="dark" perforated={false}>
        <div className="flex items-center gap-3 font-mono text-xs text-rose-300">
          <Lock className="h-5 w-5 shrink-0" />
          <span>
            Role <strong>{staffRole}</strong> does not have access to NDPA privacy &amp; compliance
            records.
          </span>
        </div>
      </TicketCard>
    );
  }

  const triggerJsonDownload = (identifier: string) => {
    const payload = {
      exportedAt: new Date().toISOString(),
      regulation: "Nigeria Data Protection Act (NDPA) 2023",
      subject: identifier,
      profile: {
        id: identifier,
        maskedEmail: maskEmail(identifier),
        consentVersion: "NDPA-2026.2",
      },
      orders: [],
      tickets: [],
      auditNote: "Generated via Slotty Governance Console",
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `slotty-ndpa-export-${identifier.replace(/[^a-zA-Z0-9_-]/g, "_")}.json`;
    a.click();
    URL.revokeObjectURL(url);

    recordAudit({
      action: "NDPA_USER_DATA_EXPORTED",
      entityType: "PRIVACY_EXPORT",
      entityId: identifier,
      entityLabel: maskEmail(identifier),
      afterValue: "JSON Bundle Downloaded",
      note: "Data portability export generated",
    });
    notifySuccess(`Exported NDPA data package for ${maskEmail(identifier)}.`);
  };

  const handleDsrDecision = (
    req: PrivacyRequestItem,
    decision: "FULFILLED" | "REJECTED"
  ) => {
    openActionModal({
      title: `${decision === "FULFILLED" ? "Fulfill" : "Reject"} ${req.type} Request • ${req.id}`,
      description: `Subject: ${maskEmail(req.userEmail)} • ${req.details || ""}`,
      confirmLabel: decision === "FULFILLED" ? "Mark Fulfilled" : "Reject Request",
      tone: decision === "FULFILLED" ? "approve" : "reject",
      requireNote: true,
      requireRiskConfirmation: req.type === "DELETION" && decision === "FULFILLED",
      riskConfirmationText:
        "Confirm PII anonymization preserves mandatory 7-year financial ledger records.",
      onConfirm: async (note) => {
        setDsrOverrides((prev) => ({ ...prev, [req.id]: decision }));
        recordAudit({
          action: `DSR_${decision}`,
          entityType: "PRIVACY_REQUEST",
          entityId: req.id,
          entityLabel: `${req.type} (${maskEmail(req.userEmail)})`,
          beforeValue: req.status,
          afterValue: decision,
          note,
        });
        notifySuccess(`Data request ${req.id} updated to ${decision}.`);
      },
    });
  };

  const handleLogBreach = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBreachTitle.trim() || !newBreachSummary.trim()) return;

    const item: BreachLogItem = {
      id: `br-${Date.now().toString().slice(-4)}`,
      title: newBreachTitle.trim(),
      severity: newBreachSeverity,
      affectedUsersCount: Math.max(0, Number(newBreachAffected) || 0),
      detectedAt: new Date().toISOString(),
      ndpcReported: false,
      summary: newBreachSummary.trim(),
    };
    setBreaches((prev) => [item, ...prev]);
    recordAudit({
      action: "SECURITY_BREACH_LOGGED",
      entityType: "BREACH_LOG",
      entityId: item.id,
      entityLabel: item.title,
      afterValue: `${item.severity} (${item.affectedUsersCount} affected)`,
      note: "72-hour NDPC reporting clock started",
    });
    setNewBreachTitle("");
    setNewBreachSummary("");
    setNewBreachAffected("0");
    notifySuccess("Incident logged. 72-hour NDPC regulatory clock active.");
  };

  const handleMarkNdpcNotified = (breach: BreachLogItem) => {
    openActionModal({
      title: `Confirm NDPC Regulatory Filing • ${breach.id}`,
      description: breach.title,
      confirmLabel: "Record NDPC Notification",
      tone: "approve",
      requireNote: true,
      noteLabel: "NDPC Filing Reference & Summary",
      onConfirm: async (note) => {
        setBreaches((prev) =>
          prev.map((b) => (b.id === breach.id ? { ...b, ndpcReported: true } : b))
        );
        recordAudit({
          action: "NDPC_BREACH_NOTIFIED",
          entityType: "BREACH_LOG",
          entityId: breach.id,
          entityLabel: breach.title,
          beforeValue: "Pending NDPC Filing",
          afterValue: "NDPC Notified",
          note,
        });
        notifySuccess(`NDPC filing recorded for ${breach.id}.`);
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-[#9ee04a]">
            NDPA 2023 &amp; NDPC Regulatory Governance
          </p>
          <h1 className="mt-1 font-mono text-2xl font-black uppercase">
            Privacy &amp; Compliance
          </h1>
        </div>

        <div className="flex flex-wrap gap-1.5 font-mono text-xs">
          {[
            { id: "DSR", label: `Data Requests (${mergedRequests.length})` },
            { id: "CONSENTS", label: "Consent Records" },
            { id: "BREACHES", label: `Breach Log (${breaches.length})` },
            { id: "EXPORT", label: "Export User Data" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`min-h-[44px] rounded-xl px-3.5 py-2 font-bold uppercase transition-colors ${
                tab === t.id
                  ? "bg-[#9ee04a] text-black"
                  : "border border-white/15 bg-white/5 text-white/75 hover:text-white"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* 1. DATA SUBJECT REQUESTS (30-DAY CLOCK) */}
      {tab === "DSR" && (
        <div className="space-y-3">
          {privacyRequests.length === 0 && (
            <div className="flex justify-end">
              <MockTag label="Fallback DSR Feed (Live /privacy/requests Empty)" />
            </div>
          )}

          {mergedRequests.map((req) => {
            const sla = getSlaCountdown(req.createdAt, 30 * 24);
            const isOpen = req.status === "OPEN" || req.status === "PENDING";

            return (
              <TicketCard key={req.id} variant="dark">
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={req.type} tone="neutral" />
                      <StatusBadge status={req.status} />
                      {isOpen && (
                        <StatusBadge
                          status={`30-Day NDPA Clock: ${sla.label}`}
                          tone={sla.isUrgent ? "danger" : "warning"}
                        />
                      )}
                    </div>

                    <h2 className="font-mono text-base font-extrabold text-white">
                      {req.id.toUpperCase()} • {maskEmail(req.userEmail)}
                    </h2>
                    <p className="text-xs text-white/70">{req.details || "Data subject request"}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => triggerJsonDownload(req.userEmail || req.id)}
                      className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-3.5 py-2 font-mono text-xs font-bold uppercase text-white hover:border-[#9ee04a] hover:text-[#9ee04a]"
                    >
                      <Download className="h-4 w-4" />
                      <span>Export JSON</span>
                    </button>

                    {isOpen && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleDsrDecision(req, "FULFILLED")}
                          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#9ee04a] px-3.5 py-2 font-mono text-xs font-extrabold uppercase text-black"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>Fulfill</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDsrDecision(req, "REJECTED")}
                          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 font-mono text-xs font-bold uppercase text-white"
                        >
                          <XCircle className="h-4 w-4" />
                          <span>Reject</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </TicketCard>
            );
          })}
        </div>
      )}

      {/* 2. CONSENT RECORDS */}
      {tab === "CONSENTS" && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <MockTag label="Consent Ledger Endpoint Needed" />
          </div>
          {SIMULATED_CONSENTS.filter(
            (c) => !searchQuery || c.userEmail.toLowerCase().includes(searchQuery.toLowerCase())
          ).map((con) => (
            <TicketCard key={con.id} variant="dark">
              <div className="flex flex-wrap items-center justify-between gap-3 font-mono text-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <StatusBadge
                      status={con.granted ? "CONSENT GRANTED" : "WITHDRAWN"}
                      tone={con.granted ? "success" : "danger"}
                    />
                    <span className="text-white/55">{con.policyVersion}</span>
                  </div>
                  <p className="font-bold text-white">{maskEmail(con.userEmail)}</p>
                  <p className="text-white/70">{con.purpose}</p>
                </div>
                <span className="text-white/50">
                  {new Date(con.recordedAt).toLocaleString()}
                </span>
              </div>
            </TicketCard>
          ))}
        </div>
      )}

      {/* 3. BREACH LOG (72-HOUR NDPC DEADLINE) */}
      {tab === "BREACHES" && (
        <div className="space-y-5">
          <form
            onSubmit={handleLogBreach}
            className="rounded-2xl border border-white/15 bg-[#0f0f0f] p-5 space-y-4 font-mono text-xs"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 font-extrabold uppercase text-rose-400">
                <AlertTriangle className="h-4 w-4" />
                <span>Log Security Incident (Starts 72-Hour NDPC Clock)</span>
              </span>
              <MockTag label="Breach Log Endpoint Needed" />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label htmlFor="breach-title" className="mb-1 block text-white/75">
                  Incident Title
                </label>
                <input
                  id="breach-title"
                  type="text"
                  required
                  value={newBreachTitle}
                  onChange={(e) => setNewBreachTitle(e.target.value)}
                  placeholder="e.g. Unauthorized API token replay detected"
                  className="min-h-[44px] w-full rounded-xl border border-white/20 bg-[#161616] px-3.5 text-base text-white"
                />
              </div>
              <div>
                <label htmlFor="breach-severity" className="mb-1 block text-white/75">
                  Severity &amp; Affected Count
                </label>
                <div className="flex gap-2">
                  <select
                    id="breach-severity"
                    value={newBreachSeverity}
                    onChange={(e) =>
                      setNewBreachSeverity(e.target.value as BreachLogItem["severity"])
                    }
                    className="min-h-[44px] flex-1 rounded-xl border border-white/20 bg-[#161616] px-2.5 text-base text-white"
                  >
                    <option value="LOW">LOW</option>
                    <option value="MEDIUM">MEDIUM</option>
                    <option value="HIGH">HIGH</option>
                    <option value="CRITICAL">CRITICAL</option>
                  </select>
                  <input
                    aria-label="Estimated affected users"
                    type="number"
                    min={0}
                    value={newBreachAffected}
                    onChange={(e) => setNewBreachAffected(e.target.value)}
                    className="min-h-[44px] w-20 rounded-xl border border-white/20 bg-[#161616] px-2.5 text-base text-white"
                  />
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="breach-summary" className="mb-1 block text-white/75">
                Containment &amp; Impact Summary
              </label>
              <input
                id="breach-summary"
                type="text"
                required
                value={newBreachSummary}
                onChange={(e) => setNewBreachSummary(e.target.value)}
                placeholder="Describe scope, affected data fields, and immediate containment..."
                className="min-h-[44px] w-full rounded-xl border border-white/20 bg-[#161616] px-3.5 text-base text-white"
              />
            </div>

            <button
              type="submit"
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 font-extrabold uppercase text-white hover:bg-rose-500"
            >
              <Plus className="h-4 w-4" />
              <span>Record Incident</span>
            </button>
          </form>

          <div className="space-y-3">
            {breaches.map((b) => {
              const ndpcClock = getSlaCountdown(b.detectedAt, 72);
              return (
                <TicketCard key={b.id} variant="dark">
                  <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge
                          status={b.severity}
                          tone={b.severity === "LOW" ? "warning" : "danger"}
                        />
                        {b.ndpcReported ? (
                          <StatusBadge status="NDPC NOTIFIED" tone="success" />
                        ) : (
                          <StatusBadge
                            status={`72h NDPC Clock: ${ndpcClock.label}`}
                            tone={ndpcClock.isUrgent ? "danger" : "warning"}
                          />
                        )}
                      </div>
                      <h2 className="font-mono text-base font-extrabold text-white">{b.title}</h2>
                      <p className="text-xs text-white/70">{b.summary}</p>
                      <p className="font-mono text-[11px] text-white/50">
                        Affected subjects: {b.affectedUsersCount} • Detected:{" "}
                        {new Date(b.detectedAt).toLocaleString()}
                      </p>
                    </div>

                    {!b.ndpcReported && (
                      <button
                        type="button"
                        onClick={() => handleMarkNdpcNotified(b)}
                        className="min-h-[44px] shrink-0 rounded-xl bg-[#9ee04a] px-4 py-2 font-mono text-xs font-extrabold uppercase text-black"
                      >
                        Mark NDPC Notified
                      </button>
                    )}
                  </div>
                </TicketCard>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. EXPORT USER DATA */}
      {tab === "EXPORT" && (
        <TicketCard variant="dark" perforated={false}>
          <div className="max-w-lg space-y-4 font-mono text-xs">
            <div className="flex items-center gap-2 font-extrabold uppercase text-[#9ee04a]">
              <ShieldCheck className="h-4 w-4" />
              <span>NDPA Data Portability Export</span>
            </div>
            <p className="text-white/70 leading-relaxed">
              Generate a machine-readable JSON package of a user&apos;s account profile, ticket
              purchases, and consent history. Every export is logged in the audit trail.
            </p>
            <div>
              <label htmlFor="ndpa-export-user" className="mb-1.5 block text-white/80">
                User Email or User ID
              </label>
              <input
                id="ndpa-export-user"
                type="text"
                value={exportTarget}
                onChange={(e) => setExportTarget(e.target.value)}
                placeholder="e.g. chidinma.okafor@example.ng or usr-101"
                className="min-h-[44px] w-full rounded-xl border border-white/20 bg-[#161616] px-3.5 text-base text-white"
              />
            </div>
            <button
              type="button"
              disabled={!exportTarget.trim()}
              onClick={() => triggerJsonDownload(exportTarget.trim())}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#9ee04a] px-5 py-2.5 font-extrabold uppercase text-black disabled:opacity-40"
            >
              <Download className="h-4 w-4" />
              <span>Download User Data JSON</span>
            </button>
          </div>
        </TicketCard>
      )}
    </div>
  );
}