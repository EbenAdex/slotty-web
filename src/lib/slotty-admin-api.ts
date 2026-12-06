import { apiRequest } from "@/lib/api-client";
import { downloadProtectedFile } from "@/lib/download-file";

// ─── Users & NDPR Data Subject Requests ───────────────────────────────────────

export function searchAdminUsers(params?: { q?: string; status?: string; page?: number }) {
  const qs = new URLSearchParams();
  if (params?.q) qs.set("q", params.q);
  if (params?.status) qs.set("status", params.status);
  if (params?.page) qs.set("page", String(params.page));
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

// ─── Hosts & Events Moderation ────────────────────────────────────────────────

export function updateAdminHostLimits(
  hostId: string,
  payload: { maxEventCapacity?: number; earlyPayoutEligible?: boolean }
) {
  return apiRequest(`/api/v1/admin/hosts/${encodeURIComponent(hostId)}/limits`, {
    method: "PATCH",
    body: payload,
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

// ─── Transactions, Payouts, Refunds & Second-Approvals ────────────────────────

export function getAdminTransactions(params?: { status?: string; q?: string }) {
  const qs = new URLSearchParams();
  if (params?.status) qs.set("status", params.status);
  if (params?.q) qs.set("q", params.q);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiRequest<unknown>(`/api/v1/admin/transactions${suffix}`);
}

export function getAdminHostPayoutBalance(hostId: string) {
  return apiRequest<unknown>(
    `/api/v1/admin/payouts/hosts/${encodeURIComponent(hostId)}/balance`
  );
}

export function decideAdminPayout(
  payoutId: string,
  payload: { decision: "APPROVE" | "REJECT"; reason?: string }
) {
  return apiRequest(`/api/v1/admin/payouts/${encodeURIComponent(payoutId)}/decision`, {
    method: "POST",
    body: payload,
  });
}

export function retryAdminRefund(refundId: string) {
  return apiRequest(`/api/v1/admin/refunds/${encodeURIComponent(refundId)}/retry`, {
    method: "POST",
  });
}

export function getAdminApprovals() {
  return apiRequest<unknown>("/api/v1/admin/approvals");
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

export function createAdminCity(payload: { name: string; state?: string; isActive?: boolean }) {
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

// ─── RBAC Roles, Admin Accounts & Audit Logs ──────────────────────────────────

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

export function getAdminAuditLogs(params?: { page?: number; action?: string }) {
  const qs = new URLSearchParams();
  if (params?.page) qs.set("page", String(params.page));
  if (params?.action) qs.set("action", params.action);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiRequest<unknown>(`/api/v1/admin/audit-logs${suffix}`);
}

export function verifyAdminAuditLogs() {
  return apiRequest<unknown>("/api/v1/admin/audit-logs/verify");
}