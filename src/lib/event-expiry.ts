export type EventLifecyclePhase = "UPCOMING" | "LIVE" | "COMPLETED";

export interface EventTimingInput {
  status?: string | null;
  startAt?: string | null;
  startsAt?: string | null;
  endAt?: string | null;
  endsAt?: string | null;
  endDate?: string | null;
  startDate?: string | null;
  startTime?: string | null;
  eventEndAt?: string | null;
  eventEndsAt?: string | null;
  eventStatus?: string | null;
  event?: {
    status?: string | null;
    startAt?: string | null;
    startsAt?: string | null;
    endAt?: string | null;
    endsAt?: string | null;
    endDate?: string | null;
  } | null;
}

const CLOSED_EVENT_STATUSES = new Set([
  "ENDED",
  "COMPLETED",
  "CLOSED",
  "EXPIRED",
  "CANCELLED",
  "CANCELED",
  "SUSPENDED",
]);

const TERMINAL_TICKET_STATUSES = new Set([
  "EXPIRED",
  "ENDED",
  "CLOSED",
  "CANCELLED",
  "CANCELED",
  "REFUNDED",
  "VOID",
  "REVOKED",
  "USED",
  "CHECKED_IN",
  "SCANNED",
]);

export function resolveStartAt(input: EventTimingInput): string | null {
  return (
    input.startAt ||
    input.startsAt ||
    input.startDate ||
    input.event?.startAt ||
    input.event?.startsAt ||
    null
  );
}

export function resolveEndAt(input: EventTimingInput): string | null {
  return (
    input.endAt ||
    input.endsAt ||
    input.eventEndAt ||
    input.eventEndsAt ||
    input.endDate ||
    input.event?.endAt ||
    input.event?.endsAt ||
    input.event?.endDate ||
    null
  );
}

export function hasEventEnded(
  input: EventTimingInput,
  nowMs = Date.now()
): boolean {
  const rawEventStatus = (
    input.eventStatus ||
    input.event?.status ||
    input.status ||
    ""
  )
    .toUpperCase()
    .trim();

  if (CLOSED_EVENT_STATUSES.has(rawEventStatus)) {
    return true;
  }

  const endIso = resolveEndAt(input);
  if (!endIso) return false;

  const endMs = Date.parse(endIso);
  return Number.isFinite(endMs) && endMs < nowMs;
}

export function getEventLifecyclePhase(
  input: EventTimingInput,
  nowMs = Date.now()
): EventLifecyclePhase {
  if (hasEventEnded(input, nowMs)) {
    return "COMPLETED";
  }

  const startIso = resolveStartAt(input);
  if (!startIso) {
    return "UPCOMING";
  }

  const startMs = Date.parse(startIso);
  if (!Number.isFinite(startMs)) {
    return "UPCOMING";
  }

  return startMs <= nowMs ? "LIVE" : "UPCOMING";
}

export function getEffectiveEventStatus(
  input: EventTimingInput,
  nowMs = Date.now()
): string {
  const raw = (input.status || "").toUpperCase().trim();
  if (raw === "CANCELED") return "CANCELLED";
  if (CLOSED_EVENT_STATUSES.has(raw)) return raw;
  return hasEventEnded(input, nowMs) ? "ENDED" : raw || "PUBLISHED";
}

export function getEffectiveTicketStatus(
  ticket: EventTimingInput,
  nowMs = Date.now(),
  eventEndOverride?: string | null
): string {
  const raw = (ticket.status || "VALID").toUpperCase().trim();
  if (TERMINAL_TICKET_STATUSES.has(raw)) {
    return raw === "CANCELED" ? "CANCELLED" : raw;
  }

  const eventStatus = (ticket.eventStatus || ticket.event?.status || "")
    .toUpperCase()
    .trim();
  if (eventStatus === "CANCELLED" || eventStatus === "CANCELED") {
    return "CANCELLED";
  }
  if (eventStatus === "SUSPENDED") return "SUSPENDED";
  if (CLOSED_EVENT_STATUSES.has(eventStatus)) return "EXPIRED";

  const endIso = eventEndOverride || resolveEndAt(ticket);
  if (endIso) {
    const endMs = Date.parse(endIso);
    if (Number.isFinite(endMs) && endMs < nowMs) {
      return "EXPIRED";
    }
  }

  return raw;
}

export function isTicketPassActive(effectiveStatus: string): boolean {
  const upper = effectiveStatus.toUpperCase().trim();
  return !TERMINAL_TICKET_STATUSES.has(upper) && upper !== "SUSPENDED";
}

export function getTicketStatusBadgeClass(effectiveStatus: string): string {
  const upper = effectiveStatus.toUpperCase().trim();
  if (upper === "EXPIRED" || upper === "ENDED" || upper === "CLOSED") {
    return "border-zinc-500/40 bg-zinc-500/15 text-zinc-300";
  }
  if (
    upper === "CANCELLED" ||
    upper === "REVOKED" ||
    upper === "VOID" ||
    upper === "SUSPENDED"
  ) {
    return "border-rose-500/40 bg-rose-500/15 text-rose-300";
  }
  if (upper === "REFUNDED") {
    return "border-amber-500/40 bg-amber-500/15 text-amber-300";
  }
  if (upper === "USED" || upper === "CHECKED_IN" || upper === "SCANNED") {
    return "border-sky-500/40 bg-sky-500/15 text-sky-300";
  }
  return "border-[#9ee04a]/40 bg-[#9ee04a]/15 text-[#9ee04a]";
}