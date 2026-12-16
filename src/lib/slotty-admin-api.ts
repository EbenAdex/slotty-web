import { apiRequest } from "@/lib/api-client";
import { downloadProtectedFile } from "@/lib/download-file";

// ─── Dashboard ────────────────────────────────────────────────────────────────

export interface AdminDashboardResponse {
  users: {
    totalUsers: number;
    newToday: number;
    newThisWeek: number;
    newThisMonth: number;
    attendeesOnly: number;
    hostsOnly: number;
    attendeesAndHosts: number;
    bySource: Record<string, number>;
  };
  growth: Array<{ date: string; newUsers: number }>;
  visitors: Array<{ date: string; uniqueVisitors: number }>;
  visitorConversionRate: number | null;
  totalEvents: number;
  liveEvents: number;
  ticketsSold: number;
  grossSalesMinor: number;
  slottyFeeRevenueMinor: number;
  refundedMinor: number;
  issuedRefundsMinor: number;
  soldOutEvents: number;
  anonymousVisitorsTotal: number;
  dailySeries: Array<{
    date: string;
    grossSalesMinor: number;
    feeRevenueMinor: number;
    ordersPaid: number;
    newSignups: number;
  }>;
  generatedAt: string;
  pending: {
    capacityRequests: number;
    hostVerifications: number;
    reportedEvents: number;
    refundRequests: number;
    approvals: number;
    dataRequests: number;
    disputesAwaitingEvidence: number;
    breachesAwaitingNdpc: number;
    newComplaints: number;
    newContactMessages: number;
  };
}

export function getAdminDashboard(days = 30) {
  return apiRequest<AdminDashboardResponse>(
    `/api/v1/admin/dashboard?days=${encodeURIComponent(String(days))}`
  );
}

// ─── Users & NDPR Data Subject Requests ───────────────────────────────────────

export function searchAdminUsers(params?: {
  q?: string;
  status?: string;
  role?: string;
  joinSource?: string;
  page?: number;
  limit?: number;
}) {
  const qs = new URLSearchParams();
  if (params?.q) qs.set("q", params.q);
  if (params?.status) qs.set("status", params.status);
  if (params?.role) qs.set("role", params.role);
  if (params?.joinSource) qs.set("joinSource", params.joinSource);
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiRequest<unknown>(`/api/v1/admin/users${suffix}`);
}

export function exportAdminUsersCsv() {
  return downloadProtectedFile(
    "/api/v1/admin/users/export.csv",
    `slotty-users-${new Date().toISOString().slice(0, 10)}.csv`
  );
}

export function getAdminUserDetail(userId: string) {
  return apiRequest<unknown>(`/api/v1/admin/users/${encodeURIComponent(userId)}`);
}

export function suspendAdminUser(userId: string, reason: string) {
  return apiRequest(`/api/v1/admin/users/${encodeURIComponent(userId)}/suspend`, {
    method: "POST",
    body: { reason },
  });
}

export function reactivateAdminUser(userId: string) {
  return apiRequest(`/api/v1/admin/users/${encodeURIComponent(userId)}/reactivate`, {
    method: "POST",
  });
}

export function updateAdminUserName(userId: string, fullName: string) {
  return apiRequest(`/api/v1/admin/users/${encodeURIComponent(userId)}/name`, {
    method: "PATCH",
    body: { fullName },
  });
}

export function getAdminDataRequests(status?: string) {
  const suffix = status ? `?status=${encodeURIComponent(status)}` : "";
  return apiRequest<unknown>(`/api/v1/admin/data-requests${suffix}`);
}

export function handleAdminDataRequest(
  requestId: string,
  payload: { status: string; note?: string }
) {
  return apiRequest(
    `/api/v1/admin/data-requests/${encodeURIComponent(requestId)}/handle`,
    {
      method: "POST",
      body: payload,
    }
  );
}

export function exportAdminUserData(userId: string) {
  return downloadProtectedFile(
    `/api/v1/admin/data-requests/users/${encodeURIComponent(userId)}/export`,
    `slotty-ndpr-export-${userId.slice(-6)}.json`
  );
}

export function getAdminPrivacyConsents(params?: {
  page?: number;
  limit?: number;
  order?: "asc" | "desc";
  userId?: string;
  email?: string;
  type?: "ANALYTICS" | "MARKETING" | "TERMS_OF_SERVICE" | "PRIVACY_POLICY";
  granted?: "true" | "false";
}) {
  const qs = new URLSearchParams();
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  if (params?.order) qs.set("order", params.order);
  if (params?.userId) qs.set("userId", params.userId);
  if (params?.email) qs.set("email", params.email);
  if (params?.type) qs.set("type", params.type);
  if (params?.granted) qs.set("granted", params.granted);
  const query = qs.toString();
  return apiRequest<unknown>(`/api/v1/admin/privacy/consents${query ? `?${query}` : ""}`);
}

// ─── NDPC Data Breaches ───────────────────────────────────────────────────────

export function getAdminBreaches(params?: {
  status?: "OPEN" | "CLOSED";
  page?: number;
  limit?: number;
}) {
  const qs = new URLSearchParams();
  if (params?.status) qs.set("status", params.status);
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiRequest<unknown>(`/api/v1/admin/privacy/breaches${suffix}`);
}

export function createAdminBreach(payload: {
  title: string;
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL" | string;
  affectedUsersCount: number;
  detectedAt: string;
  summary: string;
  note?: string;
}) {
  return apiRequest("/api/v1/admin/privacy/breaches", {
    method: "POST",
    body: payload,
  });
}

export function addAdminBreachNote(id: string, note: string) {
  return apiRequest(`/api/v1/admin/privacy/breaches/${encodeURIComponent(id)}/notes`, {
    method: "POST",
    body: { note },
  });
}

export function markAdminBreachNdpcNotified(
  id: string,
  payload: { reportedAt?: string; reference?: string; note: string }
) {
  return apiRequest(
    `/api/v1/admin/privacy/breaches/${encodeURIComponent(id)}/ndpc-notified`,
    {
      method: "POST",
      body: payload,
    }
  );
}

export function closeAdminBreach(
  id: string,
  payload: { note: string; ndpcNotRequiredReason?: string }
) {
  return apiRequest(`/api/v1/admin/privacy/breaches/${encodeURIComponent(id)}/close`, {
    method: "POST",
    body: payload,
  });
}

// ─── Hosts & Events Moderation ────────────────────────────────────────────────

export function getAdminHosts(params?: {
  verificationStatus?: string;
  q?: string;
  page?: number;
  limit?: number;
}) {
  const qs = new URLSearchParams();
  if (params?.verificationStatus) qs.set("verificationStatus", params.verificationStatus);
  if (params?.q) qs.set("q", params.q);
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiRequest<unknown>(`/api/v1/admin/hosts${suffix}`);
}

export function verifyAdminHost(
  hostId: string,
  payload: { decision: "APPROVE" | "REJECT"; note?: string }
) {
  return apiRequest(
    `/api/v1/admin/hosts/${encodeURIComponent(hostId)}/verification`,
    {
      method: "POST",
      body: payload,
    }
  );
}

export function updateAdminHostLimits(
  hostId: string,
  payload: {
    maxCapacityOverride?: number | null;
    earlyPayoutEnabled?: boolean;
    instantSettlement?: boolean;
    note?: string;
    maxEventCapacity?: number;
    earlyPayoutEligible?: boolean;
  }
) {
  const body: Record<string, unknown> = {};
  if (payload.maxCapacityOverride !== undefined) {
    body.maxCapacityOverride = payload.maxCapacityOverride;
  } else if (payload.maxEventCapacity !== undefined) {
    body.maxCapacityOverride = payload.maxEventCapacity;
  }
  if (payload.earlyPayoutEnabled !== undefined) {
    body.earlyPayoutEnabled = payload.earlyPayoutEnabled;
  } else if (payload.earlyPayoutEligible !== undefined) {
    body.earlyPayoutEnabled = payload.earlyPayoutEligible;
  }
  if (payload.instantSettlement !== undefined) {
    body.instantSettlement = payload.instantSettlement;
  }
  if (payload.note !== undefined) {
    body.note = payload.note;
  }

  return apiRequest(`/api/v1/admin/hosts/${encodeURIComponent(hostId)}/limits`, {
    method: "PATCH",
    body,
  });
}

export function suspendAdminHost(
  hostId: string,
  payload: { reason: string; refundBuyers?: boolean }
) {
  return apiRequest(`/api/v1/admin/hosts/${encodeURIComponent(hostId)}/suspend`, {
    method: "POST",
    body: payload,
  });
}

export function unsuspendAdminHost(hostId: string, note: string) {
  return apiRequest(`/api/v1/admin/hosts/${encodeURIComponent(hostId)}/unsuspend`, {
    method: "POST",
    body: { note },
  });
}

export function getAdminEventDetail(eventId: string) {
  return apiRequest<unknown>(`/api/v1/admin/events/${encodeURIComponent(eventId)}`);
}

export function suspendAdminEvent(
  eventId: string,
  payload: { reason: string; refundBuyers?: boolean }
) {
  return apiRequest(`/api/v1/admin/events/${encodeURIComponent(eventId)}/suspend`, {
    method: "POST",
    body: payload,
  });
}

export function unsuspendAdminEvent(eventId: string) {
  return apiRequest(`/api/v1/admin/events/${encodeURIComponent(eventId)}/unsuspend`, {
    method: "POST",
  });
}

export function cancelAdminEvent(eventId: string, reason: string) {
  return apiRequest(`/api/v1/admin/events/${encodeURIComponent(eventId)}/cancel`, {
    method: "POST",
    body: { reason },
  });
}

// ─── Orders, Escrow Payouts, Refunds, Disputes & Second-Approvals ─────────────

export function getAdminOrders(params?: {
  status?: string;
  search?: string;
  page?: number;
  limit?: number;
}) {
  const qs = new URLSearchParams();
  if (params?.status) qs.set("status", params.status);
  if (params?.search) qs.set("search", params.search);
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiRequest<unknown>(`/api/v1/admin/orders${suffix}`);
}

export function reconcileAdminOrder(orderId: string, note: string) {
  return apiRequest(`/api/v1/admin/orders/${encodeURIComponent(orderId)}/reconcile`, {
    method: "POST",
    body: { note },
  });
}

export function getAdminTransactions(params?: { status?: string; q?: string }) {
  return getAdminOrders({ status: params?.status, search: params?.q });
}

export function getAdminPayouts(params?: {
  status?: string;
  hostId?: string;
  page?: number;
  limit?: number;
}) {
  const qs = new URLSearchParams();
  if (params?.status) qs.set("status", params.status);
  if (params?.hostId) qs.set("hostId", params.hostId);
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiRequest<unknown>(`/api/v1/admin/payouts${suffix}`);
}

export function getAdminHostPayoutBalance(hostId: string) {
  return apiRequest<unknown>(
    `/api/v1/admin/payouts/hosts/${encodeURIComponent(hostId)}/balance`
  );
}

export function decideAdminPayout(
  payoutId: string,
  payload: { decision: "APPROVE" | "REJECT"; note?: string; reason?: string }
) {
  return apiRequest(`/api/v1/admin/payouts/${encodeURIComponent(payoutId)}/decision`, {
    method: "POST",
    body: {
      decision: payload.decision,
      note: payload.note ?? payload.reason,
    },
  });
}

export function approveAdminPayout(payoutId: string, note?: string) {
  return apiRequest(`/api/v1/admin/payouts/${encodeURIComponent(payoutId)}/approve`, {
    method: "POST",
    body: note ? { note } : {},
  });
}

export function rejectAdminPayout(payoutId: string, note?: string) {
  return apiRequest(`/api/v1/admin/payouts/${encodeURIComponent(payoutId)}/reject`, {
    method: "POST",
    body: note ? { note } : {},
  });
}

export function getAdminRefunds(params?: {
  status?: string;
  page?: number;
  limit?: number;
}) {
  const qs = new URLSearchParams();
  if (params?.status) qs.set("status", params.status);
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiRequest<unknown>(`/api/v1/admin/refunds${suffix}`);
}

export function decideAdminRefund(
  refundId: string,
  payload: {
    decision: "APPROVE" | "REJECT";
    note?: string;
    hostVerified?: boolean;
    hostVerificationNote?: string;
    coverShortfall?: boolean;
  }
) {
  return apiRequest(`/api/v1/admin/refunds/${encodeURIComponent(refundId)}/decision`, {
    method: "POST",
    body: payload,
  });
}

export function retryAdminRefund(refundId: string) {
  return apiRequest(`/api/v1/admin/refunds/${encodeURIComponent(refundId)}/retry`, {
    method: "POST",
  });
}

export function getAdminDisputes(params?: {
  status?: string;
  page?: number;
  limit?: number;
}) {
  const qs = new URLSearchParams();
  if (params?.status) qs.set("status", params.status);
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiRequest<unknown>(`/api/v1/admin/disputes${suffix}`);
}

export function syncAdminDisputes() {
  return apiRequest<{ synced: number }>("/api/v1/admin/disputes/sync", {
    method: "POST",
  });
}

export function getAdminDisputeDetail(id: string) {
  return apiRequest<unknown>(`/api/v1/admin/disputes/${encodeURIComponent(id)}`);
}

export function submitAdminDisputeEvidence(id: string, note: string) {
  return apiRequest(`/api/v1/admin/disputes/${encodeURIComponent(id)}/evidence`, {
    method: "POST",
    body: { note },
  });
}

export function getAdminApprovals(status?: string) {
  const suffix = status ? `?status=${encodeURIComponent(status)}` : "";
  return apiRequest<unknown>(`/api/v1/admin/approvals${suffix}`);
}

export function decideAdminApproval(
  approvalId: string,
  payload: { decision: "APPROVE" | "REJECT"; note?: string }
) {
  return apiRequest(
    `/api/v1/admin/approvals/${encodeURIComponent(approvalId)}/decision`,
    {
      method: "POST",
      body: payload,
    }
  );
}

// ─── Support, Complaints & Contact Messages ───────────────────────────────────

export function getAdminComplaints(params?: {
  status?: string;
  page?: number;
  limit?: number;
}) {
  const qs = new URLSearchParams();
  if (params?.status) qs.set("status", params.status);
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiRequest<unknown>(`/api/v1/admin/complaints${suffix}`);
}

export function acknowledgeAdminComplaint(id: string, message?: string) {
  return apiRequest(`/api/v1/admin/complaints/${encodeURIComponent(id)}/acknowledge`, {
    method: "POST",
    body: message?.trim() ? { message: message.trim() } : {},
  });
}

export function respondAdminComplaint(id: string, message: string) {
  return apiRequest(`/api/v1/admin/complaints/${encodeURIComponent(id)}/respond`, {
    method: "POST",
    body: { message },
  });
}

export function resolveAdminComplaint(id: string, note: string) {
  return apiRequest(`/api/v1/admin/complaints/${encodeURIComponent(id)}/resolve`, {
    method: "POST",
    body: { note },
  });
}

export function getAdminContactMessages(params?: {
  status?: string;
  page?: number;
  limit?: number;
}) {
  const qs = new URLSearchParams();
  if (params?.status) qs.set("status", params.status);
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiRequest<unknown>(`/api/v1/admin/contact-messages${suffix}`);
}

export function respondAdminContactMessage(id: string, message: string) {
  return apiRequest(
    `/api/v1/admin/contact-messages/${encodeURIComponent(id)}/respond`,
    {
      method: "POST",
      body: { message },
    }
  );
}

export function resolveAdminContactMessage(id: string, note: string) {
  return apiRequest(
    `/api/v1/admin/contact-messages/${encodeURIComponent(id)}/resolve`,
    {
      method: "POST",
      body: { note },
    }
  );
}

// ─── Platform Settings & CMS (Categories, Cities, Banners) ───────────────────

export function getAdminSettings() {
  return apiRequest<Record<string, unknown>>("/api/v1/admin/settings");
}

export function patchAdminFeeSettings(payload: Record<string, unknown>) {
  return apiRequest("/api/v1/admin/settings/fees", {
    method: "PATCH",
    body: payload,
  });
}

export function patchAdminPayoutSettings(payload: Record<string, unknown>) {
  return apiRequest("/api/v1/admin/settings/payouts", {
    method: "PATCH",
    body: payload,
  });
}

export function patchAdminHostLimitSettings(payload: Record<string, unknown>) {
  return apiRequest("/api/v1/admin/settings/host-limits", {
    method: "PATCH",
    body: payload,
  });
}

export function patchAdminModerationSettings(payload: Record<string, unknown>) {
  return apiRequest("/api/v1/admin/settings/moderation", {
    method: "PATCH",
    body: payload,
  });
}

export function patchAdminRefundSettings(payload: Record<string, unknown>) {
  return apiRequest("/api/v1/admin/settings/refunds", {
    method: "PATCH",
    body: payload,
  });
}

export function patchAdminCheckoutSettings(payload: Record<string, unknown>) {
  return apiRequest("/api/v1/admin/settings/checkout", {
    method: "PATCH",
    body: payload,
  });
}

export function getAdminCategories() {
  return apiRequest<unknown>("/api/v1/admin/categories");
}

export function createAdminCategory(payload: { name: string; slug?: string }) {
  return apiRequest("/api/v1/admin/categories", { method: "POST", body: payload });
}

export function updateAdminCategory(id: string, payload: Record<string, unknown>) {
  return apiRequest(`/api/v1/admin/categories/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: payload,
  });
}

export function deleteAdminCategory(id: string) {
  return apiRequest(`/api/v1/admin/categories/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function getAdminCities() {
  return apiRequest<unknown>("/api/v1/admin/cities");
}

export function createAdminCity(payload: {
  name: string;
  state?: string;
  isActive?: boolean;
}) {
  return apiRequest("/api/v1/admin/cities", { method: "POST", body: payload });
}

export function updateAdminCity(id: string, payload: Record<string, unknown>) {
  return apiRequest(`/api/v1/admin/cities/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: payload,
  });
}

export function getAdminBanners() {
  return apiRequest<unknown>("/api/v1/admin/banners");
}

export function createAdminBanner(payload: Record<string, unknown>) {
  return apiRequest("/api/v1/admin/banners", { method: "POST", body: payload });
}

export function updateAdminBanner(id: string, payload: Record<string, unknown>) {
  return apiRequest(`/api/v1/admin/banners/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: payload,
  });
}

export function deleteAdminBanner(id: string) {
  return apiRequest(`/api/v1/admin/banners/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

// ─── RBAC Roles, Admin Accounts, Sessions & Audit Logs ────────────────────────

export function getAdminRoles() {
  return apiRequest<unknown>("/api/v1/admin/roles");
}

export function createAdminRole(payload: {
  key: string;
  name: string;
  permissions: string[];
}) {
  return apiRequest("/api/v1/admin/roles", { method: "POST", body: payload });
}

export function updateAdminRole(
  key: string,
  payload: { name?: string; permissions?: string[] }
) {
  return apiRequest(`/api/v1/admin/roles/${encodeURIComponent(key)}`, {
    method: "PATCH",
    body: payload,
  });
}

export function deleteAdminRole(key: string) {
  return apiRequest(`/api/v1/admin/roles/${encodeURIComponent(key)}`, {
    method: "DELETE",
  });
}

export function getAdminAccounts() {
  return apiRequest<unknown>("/api/v1/admin/admins");
}

export function grantAdminAccess(payload: { email: string; roleKeys: string[] }) {
  return apiRequest("/api/v1/admin/admins", { method: "POST", body: payload });
}

export function updateAdminAccount(
  adminId: string,
  payload: { roleKeys?: string[]; isActive?: boolean }
) {
  return apiRequest(`/api/v1/admin/admins/${encodeURIComponent(adminId)}`, {
    method: "PATCH",
    body: payload,
  });
}

export function resetAdminAccount2FA(adminId: string) {
  return apiRequest(`/api/v1/admin/admins/${encodeURIComponent(adminId)}/reset-2fa`, {
    method: "POST",
  });
}

export function getAdminSessions(params?: { page?: number; limit?: number }) {
  const qs = new URLSearchParams();
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiRequest<unknown>(`/api/v1/admin/sessions${suffix}`);
}

export function revokeAdminSession(sessionId: string) {
  return apiRequest(`/api/v1/admin/sessions/${encodeURIComponent(sessionId)}`, {
    method: "DELETE",
  });
}

export function getAdminAuditLogs(params?: {
  page?: number;
  action?: string;
  actor?: string;
}) {
  const qs = new URLSearchParams();
  if (params?.page) qs.set("page", String(params.page));
  if (params?.action) qs.set("action", params.action);
  if (params?.actor) qs.set("actor", params.actor);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiRequest<unknown>(`/api/v1/admin/audit-logs${suffix}`);
}

export function verifyAdminAuditLogs() {
  return apiRequest<unknown>("/api/v1/admin/audit-logs/verify");
}