export type EventCategory =
  | "Music"
  | "Nightlife"
  | "Tech"
  | "Arts"
  | "Food & Drink"
  | "Business"
  | "Concert & Festival"
  | "Nightlife & Party"
  | "Tech & Business"
  | "Culture & Arts"
  | (string & {});

export type EventStatus = "PUBLISHED" | "DRAFT" | "CANCELLED" | "SOLD_OUT";

export interface TicketTier {
  id: string;
  name: string;
  price: number;
  totalQuantity: number;
  soldCount: number;
  description?: string;
  capacity?: number;
  maxPerOrder?: number;
}

export interface Event {
  id: string;
  title: string;
  slug: string;
  category: EventCategory;
  description: string;
  bannerUrl: string;
  startDate: string;
  startTime: string;
  endDate?: string;
  venueName: string;
  venue: string;
  address: string;
  city: string;
  status: EventStatus;
  totalCapacity: number;
  ticketsSold: number;
  totalSold: number;
  grossSales: number;
  ticketTiers: TicketTier[];
  createdAt: string;
  hostId?: string;
  hostName?: string;
  hostVerified?: boolean;
  isVirtual?: boolean;
}

export type SlottyEvent = Event;

export interface User {
  id: string;
  email: string;
  fullName: string;
  phone?: string;
  phoneNumber?: string;
  role?: string;
  createdAt?: string;
}

export interface DigitalTicket {
  id: string;
  orderReference: string;
  eventId: string;
  eventTitle: string;
  eventBanner: string;
  tierName: string;
  purchasedAt: string;
  qrCodeData: string;
  venue: string;
  startDate: string;
  status: "VALID" | "USED" | "CANCELLED";
  attendeeName?: string;
  attendeeEmail?: string;
  ticketPrice?: number;
  checkedInAt?: string;
  checkedInBy?: string;
}

export type ExtendedDigitalTicket = DigitalTicket;