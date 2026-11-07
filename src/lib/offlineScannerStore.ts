import { ExtendedDigitalTicket, MOCK_TICKETS } from "@/lib/ticketsStore";

export interface QueuedCheckin {
  id: string;
  code: string;
  timestamp: string;
  synced: boolean;
}

const OFFLINE_QUEUE_KEY = "slotty_offline_checkins_queue";
const TICKET_CACHE_KEY = "slotty_offline_tickets_cache";

/**
 * Pre-cache event ticket manifests to local storage for offline gate validation
 */
export function cacheTicketsLocally(tickets: ExtendedDigitalTicket[] = MOCK_TICKETS): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(TICKET_CACHE_KEY, JSON.stringify(tickets));
  } catch {
    // Local storage quota fallback
  }
}

/**
 * Retrieve cached tickets for local verification during network outage
 */
export function getCachedTickets(): ExtendedDigitalTicket[] {
  if (typeof window === "undefined") return MOCK_TICKETS;
  try {
    const raw = localStorage.getItem(TICKET_CACHE_KEY);
    return raw ? JSON.parse(raw) : MOCK_TICKETS;
  } catch {
    return MOCK_TICKETS;
  }
}

/**
 * Get all check-ins queued while offline
 */
export function getQueuedCheckins(): QueuedCheckin[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

/**
 * Save a check-in to local storage when network connection fails
 */
export function queueOfflineCheckin(code: string): QueuedCheckin {
  const queue = getQueuedCheckins();
  const newEntry: QueuedCheckin = {
    id: "q-" + Math.random().toString(36).substring(2, 9),
    code,
    timestamp: new Date().toISOString(),
    synced: false,
  };

  queue.push(newEntry);
  localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));

  // Update local cache ticket state immediately to prevent duplicate offline entry
  const cached = getCachedTickets();
  const ticket = cached.find(
    (t) =>
      t.qrCodeData === code ||
      t.id.toLowerCase() === code.toLowerCase() ||
      t.orderReference.toLowerCase() === code.toLowerCase()
  );

  if (ticket) {
    ticket.status = "USED";
    ticket.checkedInAt = newEntry.timestamp;
    localStorage.setItem(TICKET_CACHE_KEY, JSON.stringify(cached));
  }

  return newEntry;
}

/**
 * Batch-sync offline queued check-ins to backend server once back online
 */
export async function syncQueuedCheckins(): Promise<{ syncedCount: number; failedCount: number }> {
  const queue = getQueuedCheckins();
  if (queue.length === 0) return { syncedCount: 0, failedCount: 0 };

  let syncedCount = 0;
  let failedCount = 0;
  const remainingQueue: QueuedCheckin[] = [];

  for (const item of queue) {
    try {
      const res = await fetch("/api/v1/tickets/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: item.code }),
      });

      if (res.ok) {
        syncedCount++;
      } else {
        remainingQueue.push(item);
        failedCount++;
      }
    } catch {
      remainingQueue.push(item);
      failedCount++;
    }
  }

  localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(remainingQueue));
  return { syncedCount, failedCount };
}