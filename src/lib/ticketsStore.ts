import { DigitalTicket, ExtendedDigitalTicket } from "@/types";

export type { DigitalTicket, ExtendedDigitalTicket };

export const MOCK_TICKETS: ExtendedDigitalTicket[] = [
  {
    id: "tkt-001",
    orderReference: "SLT-8X2A9P",
    eventId: "evt-001",
    eventTitle: "Detty December Wave: Lagos Live",
    eventBanner: "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=1200&q=80",
    tierName: "VIP Access Pass",
    purchasedAt: "2026-11-01T14:20:00Z",
    qrCodeData: "SLT-8X2A9P-evt-001-tier-03",
    venue: "Eko Convention Centre, Lagos",
    startDate: "Dec 20, 2026",
    status: "VALID",
    attendeeName: "Chidi Okeke",
    attendeeEmail: "chidi.attendee@gmail.com",
    ticketPrice: 35000,
  },
  {
    id: "tkt-002",
    orderReference: "SLT-9Y3B0Q",
    eventId: "evt-002",
    eventTitle: "Abuja Tech & Startup Conclave",
    eventBanner: "https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=1200&q=80",
    tierName: "Delegate Pass",
    purchasedAt: "2026-11-02T09:15:00Z",
    qrCodeData: "SLT-9Y3B0Q-evt-002-tier-04",
    venue: "International Conference Centre, Abuja",
    startDate: "Nov 28, 2026",
    status: "VALID",
    attendeeName: "Amina Yusuf",
    attendeeEmail: "amina@yahoo.com",
    ticketPrice: 20000,
  },
];