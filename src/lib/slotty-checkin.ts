import { apiRequest } from "@/lib/api-client";

export interface GateAssignmentDto {
  eventId: string;
  eventTitle?: string;
  eventSlug?: string;
  startsAt?: string;
  endAt?: string;
  status?: string;
  venueName?: string;
  role?: string;
  event?: {
    id?: string;
    title?: string;
    slug?: string;
    startsAt?: string;
    endAt?: string;
    status?: string;
    venueName?: string;
  };
}

export interface CheckInStatsDto {
  totalTickets?: number;
  total?: number;
  checkedIn?: number;
  scanned?: number;
  remaining?: number;
  byTier?: Array<{
    tierName?: string;
    ticketTypeName?: string;
    scanned: number;
    total: number;
  }>;
}

export interface ScanTicketResponseDto {
  valid?: boolean;
  status?: string;
  outcome?: string;
  message?: string;
  ticket?: {
    id?: string;
    code?: string;
    tierName?: string;
    ticketTypeName?: string;
    attendeeName?: string;
    checkedInAt?: string;
  };
}

export interface OfflineManifestEntryDto {
  ticketId?: string;
  code?: string;
  qrHash?: string;
  payloadHash?: string;
  hash?: string;
  tierName?: string;
  ticketTypeName?: string;
  attendeeName?: string;
  status?: string;
}

export interface OfflineManifestResponseDto {
  eventId?: string;
  generatedAt?: string;
  entries?: OfflineManifestEntryDto[];
  tickets?: OfflineManifestEntryDto[];
}

export interface OfflineScanRecord {
  id: string;
  qrPayload: string;
  scannedAt: string;
  ticketCode?: string;
  attendeeName?: string;
  tierName?: string;
}

export async function getGateAssignments(): Promise<GateAssignmentDto[]> {
  const res = await apiRequest<GateAssignmentDto[] | { items?: GateAssignmentDto[] }>(
    "/api/v1/gate/assignments"
  );
  return Array.isArray(res) ? res : res?.items || [];
}

export function getCheckInStats(eventId: string) {
  return apiRequest<CheckInStatsDto>(
    `/api/v1/check-in/events/${encodeURIComponent(eventId)}/stats`
  );
}

export function submitOnlineScan(
  eventId: string,
  payload: { qrPayload?: string; code?: string; scannedAt?: string }
) {
  return apiRequest<ScanTicketResponseDto>(
    `/api/v1/check-in/events/${encodeURIComponent(eventId)}/scan`,
    {
      method: "POST",
      body: payload,
    }
  );
}

export async function fetchOfflineManifest(
  eventId: string
): Promise<OfflineManifestEntryDto[]> {
  const res = await apiRequest<
    OfflineManifestResponseDto | OfflineManifestEntryDto[]
  >(`/api/v1/check-in/events/${encodeURIComponent(eventId)}/manifest`);

  if (Array.isArray(res)) return res;
  return res?.entries || res?.tickets || [];
}

export function syncOfflineScans(
  eventId: string,
  scans: Array<{ qrPayload: string; scannedAt: string }>
) {
  return apiRequest<{
    synced?: number;
    processed?: number;
    duplicates?: number;
    failed?: number;
  }>(`/api/v1/check-in/events/${encodeURIComponent(eventId)}/sync`, {
    method: "POST",
    body: { scans },
  });
}

export async function sha256Hex(input: string): Promise<string> {
  if (typeof window === "undefined" || !window.crypto?.subtle) return input;
  const bytes = new TextEncoder().encode(input.trim());
  const digest = await window.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}