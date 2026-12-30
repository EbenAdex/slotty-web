"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  MessageSquare,
  Plus,
  Send,
  X,
} from "lucide-react";
import { useAuth } from "@/components/shared/AuthProvider";
import { formatApiError } from "@/lib/api-client";
import {
  createSupportConversation,
  formatCategoryLabel,
  formatChatTime,
  getLocalSupportThreads,
  getMySupportConversation,
  getMySupportConversations,
  isEndpointUnavailableError,
  replyToMySupportConversation,
  saveLocalSupportThread,
  SUPPORT_CATEGORY_OPTIONS,
  SupportCategory,
  SupportMessageType,
  SupportThread,
} from "@/lib/support-chat";

interface SupportChatBoxProps {
  mode: "page" | "widget";
  onClose?: () => void;
}

const ORDER_REF_RE = /^SLT-[2-9A-HJ-NP-Z]{10}$/i;

const STATUS_BADGE: Record<SupportThread["status"], string> = {
  NEW: "border-amber-500/35 bg-amber-500/15 text-amber-300",
  ACKNOWLEDGED: "border-sky-500/35 bg-sky-500/15 text-sky-300",
  RESOLVED: "border-[#9ee04a]/35 bg-[#9ee04a]/15 text-[#9ee04a]",
};

export function SupportChatBox({ mode, onClose }: SupportChatBoxProps) {
  const { user } = useAuth();
  const scopeKey = user?.email || "guest";

  const [view, setView] = useState<"list" | "thread" | "new">("new");
  const [threads, setThreads] = useState<SupportThread[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [syncAvailable, setSyncAvailable] = useState(true);

  // New conversation form drafts (avoids stale empty prefill while auth loads)
  const [type, setType] = useState<SupportMessageType>("CONTACT");
  const [category, setCategory] = useState<SupportCategory>("TICKETS");
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [emailDraft, setEmailDraft] = useState<string | null>(null);
  const [orderReference, setOrderReference] = useState("");
  const [subject, setSubject] = useState("");
  const [details, setDetails] = useState("");
  const [website, setWebsite] = useState(""); // Bot honeypot

  const [replyText, setReplyText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement | null>(null);

  const name = nameDraft ?? user?.fullName ?? "";
  const email = emailDraft ?? user?.email ?? "";

  const mergeThreads = useCallback(
    (serverList: SupportThread[], localList: SupportThread[]): SupportThread[] => {
      const byRef = new Map<string, SupportThread>();
      for (const item of localList) byRef.set(item.reference, item);
      for (const item of serverList) byRef.set(item.reference, item);
      return Array.from(byRef.values()).sort(
        (a, b) =>
          new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime()
      );
    },
    []
  );

  // Load conversation list on mount / user change
  useEffect(() => {
    let active = true;

    const load = async () => {
      const local = getLocalSupportThreads(scopeKey);
      let server: SupportThread[] = [];
      let available = true;

      if (user) {
        try {
          server = await getMySupportConversations();
        } catch (err) {
          if (isEndpointUnavailableError(err)) {
            available = false;
          }
        }
      }

      if (!active) return;
      const merged = mergeThreads(server, local);
      setThreads(merged);
      setSyncAvailable(available);
      setLoadingList(false);
      if (merged.length > 0 && view === "new" && !subject && !details) {
        setView("list");
      }
    };

    void load();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopeKey, Boolean(user), mergeThreads]);

  const selected = useMemo(
    () => threads.find((t) => t.id === selectedId) ?? null,
    [threads, selectedId]
  );

  // Poll active synced thread every 8 seconds while visible
  useEffect(() => {
    if (
      !user ||
      !syncAvailable ||
      view !== "thread" ||
      !selected ||
      selected.localOnly ||
      selected.status === "RESOLVED"
    ) {
      return;
    }

    let active = true;
    const poll = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const latest = await getMySupportConversation(selected.id);
        if (!active || !latest) return;
        setThreads((prev) => prev.map((t) => (t.id === latest.id ? latest : t)));
      } catch (err) {
        if (isEndpointUnavailableError(err) && active) {
          setSyncAvailable(false);
        }
      }
    };

    const timer = window.setInterval(() => {
      void poll();
    }, 8_000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [user, syncAvailable, view, selected]);

  const messageCount = selected?.messages.length ?? 0;

  useEffect(() => {
    if (view === "thread") {
      endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [view, selected?.id, messageCount]);

  const handleStartConversation = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusNotice(null);

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedSubject = subject.trim();
    const trimmedDetails = details.trim();
    const trimmedOrderRef = orderReference.trim();

    if (trimmedName.length < 2) {
      setErrorMsg("Please enter your name (at least 2 characters).");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMsg("Please enter a valid email address.");
      return;
    }
    if (trimmedOrderRef && !ORDER_REF_RE.test(trimmedOrderRef)) {
      setErrorMsg("Order reference should look like SLT-7K3M9QX2AB.");
      return;
    }
    if (trimmedSubject.length < 3) {
      setErrorMsg("Please enter a brief subject (at least 3 characters).");
      return;
    }
    if (trimmedDetails.length < 10) {
      setErrorMsg("Please include a little more detail (at least 10 characters).");
      return;
    }

    setSubmitting(true);
    try {
      const receipt = await createSupportConversation(
        {
          type,
          category,
          subject: trimmedSubject,
          details: trimmedDetails,
          name: trimmedName,
          email: trimmedEmail,
          ...(trimmedOrderRef ? { orderReference: trimmedOrderRef.toUpperCase() } : {}),
          website,
        },
        { isAuthenticated: Boolean(user) }
      );

      const nowIso = new Date().toISOString();
      const localThread: SupportThread = {
        id: receipt.reference,
        reference: receipt.reference,
        type,
        category,
        subject: trimmedSubject,
        details: trimmedDetails,
        reporterName: trimmedName,
        reporterEmail: trimmedEmail.toLowerCase(),
        orderReference: trimmedOrderRef ? trimmedOrderRef.toUpperCase() : null,
        status: "NEW",
        acknowledgedAt: null,
        resolvedAt: null,
        resolutionNote: null,
        messages: [
          {
            id: `${receipt.reference}-opening`,
            senderRole: "USER",
            senderName: trimmedName,
            body: trimmedDetails,
            createdAt: nowIso,
          },
        ],
        createdAt: nowIso,
        lastMessageAt: nowIso,
        localOnly: true,
      };

      saveLocalSupportThread(scopeKey, localThread);
      let activeThread = localThread;

      if (user && syncAvailable) {
        try {
          const serverList = await getMySupportConversations();
          const matched = serverList.find((t) => t.reference === receipt.reference);
          if (matched) activeThread = matched;
          setThreads(mergeThreads(serverList, getLocalSupportThreads(scopeKey)));
        } catch (err) {
          if (isEndpointUnavailableError(err)) setSyncAvailable(false);
          setThreads((prev) => [localThread, ...prev]);
        }
      } else {
        setThreads((prev) => [localThread, ...prev]);
      }

      setSubject("");
      setDetails("");
      setOrderReference("");
      setSelectedId(activeThread.id);
      setView("thread");
      setStatusNotice(
        `Sent directly to Slotty Admin Support (${receipt.reference}).`
      );
    } catch (err) {
      setErrorMsg(
        formatApiError(err, "Could not send your message right now. Please try again.")
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendReply = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!selected || selected.status === "RESOLVED") return;
    const msg = replyText.trim();
    if (msg.length < 2) {
      setErrorMsg("Enter at least 2 characters before sending.");
      return;
    }

    setSendingReply(true);
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const updated = await replyToMySupportConversation(selected.id, msg);
      if (updated) {
        setThreads((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      } else {
        const nowIso = new Date().toISOString();
        setThreads((prev) =>
          prev.map((t) =>
            t.id === selected.id
              ? {
                  ...t,
                  lastMessageAt: nowIso,
                  messages: [
                    ...t.messages,
                    {
                      id: `local-reply-${Date.now()}`,
                      senderRole: "USER",
                      senderName: user?.fullName || t.reporterName,
                      body: msg,
                      createdAt: nowIso,
                    },
                  ],
                }
              : t
          )
        );
      }
      setReplyText("");
    } catch (err) {
      if (isEndpointUnavailableError(err)) {
        setSyncAvailable(false);
        setErrorMsg(
          "Live follow-up replies aren't enabled on the server yet. Your original message is already with Slotty Admin."
        );
      } else {
        setErrorMsg(formatApiError(err, "Could not send reply."));
      }
    } finally {
      setSendingReply(false);
    }
  };

  const containerHeight = mode === "widget" ? "h-full" : "min-h-[600px] max-h-[76vh]";
  const canReplyInThread =
    Boolean(user) &&
    syncAvailable &&
    selected !== null &&
    !selected.localOnly &&
    selected.status !== "RESOLVED";

  return (
    <div
      className={`flex flex-col rounded-2xl border border-white/10 bg-[#0d0d0d] overflow-hidden ${containerHeight}`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#111111] px-4 py-3">
        <div className="flex items-center gap-2 min-w-0">
          {view !== "list" && threads.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setView("list");
                setErrorMsg(null);
                setStatusNotice(null);
              }}
              aria-label="Back to conversations"
              className="rounded-lg border border-white/10 p-1.5 text-white/70 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
            </button>
          )}
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold text-white truncate">
              {view === "new"
                ? "New Message to Admin"
                : view === "thread" && selected
                  ? selected.subject
                  : "Slotty Support Chat"}
            </h2>
            <p className="font-mono text-[10px] text-[#9ee04a] truncate">
              Direct to Slotty Admin Support Desk
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {view !== "new" && (
            <button
              type="button"
              onClick={() => {
                setView("new");
                setErrorMsg(null);
                setStatusNotice(null);
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-[#9ee04a] px-2.5 py-1.5 font-mono text-[10px] font-bold text-black hover:opacity-90"
            >
              <Plus className="h-3 w-3" />
              <span>New Chat</span>
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close support chat"
              className="rounded-lg border border-white/10 p-1.5 text-white/60 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Inline notices */}
      {errorMsg && (
        <div className="mx-3 mt-3 flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-2.5 text-xs text-red-300">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {statusNotice && (
        <div className="mx-3 mt-3 flex items-start gap-2 rounded-xl border border-[#9ee04a]/30 bg-[#9ee04a]/10 p-2.5 text-xs text-[#9ee04a]">
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{statusNotice}</span>
        </div>
      )}

      {/* Body */}
      {view === "list" && (
        <div className="flex-1 overflow-y-auto divide-y divide-white/5">
          {loadingList ? (
            <div className="flex items-center justify-center gap-2 p-8 text-xs text-white/55">
              <Loader2 className="h-4 w-4 animate-spin text-[#9ee04a]" />
              <span>Loading your chats...</span>
            </div>
          ) : threads.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <MessageSquare className="h-8 w-8 text-white/25 mx-auto" />
              <p className="text-xs text-white/60">
                No conversations yet. Start a chat and it goes straight to our Admin desk.
              </p>
              <button
                type="button"
                onClick={() => setView("new")}
                className="rounded-xl bg-[#9ee04a] px-4 py-2 text-xs font-extrabold text-black"
              >
                Start a Chat
              </button>
            </div>
          ) : (
            threads.map((item) => {
              const lastMsg = item.messages[item.messages.length - 1];
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(item.id);
                    setView("thread");
                    setErrorMsg(null);
                    setStatusNotice(null);
                  }}
                  className="w-full text-left p-4 hover:bg-white/[0.03] transition"
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="font-mono text-[10px] font-bold text-[#9ee04a]">
                      {item.reference} • {item.type === "COMPLAINT" ? "COMPLAINT" : "ENQUIRY"}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 font-mono text-[9px] font-bold ${STATUS_BADGE[item.status]}`}
                    >
                      {item.status}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-white truncate">{item.subject}</p>
                  <p className="mt-0.5 text-[11px] text-white/55 truncate">
                    {lastMsg
                      ? `${lastMsg.senderRole === "ADMIN" ? "Admin: " : "You: "}${lastMsg.body}`
                      : item.details}
                  </p>
                  <p className="mt-1.5 font-mono text-[10px] text-white/40">
                    {formatCategoryLabel(item.category)} • {formatChatTime(item.lastMessageAt)}
                  </p>
                </button>
              );
            })
          )}
        </div>
      )}

      {view === "thread" && selected && (
        <>
          <div className="border-b border-white/5 bg-[#0f0f0f] px-4 py-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-white/55">
            <span>
              {selected.reference} • {formatCategoryLabel(selected.category)}
              {selected.orderReference ? ` • ${selected.orderReference}` : ""}
            </span>
            <span
              className={`rounded-full border px-2 py-0.5 font-bold ${STATUS_BADGE[selected.status]}`}
            >
              {selected.status}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#080808]">
            {selected.messages.map((msg) => {
              const isUser = msg.senderRole === "USER";
              return (
                <div
                  key={msg.id}
                  className={`flex ${isUser ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm whitespace-pre-wrap break-words ${
                      isUser
                        ? "bg-[#9ee04a] text-black rounded-br-sm"
                        : "bg-[#191919] text-white border border-white/10 rounded-bl-sm"
                    }`}
                  >
                    <div
                      className={`mb-1 flex items-center justify-between gap-3 font-mono text-[9px] ${
                        isUser ? "text-black/65" : "text-white/45"
                      }`}
                    >
                      <span className="font-bold">
                        {isUser ? "You" : msg.senderName || "Slotty Admin"}
                      </span>
                      <span>{formatChatTime(msg.createdAt)}</span>
                    </div>
                    <p className="leading-relaxed">{msg.body}</p>
                  </div>
                </div>
              );
            })}

            {selected.messages.every((m) => m.senderRole === "USER") && (
              <div className="flex justify-start">
                <div className="max-w-[85%] rounded-2xl rounded-bl-sm border border-white/10 bg-[#141414] px-3.5 py-2.5 text-xs text-white/70">
                  <p className="font-mono text-[9px] font-bold text-[#9ee04a] mb-1">
                    Slotty Support Desk
                  </p>
                  <p>
                    Received — your {selected.type === "COMPLAINT" ? "complaint" : "message"} is
                    now in the Admin support queue ({selected.reference}).
                  </p>
                </div>
              </div>
            )}

            {selected.status === "RESOLVED" && (
              <div className="rounded-xl border border-[#9ee04a]/30 bg-[#9ee04a]/10 p-3 text-xs text-[#9ee04a]">
                <p className="font-mono text-[10px] font-bold uppercase mb-1">Resolved</p>
                <p className="text-white/85">
                  {selected.resolutionNote || "This conversation has been marked resolved."}
                </p>
              </div>
            )}
            <div ref={endRef} />
          </div>

          <div className="border-t border-white/10 bg-[#101010] p-3">
            {canReplyInThread ? (
              <form onSubmit={(e) => void handleSendReply(e)} className="flex items-end gap-2">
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
                  placeholder="Write a reply to Admin..."
                  className="flex-1 resize-none rounded-xl border border-white/15 bg-[#171717] px-3 py-2 text-xs sm:text-sm text-white placeholder:text-white/35 focus:border-[#9ee04a] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={sendingReply || replyText.trim().length < 2}
                  className="inline-flex h-[42px] shrink-0 items-center justify-center rounded-xl bg-[#9ee04a] px-3.5 text-black hover:opacity-90 disabled:opacity-40"
                  aria-label="Send reply"
                >
                  {sendingReply ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                </button>
              </form>
            ) : selected.status === "RESOLVED" ? (
              <p className="text-center font-mono text-[11px] text-white/45 py-1">
                Conversation closed. Start a new chat if you need more help.
              </p>
            ) : !user ? (
              <p className="text-center text-xs text-white/60 py-1">
                <Link href="/login?mode=signin" className="text-[#9ee04a] underline font-semibold">
                  Sign in
                </Link>{" "}
                to view live admin replies and continue this chat.
              </p>
            ) : (
              <p className="text-center text-[11px] text-white/50 py-1">
                Message delivered to Admin ({selected.reference}). Live follow-up replies will
                unlock here once server thread sync is enabled.
              </p>
            )}
          </div>
        </>
      )}

      {view === "new" && (
        <form
          onSubmit={(e) => void handleStartConversation(e)}
          className="flex-1 overflow-y-auto p-4 space-y-3"
        >
          {/* Hidden bot honeypot */}
          <input
            type="text"
            name="website"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            className="hidden"
            aria-hidden="true"
          />

          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-[#151515] p-1">
            {(["CONTACT", "COMPLAINT"] as const).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setType(item)}
                className={`rounded-lg py-2 font-mono text-[11px] font-bold uppercase tracking-wider transition ${
                  type === item
                    ? "bg-[#9ee04a] text-black"
                    : "text-white/60 hover:text-white"
                }`}
              >
                {item === "CONTACT" ? "General Enquiry" : "File a Complaint"}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-mono text-[11px] font-bold mb-1">Your Name *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setNameDraft(e.target.value)}
                placeholder="Full name"
                className="w-full rounded-xl border border-white/10 bg-[#151515] px-3 py-2 text-xs text-white placeholder:text-white/35 focus:border-[#9ee04a] focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-mono text-[11px] font-bold mb-1">Email Address *</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmailDraft(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-white/10 bg-[#151515] px-3 py-2 text-xs text-white placeholder:text-white/35 focus:border-[#9ee04a] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-mono text-[11px] font-bold mb-1">Topic *</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as SupportCategory)}
                className="w-full rounded-xl border border-white/10 bg-[#151515] px-3 py-2 text-xs text-white focus:border-[#9ee04a] focus:outline-none"
              >
                {SUPPORT_CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-mono text-[11px] font-bold mb-1">
                Order Reference (Optional)
              </label>
              <input
                type="text"
                value={orderReference}
                onChange={(e) => setOrderReference(e.target.value)}
                placeholder="SLT-7K3M9QX2AB"
                className="w-full rounded-xl border border-white/10 bg-[#151515] px-3 py-2 text-xs text-white placeholder:text-white/35 focus:border-[#9ee04a] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block font-mono text-[11px] font-bold mb-1">Subject *</label>
            <input
              type="text"
              required
              maxLength={150}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Brief summary of your message"
              className="w-full rounded-xl border border-white/10 bg-[#151515] px-3 py-2 text-xs text-white placeholder:text-white/35 focus:border-[#9ee04a] focus:outline-none"
            />
          </div>

          <div>
            <label className="block font-mono text-[11px] font-bold mb-1">Message *</label>
            <textarea
              required
              rows={mode === "widget" ? 3 : 4}
              maxLength={5000}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Tell our Admin team what happened or how we can help..."
              className="w-full resize-none rounded-xl border border-white/10 bg-[#151515] px-3 py-2 text-xs text-white placeholder:text-white/35 focus:border-[#9ee04a] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#9ee04a] py-2.5 text-xs font-extrabold uppercase tracking-wider text-black hover:opacity-90 disabled:opacity-50"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Sending to Admin...</span>
              </>
            ) : (
              <>
                <Send className="h-4 w-4" />
                <span>Start Chat with Admin</span>
              </>
            )}
          </button>
        </form>
      )}
    </div>
  );
}