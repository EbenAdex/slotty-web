"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  LifeBuoy,
  Loader2,
  Lock,
  MessageSquare,
  RefreshCw,
  Search,
  Send,
} from "lucide-react";
import { useAdminConsole } from "@/components/admin/AdminContext";
import { maskEmail } from "@/components/admin/admin-types";
import { TicketCard } from "@/components/admin/TicketCard";
import { formatApiError } from "@/lib/api-client";
import {
  acknowledgeAdminComplaint,
  resolveAdminComplaint,
  resolveAdminContactMessage,
  respondAdminComplaint,
  respondAdminContactMessage,
} from "@/lib/slotty-admin-api";
import {
  formatCategoryLabel,
  formatChatTime,
  getAdminSupportThreads,
  normalizeSupportTicket,
  SupportStatus,
  SupportThread,
} from "@/lib/support-chat";

function getAckSlaLabel(createdAt: string): string {
  const due = new Date(createdAt).getTime() + 48 * 3600 * 1000;
  const diffHours = Math.ceil((due - Date.now()) / (3600 * 1000));
  if (diffHours <= 0) return "48H ACK OVERDUE";
  return `48H ACK: ${diffHours}H LEFT`;
}

function getResolutionSlaLabel(createdAt: string): string {
  const start = new Date(createdAt);
  let added = 0;
  const cursor = new Date(start);
  while (added < 15) {
    cursor.setDate(cursor.getDate() + 1);
    const day = cursor.getDay();
    if (day !== 0 && day !== 6) added += 1;
  }
  const diffDays = Math.ceil((cursor.getTime() - Date.now()) / (86400 * 1000));
  if (diffDays <= 0) return "15-BIZ-DAY OVERDUE";
  return `15-BIZ-DAY: ${diffDays}D LEFT`;
}

const STATUS_STYLES: Record<SupportStatus, string> = {
  NEW: "border-rose-500/40 bg-rose-500/15 text-rose-300",
  ACKNOWLEDGED: "border-amber-500/40 bg-amber-500/15 text-amber-300",
  RESOLVED: "border-[#9ee04a]/40 bg-[#9ee04a]/15 text-[#9ee04a]",
};

export default function AdminSupportPage() {
  const { staffRole, canAccessSection, openActionModal } = useAdminConsole();

  const [threads, setThreads] = useState<SupportThread[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const [typeFilter, setTypeFilter] = useState<"ALL" | "COMPLAINT" | "CONTACT">("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | SupportStatus>("ALL");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileShowThread, setMobileShowThread] = useState(false);

  const [replyText, setReplyText] = useState("");
  const [sending, setSending] = useState(false);
  const [acknowledging, setAcknowledging] = useState(false);

  const endRef = useRef<HTMLDivElement | null>(null);
  const allowed = canAccessSection("support");

  const upsertThread = useCallback((updated: SupportThread | null) => {
    if (!updated) return;
    setThreads((prev) =>
      prev
        .map((t) => (t.id === updated.id ? updated : t))
        .sort((a, b) => {
          if (a.status === "NEW" && b.status !== "NEW") return -1;
          if (b.status === "NEW" && a.status !== "NEW") return 1;
          return (
            new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime()
          );
        })
    );
  }, []);

  const refreshThreads = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const list = await getAdminSupportThreads();
      setThreads(list);
      setErrorMsg(null);
      setSelectedId((prev) =>
        prev && list.some((item) => item.id === prev) ? prev : list[0]?.id ?? null
      );
    } catch (err) {
      setErrorMsg(formatApiError(err, "Could not load support conversations."));
    } finally {
      setLoading(false);
      if (manual) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!allowed) return;
    let active = true;

    const load = async () => {
      try {
        const list = await getAdminSupportThreads();
        if (!active) return;
        setThreads(list);
        setErrorMsg(null);
        setSelectedId((prev) =>
          prev && list.some((item) => item.id === prev) ? prev : list[0]?.id ?? null
        );
      } catch (err) {
        if (!active) return;
        setErrorMsg(formatApiError(err, "Could not load support conversations."));
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void load();
      }
    }, 10_000);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [allowed]);

  const filteredThreads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return threads.filter((t) => {
      if (typeFilter !== "ALL" && t.type !== typeFilter) return false;
      if (statusFilter !== "ALL" && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.reference.toLowerCase().includes(q) ||
        t.subject.toLowerCase().includes(q) ||
        t.reporterName.toLowerCase().includes(q) ||
        t.reporterEmail.toLowerCase().includes(q) ||
        (t.orderReference?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [threads, typeFilter, statusFilter, search]);

  const selected = useMemo(
    () =>
      filteredThreads.find((t) => t.id === selectedId) ??
      threads.find((t) => t.id === selectedId) ??
      null,
    [filteredThreads, threads, selectedId]
  );

  const messageCount = selected?.messages.length ?? 0;

  useEffect(() => {
    if (selected?.id) {
      endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [selected?.id, messageCount]);

  if (!allowed) {
    return (
      <TicketCard variant="dark" perforated={false}>
        <div className="flex items-center gap-3 font-mono text-xs text-rose-300">
          <Lock className="h-5 w-5 shrink-0" />
          <span>
            Role <strong>{staffRole}</strong> does not have access to Support &amp;
            Complaints.
          </span>
        </div>
      </TicketCard>
    );
  }

  const newComplaintsCount = threads.filter(
    (t) => t.type === "COMPLAINT" && t.status === "NEW"
  ).length;
  const newContactsCount = threads.filter(
    (t) => t.type === "CONTACT" && t.status === "NEW"
  ).length;

  const handleSendReply = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!selected || selected.status === "RESOLVED") return;
    const message = replyText.trim();
    if (message.length < 2) {
      setErrorMsg("Enter at least 2 characters before sending.");
      return;
    }

    setSending(true);
    setErrorMsg(null);
    setActionMsg(null);
    try {
      const res =
        selected.type === "COMPLAINT"
          ? await respondAdminComplaint(selected.id, message)
          : await respondAdminContactMessage(selected.id, message);
      upsertThread(normalizeSupportTicket(res));
      setReplyText("");
      setActionMsg(`Reply sent to ${selected.reference}.`);
    } catch (err) {
      setErrorMsg(formatApiError(err, "Could not send reply."));
    } finally {
      setSending(false);
    }
  };

  const handleAcknowledge = async () => {
    if (!selected || selected.type !== "COMPLAINT" || selected.status !== "NEW") return;
    setAcknowledging(true);
    setErrorMsg(null);
    setActionMsg(null);
    try {
      const res = await acknowledgeAdminComplaint(selected.id);
      upsertThread(normalizeSupportTicket(res));
      setActionMsg(`${selected.reference} acknowledged (48h SLA clock stopped).`);
    } catch (err) {
      setErrorMsg(formatApiError(err, "Could not acknowledge complaint."));
    } finally {
      setAcknowledging(false);
    }
  };

  const handleResolve = () => {
    if (!selected || selected.status === "RESOLVED") return;
    const target = selected;
    openActionModal({
      title: `Resolve ${target.type === "COMPLAINT" ? "Complaint" : "Enquiry"} • ${target.reference}`,
      description: `Closes this chat with ${maskEmail(target.reporterEmail)} and saves your resolution note.`,
      confirmLabel: "Mark Resolved",
      tone: "approve",
      requireNote: true,
      noteLabel: "Resolution Note",
      onConfirm: async (note) => {
        const res =
          target.type === "COMPLAINT"
            ? await resolveAdminComplaint(target.id, note)
            : await resolveAdminContactMessage(target.id, note);
        upsertThread(normalizeSupportTicket(res));
        setActionMsg(`${target.reference} marked as resolved.`);
      },
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-wider text-[#9ee04a]">
            Consumer Protection SLA &amp; Live Inbox
          </p>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
            Support Chat Console
          </h1>
        </div>
        <button
          type="button"
          onClick={() => void refreshThreads(true)}
          disabled={refreshing}
          className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 font-mono text-xs font-bold text-white hover:bg-white/10 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {errorMsg && (
        <div className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {actionMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-[#9ee04a]/30 bg-[#9ee04a]/10 p-3 text-xs text-[#9ee04a]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{actionMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 rounded-2xl border border-white/10 bg-[#0d0d0d] overflow-hidden min-h-[620px]">
        {/* Left pane: Conversation List */}
        <div
          className={`${
            mobileShowThread ? "hidden lg:flex" : "flex"
          } lg:col-span-4 flex-col border-b lg:border-b-0 lg:border-r border-white/10 min-h-[620px] max-h-[75vh]`}
        >
          <div className="p-3.5 border-b border-white/10 space-y-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-white/40" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search SUP ref, email, subject..."
                className="w-full rounded-xl border border-white/10 bg-[#161616] pl-9 pr-3 py-2 text-xs text-white placeholder:text-white/35 focus:border-[#9ee04a] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-3 gap-1.5 font-mono text-[10px] font-bold">
              <button
                type="button"
                onClick={() => setTypeFilter("ALL")}
                className={`rounded-lg py-1.5 transition ${
                  typeFilter === "ALL"
                    ? "bg-[#9ee04a] text-black"
                    : "bg-white/5 text-white/65 hover:text-white"
                }`}
              >
                ALL ({threads.length})
              </button>
              <button
                type="button"
                onClick={() => setTypeFilter("COMPLAINT")}
                className={`rounded-lg py-1.5 transition ${
                  typeFilter === "COMPLAINT"
                    ? "bg-[#9ee04a] text-black"
                    : "bg-white/5 text-white/65 hover:text-white"
                }`}
              >
                CMPL ({newComplaintsCount > 0 ? `${newComplaintsCount} new` : "0"})
              </button>
              <button
                type="button"
                onClick={() => setTypeFilter("CONTACT")}
                className={`rounded-lg py-1.5 transition ${
                  typeFilter === "CONTACT"
                    ? "bg-[#9ee04a] text-black"
                    : "bg-white/5 text-white/65 hover:text-white"
                }`}
              >
                INQ ({newContactsCount > 0 ? `${newContactsCount} new` : "0"})
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
              {(["ALL", "NEW", "ACKNOWLEDGED", "RESOLVED"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-full border px-2.5 py-0.5 transition ${
                    statusFilter === st
                      ? "border-[#9ee04a] bg-[#9ee04a]/15 text-[#9ee04a]"
                      : "border-white/10 text-white/55 hover:text-white"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-white/5">
            {loading ? (
              <div className="flex items-center justify-center gap-2 p-8 text-xs text-white/55">
                <Loader2 className="h-4 w-4 animate-spin text-[#9ee04a]" />
                <span>Loading support inbox...</span>
              </div>
            ) : filteredThreads.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <LifeBuoy className="h-7 w-7 text-white/25 mx-auto" />
                <p className="text-xs text-white/50">No conversations match this filter.</p>
              </div>
            ) : (
              filteredThreads.map((item) => {
                const isSelected = selected?.id === item.id;
                const lastMsg = item.messages[item.messages.length - 1];
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(item.id);
                      setMobileShowThread(true);
                      setActionMsg(null);
                    }}
                    className={`w-full text-left p-3.5 transition ${
                      isSelected
                        ? "bg-[#9ee04a]/10 border-l-2 border-[#9ee04a]"
                        : "hover:bg-white/[0.03]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-mono text-[10px] font-bold text-[#9ee04a]">
                        {item.reference} • {item.type === "COMPLAINT" ? "COMPLAINT" : "ENQUIRY"}
                      </span>
                      <span
                        className={`rounded-full border px-1.5 py-0.5 font-mono text-[9px] font-bold ${STATUS_STYLES[item.status]}`}
                      >
                        {item.status}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-white truncate">{item.subject}</p>
                    <p className="mt-0.5 text-[11px] text-white/55 truncate">
                      {lastMsg
                        ? `${lastMsg.senderRole === "ADMIN" ? "Admin: " : ""}${lastMsg.body}`
                        : item.details}
                    </p>
                    <div className="mt-2 flex items-center justify-between gap-2 font-mono text-[10px] text-white/40">
                      <span className="truncate">{item.reporterName}</span>
                      <span className="shrink-0">{formatChatTime(item.lastMessageAt)}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right pane: Active Chat Thread */}
        <div
          className={`${
            mobileShowThread ? "flex" : "hidden lg:flex"
          } lg:col-span-8 flex-col min-h-[620px] max-h-[75vh]`}
        >
          {!selected ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2">
              <MessageSquare className="h-9 w-9 text-white/20" />
              <p className="text-sm font-bold text-white/75">Select a conversation</p>
              <p className="text-xs text-white/45 max-w-xs">
                Complaints and general enquiries sent from user pages appear here for direct
                Admin replies.
              </p>
            </div>
          ) : (
            <>
              {/* Thread header */}
              <div className="p-4 border-b border-white/10 space-y-3 bg-[#101010]">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => setMobileShowThread(false)}
                      aria-label="Back to conversations"
                      className="lg:hidden mt-0.5 rounded-lg border border-white/10 p-1.5 text-white/70 hover:text-white"
                    >
                      <ArrowLeft className="h-4 w-4" />
                    </button>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="font-mono text-[11px] font-bold text-[#9ee04a]">
                          {selected.reference}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold ${STATUS_STYLES[selected.status]}`}
                        >
                          {selected.status}
                        </span>
                        {selected.type === "COMPLAINT" && selected.status === "NEW" && (
                          <span className="rounded-full border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 font-mono text-[10px] text-rose-300">
                            {getAckSlaLabel(selected.createdAt)}
                          </span>
                        )}
                        {selected.type === "COMPLAINT" && selected.status !== "RESOLVED" && (
                          <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-[10px] text-white/65">
                            {getResolutionSlaLabel(selected.createdAt)}
                          </span>
                        )}
                      </div>
                      <h2 className="text-base font-extrabold text-white break-words">
                        {selected.subject}
                      </h2>
                      <p className="mt-0.5 font-mono text-[11px] text-white/55">
                        {selected.reporterName} • {maskEmail(selected.reporterEmail)} •{" "}
                        {formatCategoryLabel(selected.category)}
                        {selected.orderReference ? ` • Order: ${selected.orderReference}` : ""}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
                    {selected.type === "COMPLAINT" && selected.status === "NEW" && (
                      <button
                        type="button"
                        onClick={() => void handleAcknowledge()}
                        disabled={acknowledging}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 font-mono text-[11px] font-bold text-amber-300 hover:bg-amber-500/25 disabled:opacity-50"
                      >
                        {acknowledging ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Clock className="h-3.5 w-3.5" />
                        )}
                        <span>Acknowledge</span>
                      </button>
                    )}
                    {selected.status !== "RESOLVED" && (
                      <button
                        type="button"
                        onClick={handleResolve}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#9ee04a] px-3 py-1.5 font-mono text-[11px] font-bold text-black hover:opacity-90"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Resolve</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Chat messages */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#080808]">
                {selected.messages.map((msg) => {
                  const isAdmin = msg.senderRole === "ADMIN";
                  return (
                    <div
                      key={msg.id}
                      className={`flex ${isAdmin ? "justify-end" : "justify-start"}`}
                    >
                      <div
                        className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm whitespace-pre-wrap break-words ${
                          isAdmin
                            ? "bg-[#9ee04a] text-black rounded-br-sm"
                            : "bg-[#1a1a1a] text-white border border-white/10 rounded-bl-sm"
                        }`}
                      >
                        <div
                          className={`mb-1 flex items-center justify-between gap-4 font-mono text-[10px] ${
                            isAdmin ? "text-black/65" : "text-white/45"
                          }`}
                        >
                          <span className="font-bold">
                            {isAdmin ? msg.senderName || "Slotty Admin" : selected.reporterName}
                          </span>
                          <span>{formatChatTime(msg.createdAt)}</span>
                        </div>
                        <p className="leading-relaxed">{msg.body}</p>
                      </div>
                    </div>
                  );
                })}

                {selected.status === "RESOLVED" && (
                  <div className="rounded-xl border border-[#9ee04a]/30 bg-[#9ee04a]/10 p-3 text-xs text-[#9ee04a]">
                    <p className="font-mono text-[10px] font-bold uppercase tracking-wider mb-1">
                      Conversation Resolved
                    </p>
                    <p className="text-white/85">
                      {selected.resolutionNote || "This support thread has been closed."}
                    </p>
                  </div>
                )}
                <div ref={endRef} />
              </div>

              {/* Reply composer */}
              <form
                onSubmit={(e) => void handleSendReply(e)}
                className="border-t border-white/10 bg-[#101010] p-3"
              >
                {selected.status === "RESOLVED" ? (
                  <p className="py-2 text-center font-mono text-xs text-white/45">
                    This thread is resolved and closed to further replies.
                  </p>
                ) : (
                  <div className="flex items-end gap-2">
                    <textarea
                      rows={2}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          void handleSendReply();
                        }
                      }}
                      maxLength={5000}
                      placeholder={`Reply to ${selected.reporterName}... (Enter to send, Shift+Enter for new line)`}
                      className="flex-1 resize-none rounded-xl border border-white/15 bg-[#171717] px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-[#9ee04a] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={sending || replyText.trim().length < 2}
                      className="inline-flex h-[46px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#9ee04a] px-4 text-xs font-extrabold text-black hover:opacity-90 disabled:opacity-40"
                    >
                      {sending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Send className="h-4 w-4" />
                      )}
                      <span className="hidden sm:inline">Send</span>
                    </button>
                  </div>
                )}
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}