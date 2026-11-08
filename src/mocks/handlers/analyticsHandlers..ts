import { http, HttpResponse } from "msw";
import { EventAnalyticsData, AttendeeRecord } from "@/services/analytics";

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

export const analyticsHandlers = [
  http.get("*/api/v1/events/:eventId/analytics", () => {
    return HttpResponse.json({
      success: true,
      data: MOCK_ANALYTICS,
    });
  }),

  http.get("*/api/v1/events/:eventId/attendees", () => {
    return HttpResponse.json({
      success: true,
      data: MOCK_ATTENDEES,
    });
  }),
];