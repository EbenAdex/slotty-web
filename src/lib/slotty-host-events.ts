import { apiRequest } from "@/lib/api-client";

export interface HostTicketTypeDto {
  id: string;
  name: string;
  description?: string;
  priceMinor: number;
  capacity: number;
  soldCount?: number;
  remainingCount?: number;
  maxPerOrder?: number;
  salesStartAt?: string;
  salesEndAt?: string;
  isActive?: boolean;
}

export interface HostEventDetailDto {
  id: string;
  slug?: string;
  title: string;
  summary?: string;
  description?: string;
  status: string;
  categoryId?: string;
  cityId?: string;
  city?: string;
  venueName?: string;
  venueAddress?: string;
  startsAt?: string;
  endsAt?: string;
  isOnline?: boolean;
  onlineUrl?: string;
  coverImageUrl?: string;
  refundPolicy?: string;
  ticketTypes?: HostTicketTypeDto[];
  tiers?: HostTicketTypeDto[];
}

export interface HostEventDashboardDto {
  ticketsSold?: number;
  totalSold?: number;
  totalCapacity?: number;
  remainingCapacity?: number;
  grossRevenueMinor?: number;
  netRevenueMinor?: number;
  revenueMinor?: number;
  checkedInCount?: number;
  scannedCount?: number;
  ordersCount?: number;
  byTier?: Array<{
    ticketTypeId?: string;
    name: string;
    sold: number;
    capacity: number;
    revenueMinor?: number;
  }>;
}

export interface HostAttendeeDto {
  ticketId?: string;
  id?: string;
  code?: string;
  attendeeName?: string;
  buyerName?: string;
  attendeeEmail?: string;
  buyerEmail?: string;
  tierName?: string;
  ticketTypeName?: string;
  status?: string;
  checkedInAt?: string;
  orderReference?: string;
}

export interface CapacityRequestItemDto {
  id: string;
  eventId?: string;
  eventTitle?: string;
  ticketTypeId?: string;
  ticketTypeName?: string;
  currentCapacity?: number;
  requestedCapacity: number;
  approvedCapacity?: number;
  reason?: string;
  status: string;
  adminNote?: string;
  createdAt?: string;
}

export interface HostGateStaffDto {
  id: string;
  email?: string;
  name?: string;
  userId?: string;
  eventIds?: string[];
  allEvents?: boolean;
  isActive?: boolean;
  createdAt?: string;
}

// ─── Host Profile, Bank Account & Escrow Payouts ──────────────────────────────

export interface NigerianBankDto {
  name: string;
  code: string;
}

export interface HostBankDetailsDto {
  bankName: string;
  accountNumberLast4: string;
  accountName: string;
  recipientCode: string | null;
  subaccountCode: string | null;
  verifiedAt: string;
}

export interface BankChangeRequestResponseDto {
  status: "LINKED" | "PENDING";
  approvalId: string | null;
  bankName: string;
  accountNumberLast4: string;
  accountName: string;
  nameMatches: boolean;
  recipientCode: string | null;
}

export interface HostProfileDto {
  id: string;
  userId: string;
  displayName: string;
  organisationName?: string;
  bio?: string;
  avatarUrl?: string;
  legalName?: string;
  verificationStatus: string;
  verificationNote?: string | null;
  isVerified: boolean;
  bankDetails: HostBankDetailsDto | null;
  recipientCode: string | null;
  accountName: string | null;
  socials?: Record<string, string | null>;
  maxCapacityPerTicketType: number | null;
  earlyPayoutEnabled: boolean;
  instantSettlement: boolean;
  createdAt: string;
}

export interface EventEscrowItemDto {
  eventId: string;
  title: string;
  endAt: string;
  eventStatus: string;
  escrowBalanceMinor: number;
  pendingRefundsMinor: number;
  directSettledMinor: number;
  directDebtMinor: number;
  releasesAt: string | null;
  state: "HELD" | "RELEASED" | "FROZEN" | string;
}

export interface HostPayoutBalanceDto {
  currency: string;
  totalEarnedMinor: number;
  releasedMinor: number;
  pendingReleaseMinor: number;
  pendingRefundsMinor: number;
  paidOutMinor: number;
  inFlightPayoutsMinor: number;
  availableMinor: number;
  earlyAvailableMinor: number;
  directSettledMinor: number;
  directDebtMinor: number;
  owedMinor: number;
  holdHoursAfterEventEnd: number;
  events: EventEscrowItemDto[];
}

export interface HostPayoutItemDto {
  id: string;
  reference: string;
  hostId: string;
  amountMinor: number;
  currency: string;
  status: string;
  isEarly: boolean;
  bankName: string;
  accountNumberLast4: string;
  accountName: string;
  requestedAt: string;
  paidAt?: string | null;
  decisionNote?: string | null;
  failureReason?: string | null;
}

export interface HostRefundItemDto {
  id: string;
  orderReference: string;
  eventId: string;
  eventTitle?: string;
  ticketIds: string[];
  amountMinor: number;
  hostDeductionMinor: number;
  hostVerified: boolean;
  hostVerificationNote: string | null;
  currency: string;
  reason: string;
  status: string;
  initiator: string;
  decisionNote?: string | null;
  failureReason?: string | null;
  processedAt?: string | null;
  requiresSecondApproval: boolean;
  createdAt: string;
}

export function getMyHostProfile() {
  return apiRequest<HostProfileDto>("/api/v1/hosts/me");
}

export function updateMyHostProfile(
  payload: Partial<{
    displayName: string;
    organisationName: string;
    bio: string;
    avatarUrl: string;
    socials: Record<string, string | null>;
  }>
) {
  return apiRequest<HostProfileDto>("/api/v1/hosts/me", {
    method: "PATCH",
    body: payload,
  });
}

export function submitHostVerification(payload: {
  legalName: string;
  socials?: Record<string, string | null>;
}) {
  return apiRequest<HostProfileDto>("/api/v1/hosts/me/verification", {
    method: "POST",
    body: payload,
  });
}

export async function getNigerianBanks(): Promise<NigerianBankDto[]> {
  const res = await apiRequest<NigerianBankDto[] | { items?: NigerianBankDto[] }>(
    "/api/v1/hosts/banks"
  );
  return Array.isArray(res) ? res : res?.items || [];
}

export function linkHostBankAccount(payload: {
  bankCode: string;
  accountNumber: string;
}) {
  return apiRequest<BankChangeRequestResponseDto>("/api/v1/hosts/me/bank-account", {
    method: "POST",
    body: payload,
  });
}

export function getHostPayoutBalance() {
  return apiRequest<HostPayoutBalanceDto>("/api/v1/host/payouts/balance");
}

export function getHostPayoutHistory(params?: { page?: number; limit?: number }) {
  const qs = new URLSearchParams();
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiRequest<HostPayoutItemDto[] | { items?: HostPayoutItemDto[]; meta?: unknown }>(
    `/api/v1/host/payouts${suffix}`
  );
}

export function requestHostPayout(amountMinor: number) {
  return apiRequest<HostPayoutItemDto>("/api/v1/host/payouts", {
    method: "POST",
    body: { amountMinor },
  });
}

export function getHostRefunds(params?: {
  status?: string;
  page?: number;
  limit?: number;
}) {
  const qs = new URLSearchParams();
  if (params?.status) qs.set("status", params.status);
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiRequest<HostRefundItemDto[] | { items?: HostRefundItemDto[]; meta?: unknown }>(
    `/api/v1/host/refunds${suffix}`
  );
}

export function confirmHostRefund(refundId: string, note?: string) {
  return apiRequest<HostRefundItemDto>(
    `/api/v1/host/refunds/${encodeURIComponent(refundId)}/confirm`,
    {
      method: "POST",
      body: note?.trim() ? { note: note.trim() } : {},
    }
  );
}

// ─── Host Events, Ticket Types, Capacity & Gate Staff ─────────────────────────

export function getHostEventDetail(eventId: string) {
  return apiRequest<HostEventDetailDto>(
    `/api/v1/host/events/${encodeURIComponent(eventId)}`
  );
}

export function updateHostEvent(
  eventId: string,
  payload: Partial<{
    title: string;
    summary: string;
    description: string;
    venueName: string;
    venueAddress: string;
    city: string;
    startsAt: string;
    endsAt: string;
    isOnline: boolean;
    onlineUrl: string;
    coverImageUrl: string;
    refundPolicy: string;
  }>
) {
  return apiRequest<HostEventDetailDto>(
    `/api/v1/host/events/${encodeURIComponent(eventId)}`,
    {
      method: "PATCH",
      body: payload,
    }
  );
}

export function publishHostEvent(eventId: string) {
  return apiRequest<{ status?: string; message?: string }>(
    `/api/v1/host/events/${encodeURIComponent(eventId)}/publish`,
    { method: "POST" }
  );
}

export function unpublishHostEvent(eventId: string) {
  return apiRequest<{ status?: string; message?: string }>(
    `/api/v1/host/events/${encodeURIComponent(eventId)}/unpublish`,
    { method: "POST" }
  );
}

export function cancelHostEvent(eventId: string, reason?: string) {
  return apiRequest<{ status?: string; message?: string }>(
    `/api/v1/host/events/${encodeURIComponent(eventId)}/cancel`,
    {
      method: "POST",
      body: reason ? { reason } : {},
    }
  );
}

export function createHostTicketType(
  eventId: string,
  payload: {
    name: string;
    description?: string;
    priceMinor: number;
    capacity: number;
    maxPerOrder?: number;
  }
) {
  return apiRequest<HostTicketTypeDto>(
    `/api/v1/host/events/${encodeURIComponent(eventId)}/ticket-types`,
    {
      method: "POST",
      body: payload,
    }
  );
}

export function updateHostTicketType(
  eventId: string,
  ticketTypeId: string,
  payload: Partial<{
    name: string;
    description: string;
    priceMinor: number;
    capacity: number;
    maxPerOrder: number;
    isActive: boolean;
  }>
) {
  return apiRequest<HostTicketTypeDto>(
    `/api/v1/host/events/${encodeURIComponent(eventId)}/ticket-types/${encodeURIComponent(
      ticketTypeId
    )}`,
    {
      method: "PATCH",
      body: payload,
    }
  );
}

export function requestTicketTypeCapacity(
  eventId: string,
  ticketTypeId: string,
  payload: { requestedCapacity: number; reason: string }
) {
  return apiRequest<CapacityRequestItemDto>(
    `/api/v1/host/events/${encodeURIComponent(eventId)}/ticket-types/${encodeURIComponent(
      ticketTypeId
    )}/capacity-requests`,
    {
      method: "POST",
      body: payload,
    }
  );
}

export async function getHostCapacityRequests(): Promise<CapacityRequestItemDto[]> {
  const res = await apiRequest<
    CapacityRequestItemDto[] | { items?: CapacityRequestItemDto[] }
  >("/api/v1/host/capacity-requests");
  return Array.isArray(res) ? res : res?.items || [];
}

export function getHostEventDashboard(eventId: string) {
  return apiRequest<HostEventDashboardDto>(
    `/api/v1/host/events/${encodeURIComponent(eventId)}/dashboard`
  );
}

export async function getHostEventAttendees(
  eventId: string,
  search?: string
): Promise<HostAttendeeDto[]> {
  const query = search?.trim() ? `?search=${encodeURIComponent(search.trim())}` : "";
  const res = await apiRequest<HostAttendeeDto[] | { items?: HostAttendeeDto[] }>(
    `/api/v1/host/events/${encodeURIComponent(eventId)}/attendees${query}`
  );
  return Array.isArray(res) ? res : res?.items || [];
}

export function sendHostEventMessage(
  eventId: string,
  payload: { subject: string; body: string }
) {
  return apiRequest<{ sentCount?: number; message?: string }>(
    `/api/v1/host/events/${encodeURIComponent(eventId)}/messages`,
    {
      method: "POST",
      body: payload,
    }
  );
}

export async function getHostGateStaff(): Promise<HostGateStaffDto[]> {
  const res = await apiRequest<HostGateStaffDto[] | { items?: HostGateStaffDto[] }>(
    "/api/v1/host/gate-staff"
  );
  return Array.isArray(res) ? res : res?.items || [];
}

export function addHostGateStaff(payload: {
  identifier: string;
  label?: string;
  eventIds?: string[];
  allEvents?: boolean;
}) {
  return apiRequest<HostGateStaffDto>("/api/v1/host/gate-staff", {
    method: "POST",
    body: payload,
  });
}

export function updateHostGateStaffScope(
  staffId: string,
  payload: { eventIds?: string[]; allEvents?: boolean; isActive?: boolean }
) {
  return apiRequest<HostGateStaffDto>(
    `/api/v1/host/gate-staff/${encodeURIComponent(staffId)}`,
    {
      method: "PATCH",
      body: payload,
    }
  );
}

export function deleteHostGateStaff(staffId: string) {
  return apiRequest<{ deleted?: boolean }>(
    `/api/v1/host/gate-staff/${encodeURIComponent(staffId)}`,
    { method: "DELETE" }
  );
}