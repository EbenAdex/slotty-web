import { apiRequest } from "@/lib/api-client";

export interface TicketScanHistoryItemDto {
  id?: string;
  scannedAt: string;
  status?: string;
  outcome?: string;
  gateName?: string;
  scannerName?: string;
  note?: string;
}

export interface TicketDetailDto {
  id: string;
  code?: string;
  qrPayload?: string;
  qrToken?: string;
  status: string;
  tierName?: string;
  ticketTypeName?: string;
  attendeeName?: string;
  attendeeEmail?: string;
  eventId?: string;
  eventTitle?: string;
  eventSlug?: string;
  venueName?: string;
  startsAt?: string;
  isOnline?: boolean;
  orderReference?: string;
  event?: {
    id?: string;
    title?: string;
    slug?: string;
    venueName?: string;
    startsAt?: string;
    isOnline?: boolean;
  };
}

export interface OrderReceiptDto {
  reference: string;
  status: string;
  totalMinor: number;
  subtotalMinor?: number;
  feesMinor?: number;
  buyerEmail?: string;
  buyerName?: string;
  eventTitle?: string;
  paidAt?: string;
  createdAt?: string;
  items?: Array<{
    ticketTypeName?: string;
    tierName?: string;
    quantity: number;
    unitPriceMinor: number;
  }>;
}

export interface OrderStatusDto {
  reference: string;
  status: string;
  totalMinor?: number;
  eventTitle?: string;
  ticketsIssued?: number;
}

export interface RefundRequestItemDto {
  id: string;
  orderReference: string;
  status: string;
  reason?: string;
  amountMinor?: number;
  adminNote?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface HomepageBannerDto {
  id: string;
  title: string;
  subtitle?: string;
  imageUrl: string;
  ctaLabel?: string;
  ctaUrl?: string;
}
export interface PublicHostEventSummaryDto {
  id: string;
  slug?: string;
  title: string;
  startAt?: string;
  startsAt?: string;
  endAt?: string;
  endsAt?: string;
  status?: string;
  venueName?: string;
  venue?: { name?: string; city?: string } | null;
  city?: string;
  coverImageUrl?: string;
  bannerUrl?: string | null;
  minPriceMinor?: number;
}

export interface PublicHostProfileDto {
  id?: string;
  hostId?: string;
  displayName?: string;
  organisationName?: string;
  organizationName?: string;
  bio?: string;
  avatarUrl?: string;
  isVerified?: boolean;
  verificationStatus?: string;
  eventsHostedCount?: number;
  memberSince?: string;
  socials?: {
    instagram?: string | null;
    twitter?: string | null;
    tiktok?: string | null;
    website?: string | null;
  } | null;
  upcomingEvents?: PublicHostEventSummaryDto[];
  pastEvents?: PublicHostEventSummaryDto[];
}

export interface OnlineAccessDto {
  joinUrl?: string;
  meetingUrl?: string;
  url?: string;
  platform?: string;
  passcode?: string;
  instructions?: string;
}

export interface ConsentRecordDto {
  id?: string;
  category: "essential" | "analytics" | "marketing" | "terms";
  granted: boolean;
  version?: string;
  recordedAt?: string;
}

export function getTicketDetail(ticketId: string) {
  return apiRequest<TicketDetailDto>(`/api/v1/tickets/${encodeURIComponent(ticketId)}`);
}

export async function getTicketHistory(ticketId: string): Promise<TicketScanHistoryItemDto[]> {
  const res = await apiRequest<TicketScanHistoryItemDto[] | { items?: TicketScanHistoryItemDto[] }>(
    `/api/v1/tickets/${encodeURIComponent(ticketId)}/history`
  );
  return Array.isArray(res) ? res : res?.items || [];
}

export function getEventOnlineAccess(eventId: string) {
  return apiRequest<OnlineAccessDto>(
    `/api/v1/events/${encodeURIComponent(eventId)}/online-access`
  );
}

export function getOrderStatus(reference: string) {
  return apiRequest<OrderStatusDto>(
    `/api/v1/orders/${encodeURIComponent(reference)}/status`
  );
}

export function getOrderReceipt(reference: string) {
  return apiRequest<OrderReceiptDto>(`/api/v1/orders/${encodeURIComponent(reference)}`);
}

export function cancelUnpaidOrder(reference: string) {
  return apiRequest<{ cancelled?: boolean; status?: string }>(
    `/api/v1/orders/${encodeURIComponent(reference)}/cancel`,
    { method: "POST" }
  );
}

export async function getMyRefundRequests(): Promise<RefundRequestItemDto[]> {
  const res = await apiRequest<RefundRequestItemDto[] | { items?: RefundRequestItemDto[] }>(
    "/api/v1/refunds"
  );
  return Array.isArray(res) ? res : res?.items || [];
}

export async function getActiveBanners(): Promise<HomepageBannerDto[]> {
  const res = await apiRequest<HomepageBannerDto[] | { items?: HomepageBannerDto[] }>(
    "/api/v1/banners",
    { skipAuth: true }
  );
  return Array.isArray(res) ? res : res?.items || [];
}

export function getPublicHostProfile(hostId: string) {
  return apiRequest<PublicHostProfileDto>(
    `/api/v1/hosts/${encodeURIComponent(hostId)}/profile`,
    { skipAuth: true }
  );
}

export function submitEventReport(
  eventId: string,
  payload: { reason: string; details?: string }
) {
  return apiRequest(`/api/v1/events/${encodeURIComponent(eventId)}/reports`, {
    method: "POST",
    body: payload,
  });
}

export function recordConsentDecision(payload: {
  category: "essential" | "analytics" | "marketing" | "terms";
  granted: boolean;
  version?: string;
}) {
  return apiRequest("/api/v1/consents", {
    method: "POST",
    body: payload,
  });
}

export async function getMyConsents(): Promise<ConsentRecordDto[]> {
  const res = await apiRequest<ConsentRecordDto[] | { items?: ConsentRecordDto[] }>(
    "/api/v1/consents/me"
  );
  return Array.isArray(res) ? res : res?.items || [];
}

export function recordAnonymousPageview(payload: { path: string; referrer?: string }) {
  return apiRequest("/api/v1/analytics/pageview", {
    method: "POST",
    skipAuth: true,
    body: payload,
  });
}

export function unsubscribeHostNotifications(payload: {
  token?: string;
  hostId?: string;
  email?: string;
}) {
  return apiRequest("/api/v1/notifications/unsubscribe", {
    method: "POST",
    skipAuth: true,
    body: payload,
  });
}