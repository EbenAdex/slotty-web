export type DirectorCodePurpose = "REGISTRATION" | "CHECKOUT_FEE" | "BOTH";

export type DirectorCodeStatus =
  | "ACTIVE"
  | "LIVE"
  | "SCHEDULED"
  | "PAUSED"
  | "EXPIRED"
  | "EXHAUSTED";

export type DirectorAttributionEventType =
  | "SIGNUP"
  | "HOST_ONBOARD"
  | "CHECKOUT";

export interface DirectorProfile {
  id: string;
  userId?: string | null;
  name: string;
  email?: string | null;
  phone?: string | null;
  isActive?: boolean;
  codesCount?: number;
  activeCodesCount?: number;
  liveCodesCount?: number;
  totalAttributions?: number;
  signupsCount?: number;
  hostOnboardsCount?: number;
  checkoutsCount?: number;
  totalSavingsMinor?: number;
  createdAt?: string;
}

export interface CreateDirectorPayload {
  name: string;
  email?: string;
  phone?: string;
  userId?: string;
}

export interface UpdateDirectorPayload {
  name?: string;
  email?: string | null;
  phone?: string | null;
  isActive?: boolean;
}

export interface DirectorCodeRecord {
  id: string;
  code: string;
  directorId: string;
  directorName?: string;
  directorEmail?: string | null;
  label?: string | null;
  purpose: DirectorCodePurpose;
  status?: DirectorCodeStatus;
  isActive: boolean;
  standardFeeBps: number;
  discountedFeeBps: number;
  startsAt?: string | null;
  expiresAt?: string | null;
  maxUses?: number | null;
  usedCount: number;
  lastNote?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateDirectorCodePayload {
  directorId: string;
  code: string;
  purpose: DirectorCodePurpose;
  isActive?: boolean;
  startsAt?: string;
  expiresAt?: string | null;
  maxUses?: number | null;
  standardFeeBps?: number;
  discountedFeeBps?: number;
  label?: string;
}

export interface UpdateDirectorCodePayload {
  code?: string; // Only allowed while usedCount === 0
  purpose?: DirectorCodePurpose;
  startsAt?: string;
  expiresAt?: string | null;
  maxUses?: number | null;
  standardFeeBps?: number;
  discountedFeeBps?: number;
  label?: string | null;
}

export interface DirectorCodeNotePayload {
  note?: string;
}

export interface DirectorAttributionRecord {
  id: string;
  directorId: string;
  directorName?: string;
  code?: string;
  codeUsed?: string;
  eventType: DirectorAttributionEventType;
  userId?: string | null;
  userName?: string | null;
  userEmail?: string | null;
  hostName?: string | null;
  orderReference?: string | null;
  originalFeeMinor?: number | null;
  discountedFeeMinor?: number | null;
  savingsMinor?: number | null;
  currency?: string | null;
  message?: string | null;
  createdAt: string;
}

export interface AdminNotificationRecord {
  id: string;
  type?: string;
  title?: string;
  message?: string;
  body?: string;
  read?: boolean;
  isRead?: boolean;
  readAt?: string | null;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
}

export interface ValidateDirectorCodePayload {
  code: string;
  context: "signup" | "checkout";
  eventId?: string;
  subtotalMinor?: number;
  currency?: string;
}

export interface ValidatedDirectorCode {
  valid: true;
  code: string;
  purpose?: DirectorCodePurpose;
  directorName?: string;
  standardFeeBps?: number;
  discountedFeeBps?: number;
  feeBearer?: "HOST" | "BUYER";
  currency?: string;
  subtotalMinor?: number;
  originalFeeMinor?: number;
  discountedFeeMinor?: number;
  savingsMinor?: number;
  originalTotalMinor?: number;
  finalTotalMinor?: number;
  expiresAt?: string | null;
  message?: string;
}

export interface InvalidDirectorCode {
  valid: false;
  reason?: string;
  message?: string;
}

export type ValidateDirectorCodeResponse =
  | ValidatedDirectorCode
  | InvalidDirectorCode;

export interface OrderDirectorDiscount {
  code: string;
  originalFeeMinor: number;
  discountedFeeMinor: number;
  savingsMinor: number;
}