export type UserRole = "ATTENDEE" | "HOST" | "ADMIN";

export interface User {
  id: string;
  email: string;
  fullName: string;
  phoneNumber: string;
  role: UserRole;
  createdAt: string;
}

export interface TicketTier {
  id: string;
  eventId: string;
  name: string;
  price: number;
  capacity: number;
  soldCount: number;
  maxPerOrder: number;
  status: "AVAILABLE" | "SOLD_OUT" | "PAUSED";
}

export interface Event {
  id: string;
  hostId: string;
  hostName: string;
  hostVerified: boolean;
  title: string;
  slug: string;
  description: string;
  category: "Music" | "Nightlife" | "Tech" | "Arts" | "Food & Drink" | "Business";
  bannerUrl: string;
  startDate: string;
  endDate: string;
  venue: string;
  city: string;
  isVirtual: boolean;
  status: "DRAFT" | "PENDING" | "PUBLISHED" | "SOLD_OUT" | "SUSPENDED" | "COMPLETED";
  ticketTiers: TicketTier[];
  totalCapacity: number;
  totalSold: number;
}

export interface CapacityRequest {
  id: string;
  eventId: string;
  eventTitle: string;
  hostName: string;
  currentCapacity: number;
  requestedCapacity: number;
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  createdAt: string;
}

export interface OrderItem {
  tierId: string;
  tierName: string;
  quantity: number;
  pricePerUnit: number;
}

export interface Order {
  id: string;
  reference: string;
  eventId: string;
  attendeeName: string;
  attendeeEmail: string;
  attendeePhone: string;
  items: OrderItem[];
  subtotal: number;
  serviceFee: number;
  totalAmount: number;
  status: "PENDING" | "CONFIRMED" | "FAILED";
  createdAt: string;
}

export interface DigitalTicket {
  id: string;
  orderReference: string;
  eventId: string;
  eventTitle: string;
  eventBanner: string;
  tierName: string;
  attendeeName: string;
  attendeeEmail: string;
  qrCodeData: string;
  startDate: string;
  venue: string;
  status: "VALID" | "USED" | "CANCELLED";
  purchasedAt: string;
}