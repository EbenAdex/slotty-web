import { DigitalTicket } from "@/types";

export interface ExtendedDigitalTicket extends DigitalTicket {
  checkedInAt?: string;
  checkedInBy?: string;
}

const INITIAL_TICKETS: ExtendedDigitalTicket[] = [
  {
    id: "tkt-001",
    orderReference: "SLT-8X2A9P",
    eventId: "evt-001",
    eventTitle: "Detty December Wave: Lagos Live",
    eventBanner: "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=1200&q=80",
    tierName: "VIP Access Pass",
    attendeeName: "Slotty Attendee",
    attendeeEmail: "user@slotty.africa",
    qrCodeData: "SLOTTY_TICKET_VERIFY_SLT-8X2A9P_tkt-001_SIG_99A2",
    startDate: "2026-12-20T18:00:00Z",
    venue: "Eko Convention Centre, Victoria Island, Lagos",
    status: "VALID",
    purchasedAt: new Date().toISOString(),
  },
  {
    id: "tkt-002",
    orderReference: "SLT-3M7K1Q",
    eventId: "evt-002",
    eventTitle: "TechX Summit West Africa",
    eventBanner: "https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=1200&q=80",
    tierName: "General Admission",
    attendeeName: "Slotty Attendee",
    attendeeEmail: "user@slotty.africa",
    qrCodeData: "SLOTTY_TICKET_VERIFY_SLT-3M7K1Q_tkt-002_SIG_44F1",
    startDate: "2026-11-15T09:00:00Z",
    venue: "Landmark Event Centre, Victoria Island, Lagos",
    status: "VALID",
    purchasedAt: new Date().toISOString(),
  },
];

declare global {
  var __SLOTTY_TICKETS__: ExtendedDigitalTicket[] | undefined;
}

if (!globalThis.__SLOTTY_TICKETS__) {
  globalThis.__SLOTTY_TICKETS__ = INITIAL_TICKETS;
}

export const MOCK_TICKETS = globalThis.__SLOTTY_TICKETS__;