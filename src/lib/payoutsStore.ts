export interface BankDetails {
  bankName: string;
  bankCode: string;
  accountNumber: string;
  accountName: string;
  isVerified: boolean;
}

export interface PayoutRecord {
  id: string;
  reference: string;
  eventId: string;
  eventTitle: string;
  grossAmount: number;
  platformFee: number; // Calculated at 0.5% + ₦50
  netPayout: number;
  status: "PAID" | "PROCESSING" | "PENDING";
  bankAccount: string;
  initiatedAt: string;
  completedAt?: string;
}

let MOCK_BANK_DETAILS: BankDetails = {
  bankName: "Guaranty Trust Bank (GTB)",
  bankCode: "058",
  accountNumber: "0123456789",
  accountName: "SLOTTY AFRICA LIVE EVENTS LTD",
  isVerified: true,
};

const INITIAL_PAYOUTS: PayoutRecord[] = [
  {
    id: "pay-901",
    reference: "SLT-PAY-882190",
    eventId: "evt-001",
    eventTitle: "Detty December Wave: Lagos Live",
    grossAmount: 34500000,
    platformFee: 172600, // 0.5% of ₦34.5M + ₦100 per fee rule
    netPayout: 34327400,
    status: "PAID",
    bankAccount: "GTBank (****6789)",
    initiatedAt: "2026-10-15T10:30:00Z",
    completedAt: "2026-10-15T11:00:00Z",
  },
  {
    id: "pay-902",
    reference: "SLT-PAY-441209",
    eventId: "evt-002",
    eventTitle: "TechX Summit West Africa",
    grossAmount: 7500000,
    platformFee: 37550,
    netPayout: 7462450,
    status: "PROCESSING",
    bankAccount: "GTBank (****6789)",
    initiatedAt: new Date(Date.now() - 3600000 * 5).toISOString(),
  },
];

declare global {
  var __SLOTTY_PAYOUTS__: PayoutRecord[] | undefined;
  var __SLOTTY_BANK_DETAILS__: BankDetails | undefined;
}

if (!globalThis.__SLOTTY_PAYOUTS__) {
  globalThis.__SLOTTY_PAYOUTS__ = INITIAL_PAYOUTS;
}
if (!globalThis.__SLOTTY_BANK_DETAILS__) {
  globalThis.__SLOTTY_BANK_DETAILS__ = MOCK_BANK_DETAILS;
}

export const MOCK_PAYOUTS = globalThis.__SLOTTY_PAYOUTS__;
export function getBankDetails() {
  return globalThis.__SLOTTY_BANK_DETAILS__!;
}
export function updateBankDetails(details: BankDetails) {
  globalThis.__SLOTTY_BANK_DETAILS__ = details;
}