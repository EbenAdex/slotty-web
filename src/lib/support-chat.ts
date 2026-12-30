import { ApiError, apiRequest } from "@/lib/api-client";
import {
  getAdminComplaints,
  getAdminContactMessages,
} from "@/lib/slotty-admin-api";

export type SupportMessageType = "CONTACT" | "COMPLAINT";
export type SupportStatus = "NEW" | "ACKNOWLEDGED" | "RESOLVED";
export type SupportCategory =
  | "PAYMENT"
  | "TICKETS"
  | "REFUND"
  | "EVENT"
  | "HOST"
  | "ACCOUNT"
  | "PRIVACY"
  | "PARTNERSHIP"
  | "OTHER";

export const SUPPORT_CATEGORY_OPTIONS: { value: SupportCategory; label: string }[] = [
  { value: "TICKETS", label: "Tickets & Check-in" },
  { value: "PAYMENT", label: "Payment & Paystack Verification" },
  { value: "REFUND", label: "Refunds & Cancellations" },
  { value: "EVENT", label: "Event Listing Issue" },
  { value: "HOST", label: "Host Onboarding & Payouts" },
  { value: "ACCOUNT", label: "Account & Login" },
  { value: "PRIVACY", label: "Privacy / NDPA Data Request" },
  { value: "PARTNERSHIP", label: "Partnerships & Media" },
  { value: "OTHER", label: "Other Enquiry" },
];

export interface ChatMessage {
  id: string;
  senderRole: "USER" | "ADMIN";
  senderName?: string;
  body: string;
  createdAt: string;
}

export interface SupportThread {
  id: string;
  reference: string;
  type: SupportMessageType;
  category: SupportCategory | string;
  subject: string;
  details: string;
  reporterName: string;
  reporterEmail: string;
  orderReference: string | null;
  status: SupportStatus;
  acknowledgedAt: string | null;
  resolvedAt: string | null;
  resolutionNote: string | null;
  messages: ChatMessage[];
  createdAt: string;
  lastMessageAt: string;
  localOnly?: boolean;
}

export interface CreateSupportPayload {
  type: SupportMessageType;
  category: SupportCategory;
  subject: string;
  details: string;
  name: string;
  email: string;
  orderReference?: string;
  website?: string;
}

function toIsoString(val: unknown): string {
  if (typeof val === "string" && val.trim()) return val;
  if (val instanceof Date) return val.toISOString();
  return new Date().toISOString();
}

export function normalizeSupportTicket(raw: unknown): SupportThread | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = String(r.id ?? r._id ?? r.reference ?? "");
  if (!id) return null;

  const createdAt = toIsoString(r.createdAt);
  const details = typeof r.details === "string" ? r.details : "";
  const reporterName =
    typeof r.reporterName === "string" && r.reporterName.trim()
      ? r.reporterName
      : "User";

  let messages: ChatMessage[] = [];

  if (Array.isArray(r.messages) && r.messages.length > 0) {
    messages = r.messages
      .map((item, idx): ChatMessage | null => {
        if (!item || typeof item !== "object") return null;
        const m = item as Record<string, unknown>;
        const body =
          typeof m.body === "string"
            ? m.body
            : typeof m.message === "string"
              ? m.message
              : "";
        if (!body.trim()) return null;
        const role = m.senderRole === "ADMIN" ? "ADMIN" : "USER";
        return {
          id: String(m.id ?? m._id ?? `${id}-msg-${idx}`),
          senderRole: role,
          senderName:
            typeof m.senderName === "string" && m.senderName.trim()
              ? m.senderName
              : role === "ADMIN"
                ? "Slotty Admin"
                : reporterName,
          body,
          createdAt: toIsoString(m.createdAt ?? m.at ?? createdAt),
        };
      })
      .filter((x): x is ChatMessage => x !== null);
  } else {
    if (details.trim()) {
      messages.push({
        id: `${id}-opening`,
        senderRole: "USER",
        senderName: reporterName,
        body: details,
        createdAt,
      });
    }
    if (Array.isArray(r.responses)) {
      r.responses.forEach((resp, idx) => {
        if (!resp || typeof resp !== "object") return;
        const item = resp as Record<string, unknown>;
        const body = typeof item.message === "string" ? item.message : "";
        if (!body.trim()) return;
        messages.push({
          id: `${id}-resp-${idx}`,
          senderRole: "ADMIN",
          senderName: "Slotty Admin",
          body,
          createdAt: toIsoString(item.at ?? item.createdAt ?? createdAt),
        });
      });
    }
  }

  messages.sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  const lastMessageAt =
    messages.length > 0 ? messages[messages.length - 1].createdAt : createdAt;

  const statusRaw = String(r.status ?? "NEW").toUpperCase();
  const status: SupportStatus =
    statusRaw === "ACKNOWLEDGED" || statusRaw === "RESOLVED" ? statusRaw : "NEW";

  const type: SupportMessageType =
    String(r.type ?? "CONTACT").toUpperCase() === "COMPLAINT"
      ? "COMPLAINT"
      : "CONTACT";

  return {
    id,
    reference: String(r.reference ?? id),
    type,
    category: String(r.category ?? "OTHER"),
    subject: String(r.subject ?? "Support request"),
    details,
    reporterName,
    reporterEmail: String(r.reporterEmail ?? ""),
    orderReference: typeof r.orderReference === "string" ? r.orderReference : null,
    status,
    acknowledgedAt: r.acknowledgedAt ? toIsoString(r.acknowledgedAt) : null,
    resolvedAt: r.resolvedAt ? toIsoString(r.resolvedAt) : null,
    resolutionNote: typeof r.resolutionNote === "string" ? r.resolutionNote : null,
    messages,
    createdAt,
    lastMessageAt,
  };
}

export function normalizeSupportList(payload: unknown): SupportThread[] {
  const list = Array.isArray(payload)
    ? payload
    : payload && typeof payload === "object" && Array.isArray((payload as { items?: unknown }).items)
      ? (payload as { items: unknown[] }).items
      : [];

  return list
    .map(normalizeSupportTicket)
    .filter((x): x is SupportThread => x !== null)
    .sort(
      (a, b) =>
        new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime()
    );
}

export function createSupportConversation(
  payload: CreateSupportPayload,
  opts: { isAuthenticated: boolean }
) {
  return apiRequest<{ reference: string }>("/api/v1/support/messages", {
    method: "POST",
    skipAuth: !opts.isAuthenticated,
    body: payload,
  });
}

export async function getMySupportConversations(): Promise<SupportThread[]> {
  const res = await apiRequest<unknown>("/api/v1/support/messages/me");
  return normalizeSupportList(res);
}

export async function getMySupportConversation(
  id: string
): Promise<SupportThread | null> {
  const res = await apiRequest<unknown>(
    `/api/v1/support/messages/me/${encodeURIComponent(id)}`
  );
  return normalizeSupportTicket(res);
}

export async function replyToMySupportConversation(
  id: string,
  message: string
): Promise<SupportThread | null> {
  const res = await apiRequest<unknown>(
    `/api/v1/support/messages/${encodeURIComponent(id)}/replies`,
    {
      method: "POST",
      body: { message: message.trim() },
    }
  );
  return normalizeSupportTicket(res);
}

export function isEndpointUnavailableError(err: unknown): boolean {
  return (
    err instanceof ApiError &&
    (err.status === 404 || err.status === 405 || err.status === 501)
  );
}

export async function getAdminSupportThreads(): Promise<SupportThread[]> {
  const [complaintsRes, contactsRes] = await Promise.all([
    getAdminComplaints({ limit: 50 }),
    getAdminContactMessages({ limit: 50 }),
  ]);

  const complaints = normalizeSupportList(complaintsRes);
  const contacts = normalizeSupportList(contactsRes);

  return [...complaints, ...contacts].sort((a, b) => {
    // Keep NEW items first, then most recently active
    if (a.status === "NEW" && b.status !== "NEW") return -1;
    if (b.status === "NEW" && a.status !== "NEW") return 1;
    return (
      new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime()
    );
  });
}

export function formatCategoryLabel(category: string): string {
  return (
    SUPPORT_CATEGORY_OPTIONS.find((opt) => opt.value === category)?.label ??
    category
  );
}

export function formatChatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  if (sameDay) {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  return date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// Local browser fallback so users immediately see messages they sent as chat bubbles
const LOCAL_STORAGE_PREFIX = "slotty_support_threads_v1:";

export function getLocalSupportThreads(scopeKey: string): SupportThread[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(
      `${LOCAL_STORAGE_PREFIX}${scopeKey.toLowerCase()}`
    );
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as SupportThread[];
  } catch {
    return [];
  }
}

export function saveLocalSupportThread(
  scopeKey: string,
  thread: SupportThread
): void {
  if (typeof window === "undefined") return;
  try {
    const existing = getLocalSupportThreads(scopeKey).filter(
      (t) => t.reference !== thread.reference && t.id !== thread.id
    );
    const next = [thread, ...existing].slice(0, 20);
    window.localStorage.setItem(
      `${LOCAL_STORAGE_PREFIX}${scopeKey.toLowerCase()}`,
      JSON.stringify(next)
    );
  } catch {
    // Ignore storage quota errors
  }
}