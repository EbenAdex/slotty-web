export interface TierSalesBreakdown {
  tierId: string;
  tierName: string;
  price: number;
  totalQuantity: number;
  soldCount: number;
  grossRevenue: number;
  slottyFeeDeducted: number;
  netRevenue: number;
}

export interface SalesVelocityPoint {
  date: string;
  ticketsSold: number;
  revenue: number;
}

export interface EventAnalyticsData {
  eventId: string;
  eventTitle: string;
  totalCapacity: number;
  totalTicketsSold: number;
  occupancyPercentage: number;
  totalGrossRevenue: number;
  totalSlottyFees: number;
  totalNetPayout: number;
  tierBreakdown: TierSalesBreakdown[];
  salesVelocity: SalesVelocityPoint[];
}

export interface AttendeeRecord {
  orderReference: string;
  fullName: string;
  email: string;
  phone: string;
  tierName: string;
  ticketPrice: number;
  purchaseDate: string;
  status: "VALID" | "CHECKED_IN" | "CANCELLED";
  checkInTime?: string;
}

const MOCK_ANALYTICS: EventAnalyticsData = {
  eventId: "evt-001",
  eventTitle: "Detty December Wave: Lagos Live",
  totalCapacity: 5000,
  totalTicketsSold: 3450,
  occupancyPercentage: 69,
  totalGrossRevenue: 43250000,
  totalSlottyFees: 448750,
  totalNetPayout: 42801250,
  tierBreakdown: [
    {
      tierId: "tier-01",
      tierName: "Early Bird General",
      price: 5000,
      totalQuantity: 1000,
      soldCount: 1000,
      grossRevenue: 5000000,
      slottyFeeDeducted: 75000,
      netRevenue: 4925000,
    },
    {
      tierId: "tier-02",
      tierName: "General Admission",
      price: 10000,
      totalQuantity: 3000,
      soldCount: 2200,
      grossRevenue: 22000000,
      slottyFeeDeducted: 220000,
      netRevenue: 21780000,
    },
    {
      tierId: "tier-03",
      tierName: "VIP Access Pass",
      price: 35000,
      totalQuantity: 1000,
      soldCount: 250,
      grossRevenue: 8750000,
      slottyFeeDeducted: 56250,
      netRevenue: 8693750,
    },
  ],
  salesVelocity: [
    { date: "Nov 01", ticketsSold: 120, revenue: 1200000 },
    { date: "Nov 02", ticketsSold: 340, revenue: 3400000 },
    { date: "Nov 03", ticketsSold: 890, revenue: 8900000 },
    { date: "Nov 04", ticketsSold: 1100, revenue: 14500000 },
    { date: "Nov 05", ticketsSold: 1000, revenue: 15250000 },
  ],
};

const MOCK_ATTENDEES: AttendeeRecord[] = [
  {
    orderReference: "SLT-992A01",
    fullName: "Chidi Okeke",
    email: "chidi.attendee@gmail.com",
    phone: "+234 803 111 2222",
    tierName: "VIP Access Pass",
    ticketPrice: 35000,
    purchaseDate: "2026-11-01T14:20:00Z",
    status: "CHECKED_IN",
    checkInTime: "2026-11-05T18:42:00Z",
  },
  {
    orderReference: "SLT-881B02",
    fullName: "Amina Yusuf",
    email: "amina@yahoo.com",
    phone: "+234 812 333 4444",
    tierName: "General Admission",
    ticketPrice: 10000,
    purchaseDate: "2026-11-02T09:15:00Z",
    status: "VALID",
  },
  {
    orderReference: "SLT-774C03",
    fullName: "Emeka Nwosu",
    email: "emeka.n@gmail.com",
    phone: "+234 901 555 6666",
    tierName: "Early Bird General",
    ticketPrice: 5000,
    purchaseDate: "2026-11-03T11:50:00Z",
    status: "CHECKED_IN",
    checkInTime: "2026-11-05T19:10:00Z",
  },
];

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "";

export async function fetchEventAnalyticsApi(eventId: string): Promise<EventAnalyticsData> {
  if (!API_BASE_URL) {
    return MOCK_ANALYTICS;
  }

  try {
    const response = await fetch(`${API_BASE_URL}/events/${eventId}/analytics`, {
      headers: { "Content-Type": "application/json" },
    });

    if (!response.ok) {
      return MOCK_ANALYTICS;
    }

    const result = await response.json();
    return result.data || MOCK_ANALYTICS;
  } catch {
    return MOCK_ANALYTICS;
  }
}

export async function fetchEventAttendeesApi(eventId: string): Promise<AttendeeRecord[]> {
  if (!API_BASE_URL) {
    return MOCK_ATTENDEES;
  }

  try {
    const response = await fetch(`${API_BASE_URL}/events/${eventId}/attendees`, {
      headers: { "Content-Type": "application/json" },
    });

    if (!response.ok) {
      return MOCK_ATTENDEES;
    }

    const result = await response.json();
    return result.data || MOCK_ATTENDEES;
  } catch {
    return MOCK_ATTENDEES;
  }
}