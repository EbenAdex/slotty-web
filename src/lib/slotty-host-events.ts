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
  email: string;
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