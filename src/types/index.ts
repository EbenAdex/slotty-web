// src/types/index.ts

export type UserRole = 'ATTENDEE' | 'HOST' | 'ADMIN';

export interface User {
  id: string;
  email: string;
  fullName: string;
  phoneNumber?: string;
  role: UserRole;
  createdAt: string;
}

export interface TicketTier {
  id: string;
  eventId: string;
  name: string; // e.g., "Regular", "VIP", "Early Bird"
  price: number; // 0 for free tickets
  capacity: number;
  soldCount: number;
  status: 'AVAILABLE' | 'SOLD_OUT' | 'PAUSED';
}

export interface Event {
  id: string;
  hostId: string;
  title: string;
  slug: string;
  description: string;
  bannerUrl: string;
  startDate: string;
  endDate: string;
  venue: string;
  isVirtual: boolean;
  status: 'DRAFT' | 'PUBLISHED' | 'SUSPENDED' | 'COMPLETED';
  ticketTiers: TicketTier[];
  totalCapacity: number;
  totalSold: number;
}