"use client";

import React, { useState } from "react";
import {
  LifeBuoy,
  Clock,
  CheckCircle2,
  MessageSquare,
  Eye,
  Lock,
} from "lucide-react";
import { useAdminConsole } from "@/components/admin/AdminContext";
import { getSlaCountdown, maskEmail } from "@/components/admin/admin-types";
import { DetailDrawer } from "@/components/admin/AdminModals";
import { MockTag, StatusBadge, TicketCard } from "@/components/admin/TicketCard";

interface ComplaintRecord {
  id: string;
  reference: string;
  category: string;
  subject: string;
  reporterEmail: string;
  orderReference?: string;
  status: "NEW" | "ACKNOWLEDGED" | "RESOLVED";
  createdAt: string;
  acknowledgedAt?: string;
  details: string;
}

interface ContactMessageRecord {
  id: string;
  senderName: string;
  senderEmail: string;
  topic: string;
  message: string;
  status: "UNREAD" | "RESPONDED";
  receivedAt: string;
}

const INITIAL_COMPLAINTS: ComplaintRecord[] = [
  {
    id: "cmp-1",
    reference: "CMP-2026-084",
    category: "Payment & Ticket Delivery",
    subject: "Debited via bank transfer but QR ticket delayed",
    reporterEmail: "segun.ade@unilag.edu.ng",
    orderReference: "SLT-ORD-9924",
    status: "NEW",
    createdAt: new Date(Date.now() - 3600 * 1000 * 30).toISOString(),
    details:
      "Paid ₦5,225 via Paystack bank transfer 30 hours ago. Bank confirmed debit, awaiting ticket wallet sync.",
  },
  {
    id: "cmp-2",
    reference: "CMP-2026-079",
    category: "Event Schedule Change",
    subject: "Venue moved from Lekki Phase 1 to Victoria Island",
    reporterEmail: "amaka.nwosu@lagos.ng",
    orderReference: "SLT-ORD-9918",
    status: "ACKNOWLEDGED",
    createdAt: new Date(Date.now() - 3600 * 1000 * 24 * 12).toISOString(),
    acknowledgedAt: new Date(Date.now() - 3600 * 1000 * 24 * 11).toISOString(),
    details:
      "Requesting confirmation on whether VIP table access transfers automatically to the new venue.",
  },
];

const INITIAL_CONTACT_MESSAGES: ContactMessageRecord[] = [
  {
    id: "msg-1",
    senderName: "Boluwatife Adeyemi",
    senderEmail: "bolu@afrobeatfest.ng",
    topic: "Enterprise Multi-Day Festival Onboarding",
    message:
      "We are hosting a 3-day festival in Eko Atlantic for 5,000 attendees and need custom wristband gate scanning.",
    status: "UNREAD",
    receivedAt: new Date(Date.now() - 3600 * 1000 * 5).toISOString(),
  },
];

export default function AdminSupportPage() {
  const {
    staffRole,
    canAccessSection,
    openActionModal,
    recordAudit,
    notifySuccess,
  } = useAdminConsole();

  const [tab, setTab] = useState<"COMPLAINTS" | "MESSAGES">("COMPLAINTS");
  const [complaints, setComplaints] = useState<ComplaintRecord[]>(INITIAL_COMPLAINTS);
  const [messages, setMessages] = useState<ContactMessageRecord[]>(INITIAL_CONTACT_MESSAGES);
  const [selectedComplaint, setSelectedComplaint] = useState<ComplaintRecord | null>(null);

  if (!canAccessSection("support")) {
    return (
      <TicketCard variant="dark" perforated={false}>
        <div className="flex items-center gap-3 font-mono text-xs text-rose-300">
          <Lock className="h-5 w-5 shrink-0" />
          <span>
            Role <strong>{staffRole}</strong> does not have access to Support &amp; Complaints.
          </span>
        </div>
      </TicketCard>
    );
  }

  const handleAcknowledgeComplaint = (cmp: ComplaintRecord) => {
    openActionModal({
      title: `Acknowledge Complaint • ${cmp.reference}`,
      description: `Stops the 48-hour acknowledgement SLA clock and notifies ${maskEmail(
        cmp.reporterEmail
      )}.`,
      confirmLabel: "Send Acknowledgement",
      tone: "approve",
      requireNote: true,
      noteLabel: "Acknowledgement Note",
      onConfirm: async (note) => {
        const now = new Date().toISOString();
        setComplaints((prev) =>
          prev.map((item) =>
            item.id === cmp.id
              ? { ...item, status: "ACKNOWLEDGED", acknowledgedAt: now }
              : item
          )
        );
        recordAudit({
          action: "COMPLAINT_ACKNOWLEDGED",
          entityType: "COMPLAINT",
          entityId: cmp.id,
          entityLabel: cmp.reference,
          beforeValue: "NEW",
          afterValue: "ACKNOWLEDGED",
          note,
        });
        notifySuccess(`Complaint ${cmp.reference} acknowledged within SLA.`);
      },
    });
  };

  const handleResolveComplaint = (cmp: ComplaintRecord) => {
    openActionModal({
      title: `Resolve Complaint • ${cmp.reference}`,
      description: cmp.subject,
      confirmLabel: "Mark Resolved",
      tone: "approve",
      requireNote: true,
      noteLabel: "Resolution Summary",
      onConfirm: async (note) => {
        setComplaints((prev) =>
          prev.map((item) => (item.id === cmp.id ? { ...item, status: "RESOLVED" } : item))
        );
        recordAudit({
          action: "COMPLAINT_RESOLVED",
          entityType: "COMPLAINT",
          entityId: cmp.id,
          entityLabel: cmp.reference,
          beforeValue: cmp.status,
          afterValue: "RESOLVED",
          note,
        });
        notifySuccess(`Complaint ${cmp.reference} marked as RESOLVED.`);
      },
    });
  };

  const handleMarkMessageResponded = (msg: ContactMessageRecord) => {
    openActionModal({
      title: `Log Response • ${msg.senderName}`,
      description: `Topic: ${msg.topic}`,
      confirmLabel: "Mark Responded",
      tone: "approve",
      requireNote: true,
      noteLabel: "Response Summary",
      onConfirm: async (note) => {
        setMessages((prev) =>
          prev.map((m) => (m.id === msg.id ? { ...m, status: "RESPONDED" } : m))
        );
        recordAudit({
          action: "CONTACT_MESSAGE_RESPONDED",
          entityType: "CONTACT_MESSAGE",
          entityId: msg.id,
          entityLabel: `${msg.senderName} (${msg.topic})`,
          beforeValue: "UNREAD",
          afterValue: "RESPONDED",
          note,
        });
        notifySuccess(`Logged response for ${msg.senderName}.`);
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-[#9ee04a]">
            Consumer Protection SLA Tracking
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <h1 className="font-mono text-2xl font-black uppercase">Support &amp; Complaints</h1>
            <MockTag label="Support Endpoint Needed" />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 font-mono text-xs">
          <button
            type="button"
            onClick={() => setTab("COMPLAINTS")}
            className={`min-h-[44px] rounded-xl px-4 py-2 font-bold uppercase ${
              tab === "COMPLAINTS"
                ? "bg-[#9ee04a] text-black"
                : "border border-white/15 bg-white/5 text-white/75"
            }`}
          >
            Complaints ({complaints.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("MESSAGES")}
            className={`min-h-[44px] rounded-xl px-4 py-2 font-bold uppercase ${
              tab === "MESSAGES"
                ? "bg-[#9ee04a] text-black"
                : "border border-white/15 bg-white/5 text-white/75"
            }`}
          >
            Contact Messages ({messages.length})
          </button>
        </div>
      </div>

      {/* COMPLAINTS TAB */}
      {tab === "COMPLAINTS" && (
        <div className="space-y-3">
          {complaints.map((cmp) => {
            const ackClock = getSlaCountdown(cmp.createdAt, 48);
            // 15 business days ≈ 21 calendar days (504 hours)
            const resClock = getSlaCountdown(cmp.createdAt, 21 * 24);

            return (
              <TicketCard key={cmp.id} variant="dark">
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={cmp.status} />
                      {cmp.status === "NEW" && (
                        <StatusBadge
                          status={`48h Ack Clock: ${ackClock.label}`}
                          tone={ackClock.isUrgent ? "danger" : "warning"}
                        />
                      )}
                      {cmp.status !== "RESOLVED" && (
                        <StatusBadge
                          status={`15-Biz-Day Resolution: ${resClock.label}`}
                          tone={resClock.isUrgent ? "danger" : "neutral"}
                        />
                      )}
                    </div>

                    <h2 className="font-mono text-base font-extrabold text-white">
                      {cmp.reference} • {cmp.subject}
                    </h2>
                    <p className="font-mono text-xs text-white/65">
                      Category: {cmp.category} • Reporter: {maskEmail(cmp.reporterEmail)}
                      {cmp.orderReference ? ` • Order: ${cmp.orderReference}` : ""}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {cmp.status === "NEW" && (
                      <button
                        type="button"
                        onClick={() => handleAcknowledgeComplaint(cmp)}
                        className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-400/15 px-3.5 py-2 font-mono text-xs font-bold uppercase text-amber-300"
                      >
                        <Clock className="h-4 w-4" />
                        <span>Acknowledge</span>
                      </button>
                    )}

                    {cmp.status !== "RESOLVED" && (
                      <button
                        type="button"
                        onClick={() => handleResolveComplaint(cmp)}
                        className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#9ee04a] px-3.5 py-2 font-mono text-xs font-extrabold uppercase text-black"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Resolve</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setSelectedComplaint(cmp)}
                      className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-3.5 py-2 font-mono text-xs font-bold uppercase text-white hover:border-[#9ee04a]"
                    >
                      <Eye className="h-4 w-4" />
                      <span>Details</span>
                    </button>
                  </div>
                </div>
              </TicketCard>
            );
          })}
        </div>
      )}

      {/* CONTACT FORM MESSAGES TAB */}
      {tab === "MESSAGES" && (
        <div className="space-y-3">
          {messages.map((msg) => (
            <TicketCard key={msg.id} variant="dark">
              <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge
                      status={msg.status}
                      tone={msg.status === "RESPONDED" ? "success" : "warning"}
                    />
                    <span className="font-mono text-xs text-white/55">
                      {new Date(msg.receivedAt).toLocaleString()}
                    </span>
                  </div>
                  <h2 className="font-mono text-base font-extrabold text-white">{msg.topic}</h2>
                  <p className="font-mono text-xs text-white/70">
                    From: <strong>{msg.senderName}</strong> ({maskEmail(msg.senderEmail)})
                  </p>
                  <p className="text-xs text-white/80 leading-relaxed">{msg.message}</p>
                </div>

                {msg.status === "UNREAD" && (
                  <button
                    type="button"
                    onClick={() => handleMarkMessageResponded(msg)}
                    className="min-h-[44px] shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-[#9ee04a] px-4 py-2 font-mono text-xs font-extrabold uppercase text-black"
                  >
                    <MessageSquare className="h-4 w-4" />
                    <span>Mark Responded</span>
                  </button>
                )}
              </div>
            </TicketCard>
          ))}
        </div>
      )}

      {/* Complaint Detail Side Drawer */}
      <DetailDrawer
        open={Boolean(selectedComplaint)}
        title={selectedComplaint?.reference || "Complaint Details"}
        subtitle="SLA Timeline & Case Notes"
        onClose={() => setSelectedComplaint(null)}
      >
        {selectedComplaint && (
          <div className="space-y-4 font-mono text-xs">
            <div className="rounded-xl border border-white/15 bg-[#141414] p-4 space-y-2">
              <div className="flex justify-between">
                <span className="text-white/50">Status</span>
                <StatusBadge status={selectedComplaint.status} />
              </div>
              <div className="flex justify-between">
                <span className="text-white/50">Category</span>
                <span>{selectedComplaint.category}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/50">Reporter</span>
                <span>{maskEmail(selectedComplaint.reporterEmail)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/50">Submitted</span>
                <span>{new Date(selectedComplaint.createdAt).toLocaleString()}</span>
              </div>
            </div>

            <div className="rounded-xl border border-white/15 bg-[#141414] p-4 space-y-1.5">
              <p className="font-bold uppercase text-[#9ee04a]">
                <LifeBuoy className="mr-1.5 inline h-4 w-4" />
                Description
              </p>
              <p className="text-white/80 leading-relaxed">{selectedComplaint.details}</p>
            </div>
          </div>
        )}
      </DetailDrawer>
    </div>
  );
}