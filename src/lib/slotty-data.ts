export interface SupportInquiry {
  id: string;
  senderName: string;
  senderEmail: string;
  role: "Attendee" | "Organizer";
  category: "Ticket & QR Issue" | "NIBSS Payout" | "Capacity & Vibe Check" | "NDPA Data Request";
  orderRef?: string;
  subject: string;
  message: string;
  status: "OPEN" | "RESOLVED";
  createdAt: string;
  adminResponse?: string;
  respondedAt?: string;
}

export interface HostEventRecord {
  id: string;
  slug: string;
  title: string;
  status: "OPEN" | "UPCOMING" | "PAST";
  dateLabel: string;
  venue: string;
  city: string;
  isFree: boolean;
  ticketPriceNgn: number;
  totalApplicants: number;
  hardCapacity: number;
  checkedInCount: number;
  grossRevenueNgn: number;
  platformFeesNgn: number;
}

const SUPPORT_STORAGE_KEY = "slotty_superadmin_inquiries_v1";

export const INITIAL_SUPPORT_INQUIRIES: SupportInquiry[] = [
  {
    id: "SUP-9041",
    senderName: "Chinedu Okafor",
    senderEmail: "chinedu.okafor@gmail.com",
    role: "Attendee",
    category: "Ticket & QR Issue",
    orderRef: "SLT-8X2A9P",
    subject: "Transferred VIP Pass QR Refresh",
    message:
      "I transferred one of my two VIP passes to my colleague for Detty December Wave. Please confirm the old QR hash is invalidated.",
    status: "OPEN",
    createdAt: "2026-11-13 09:42 WAT",
  },
  {
    id: "SUP-9038",
    senderName: "Zainab Abdullahi",
    senderEmail: "zainab@abujatechconclave.ng",
    role: "Organizer",
    category: "Capacity & Vibe Check",
    subject: "Increase Hard Capacity from 500 to 750",
    message:
      "We booked Hall B expansion at International Conference Centre Abuja. Attaching fire marshal clearance for 250 extra seats.",
    status: "OPEN",
    createdAt: "2026-11-12 16:15 WAT",
  },
  {
    id: "SUP-9029",
    senderName: "Tunde Bakare",
    senderEmail: "tunde.b@yahoo.com",
    role: "Attendee",
    category: "NDPA Data Request",
    orderRef: "SLT-4M9K1L",
    subject: "NDPA 2023 Right of Erasure Request",
    message:
      "Please purge my phone number from marketing alerts while keeping my tax receipt archive intact.",
    status: "RESOLVED",
    createdAt: "2026-11-10 11:20 WAT",
    adminResponse:
      "Your phone number has been removed from promotional SMS/WhatsApp lists in compliance with NDPA 2023 Section 34. Statutory payment receipts remain archived.",
    respondedAt: "2026-11-10 13:05 WAT",
  },
];

export function getSupportInquiries(): SupportInquiry[] {
  if (typeof window === "undefined") return INITIAL_SUPPORT_INQUIRIES;
  try {
    const raw = window.localStorage.getItem(SUPPORT_STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(SUPPORT_STORAGE_KEY, JSON.stringify(INITIAL_SUPPORT_INQUIRIES));
      return INITIAL_SUPPORT_INQUIRIES;
    }
    return JSON.parse(raw) as SupportInquiry[];
  } catch {
    return INITIAL_SUPPORT_INQUIRIES;
  }
}

export function addSupportInquiry(
  inquiry: Omit<SupportInquiry, "id" | "status" | "createdAt">
): SupportInquiry {
  const existing = getSupportInquiries();
  const created: SupportInquiry = {
    ...inquiry,
    id: `SUP-${Math.floor(1000 + Math.random() * 9000)}`,
    status: "OPEN",
    createdAt: new Date().toLocaleString("en-NG", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }) + " WAT",
  };
  if (typeof window !== "undefined") {
    window.localStorage.setItem(SUPPORT_STORAGE_KEY, JSON.stringify([created, ...existing]));
  }
  return created;
}

export function replyToSupportInquiry(id: string, adminResponse: string): SupportInquiry[] {
  const existing = getSupportInquiries();
  const updated = existing.map((item) =>
    item.id === id
      ? {
          ...item,
          status: "RESOLVED" as const,
          adminResponse,
          respondedAt:
            new Date().toLocaleString("en-NG", {
              year: "numeric",
              month: "2-digit",
              day: "2-digit",
              hour: "2-digit",
              minute: "2-digit",
            }) + " WAT",
        }
      : item
  );
  if (typeof window !== "undefined") {
    window.localStorage.setItem(SUPPORT_STORAGE_KEY, JSON.stringify(updated));
  }
  return updated;
}

export const HOST_EVENTS_DATA: HostEventRecord[] = [
  {
    id: "evt-001",
    slug: "detty-december-wave-lagos-live",
    title: "Detty December Wave: Lagos Live",
    status: "OPEN",
    dateLabel: "Today • Gates Open 6:00 PM WAT",
    venue: "Landmark Centre, Victoria Island",
    city: "Lagos",
    isFree: false,
    ticketPriceNgn: 15000,
    totalApplicants: 482,
    hardCapacity: 500,
    checkedInCount: 319,
    grossRevenueNgn: 7230000,
    platformFeesNgn: 60250, // 0.5% + ₦50 per ticket
  },
  {
    id: "evt-002",
    slug: "abuja-tech-conclave-2026",
    title: "Abuja Tech & Startup Conclave",
    status: "OPEN",
    dateLabel: "Live Registration • Nov 15, 2026",
    venue: "International Conference Centre",
    city: "Abuja",
    isFree: false,
    ticketPriceNgn: 10000,
    totalApplicants: 340,
    hardCapacity: 500,
    checkedInCount: 0,
    grossRevenueNgn: 3400000,
    platformFeesNgn: 34000,
  },
  {
    id: "evt-003",
    slug: "alte-culture-night-eko",
    title: "Alté Culture Night: Eko Edition",
    status: "UPCOMING",
    dateLabel: "Dec 19, 2026 • 8:00 PM WAT",
    venue: "Muri Okunola Park",
    city: "Lagos",
    isFree: false,
    ticketPriceNgn: 8000,
    totalApplicants: 215,
    hardCapacity: 400,
    checkedInCount: 0,
    grossRevenueNgn: 1720000,
    platformFeesNgn: 19350,
  },
  {
    id: "evt-004",
    slug: "lagos-open-source-hackathon",
    title: "Lagos Open-Source Builders Summit",
    status: "UPCOMING",
    dateLabel: "Dec 28, 2026 • 10:00 AM WAT",
    venue: "Zone Tech Park, Gbagada",
    city: "Lagos",
    isFree: true,
    ticketPriceNgn: 0,
    totalApplicants: 290,
    hardCapacity: 300,
    checkedInCount: 0,
    grossRevenueNgn: 0,
    platformFeesNgn: 0, // Free events = ₦0 platform fee
  },
  {
    id: "evt-005",
    slug: "port-harcourt-afro-fusion-fest",
    title: "Port Harcourt Afro-Fusion Fest",
    status: "PAST",
    dateLabel: "Oct 24, 2026 • Completed",
    venue: "Obi Wali International Conference Centre",
    city: "Port Harcourt",
    isFree: false,
    ticketPriceNgn: 12000,
    totalApplicants: 600,
    hardCapacity: 600,
    checkedInCount: 584,
    grossRevenueNgn: 7200000,
    platformFeesNgn: 66000,
  },
  {
    id: "evt-006",
    slug: "yaba-founders-mixer-q3",
    title: "Yaba Founders & Creators Mixer",
    status: "PAST",
    dateLabel: "Sep 18, 2026 • Completed",
    venue: "CcHUB Rooftop, Yaba",
    city: "Lagos",
    isFree: true,
    ticketPriceNgn: 0,
    totalApplicants: 180,
    hardCapacity: 180,
    checkedInCount: 171,
    grossRevenueNgn: 0,
    platformFeesNgn: 0,
  },
];