/** Capabilities a single user account can hold at the same time (a host is also an attendee). */
export enum Role {
  Attendee = 'ATTENDEE',
  Host = 'HOST',
  GateStaff = 'GATE_STAFF',
  Admin = 'ADMIN',
}

export enum UserStatus {
  Active = 'ACTIVE',
  Suspended = 'SUSPENDED',
  Deleted = 'DELETED',
}

/** How a person first became a user. Used for the admin user-counter breakdown. */
export enum UserSource {
  Registration = 'REGISTRATION',
  OtpLogin = 'OTP_LOGIN',
  Google = 'GOOGLE',
  TicketPurchase = 'TICKET_PURCHASE',
  HostSignup = 'HOST_SIGNUP',
  GateStaffInvite = 'GATE_STAFF_INVITE',
}

export enum HostVerificationStatus {
  Unverified = 'UNVERIFIED',
  Pending = 'PENDING',
  Verified = 'VERIFIED',
  Rejected = 'REJECTED',
}

export enum EventStatus {
  Draft = 'DRAFT',
  PendingReview = 'PENDING_REVIEW',
  Published = 'PUBLISHED',
  SoldOut = 'SOLD_OUT',
  Ended = 'ENDED',
  Cancelled = 'CANCELLED',
  Suspended = 'SUSPENDED',
}

/** Statuses in which tickets may be sold or claimed. */
export const SELLABLE_EVENT_STATUSES: readonly EventStatus[] = [EventStatus.Published, EventStatus.SoldOut];
/** Statuses visible on public endpoints. */
export const PUBLIC_EVENT_STATUSES: readonly EventStatus[] = [EventStatus.Published, EventStatus.SoldOut, EventStatus.Ended];

export enum RefundPolicyType {
  NoRefunds = 'NO_REFUNDS',
  UntilDate = 'UNTIL_DATE',
  FullRefund = 'FULL_REFUND',
}

export enum FeeBearer {
  Host = 'HOST',
  Buyer = 'BUYER',
}

export enum OrderStatus {
  Pending = 'PENDING',
  AwaitingPayment = 'AWAITING_PAYMENT',
  Paid = 'PAID',
  Failed = 'FAILED',
  Expired = 'EXPIRED',
  PartiallyRefunded = 'PARTIALLY_REFUNDED',
  Refunded = 'REFUNDED',
  Cancelled = 'CANCELLED',
}

/** Where the money of a paid order settled. */
export enum SettlementMode {
  /**
   * Split at Paystack: ticket face value settled straight to the host's
   * subaccount, only Slotty's fee to Slotty. Never part of the manual
   * payout (withdrawal) balance.
   */
  DirectSplitSettled = 'DIRECT_SPLIT_SETTLED',
  /** Whole amount settled to Slotty; host share is paid out via manual payouts (legacy). */
  PlatformBalance = 'PLATFORM_BALANCE',
}

export enum ReservationStatus {
  Active = 'ACTIVE',
  Converted = 'CONVERTED',
  Released = 'RELEASED',
}

export enum PaymentStatus {
  Initialized = 'INITIALIZED',
  Succeeded = 'SUCCEEDED',
  Failed = 'FAILED',
  Abandoned = 'ABANDONED',
  /** Money was received but no tickets could be issued; an automatic refund is in progress. */
  RequiresRefund = 'REQUIRES_REFUND',
  Refunded = 'REFUNDED',
}

export enum TicketStatus {
  Valid = 'VALID',
  Used = 'USED',
  Refunded = 'REFUNDED',
  Cancelled = 'CANCELLED',
}

export enum CapacityRequestStatus {
  Pending = 'PENDING',
  Approved = 'APPROVED',
  Rejected = 'REJECTED',
  Cancelled = 'CANCELLED',
}

export enum RefundStatus {
  Requested = 'REQUESTED',
  /** Approved once; amount is above the large-refund threshold so a second admin must approve. */
  AwaitingSecondApproval = 'AWAITING_SECOND_APPROVAL',
  Approved = 'APPROVED',
  Processing = 'PROCESSING',
  Processed = 'PROCESSED',
  Rejected = 'REJECTED',
  Failed = 'FAILED',
}

export enum RefundInitiator {
  Attendee = 'ATTENDEE',
  Admin = 'ADMIN',
  /** Automatic refunds: event cancellation/suspension, or paid-but-unfulfillable orders. */
  System = 'SYSTEM',
}

export enum PayoutStatus {
  Requested = 'REQUESTED',
  Approved = 'APPROVED',
  Processing = 'PROCESSING',
  Paid = 'PAID',
  Rejected = 'REJECTED',
  Failed = 'FAILED',
}

export enum ApprovalType {
  LargeRefund = 'LARGE_REFUND',
  BankDetailsChange = 'BANK_DETAILS_CHANGE',
}

export enum ApprovalStatus {
  Pending = 'PENDING',
  Approved = 'APPROVED',
  Rejected = 'REJECTED',
}

export enum NotificationChannel {
  Email = 'EMAIL',
  Sms = 'SMS',
  WhatsApp = 'WHATSAPP',
}

export enum NotificationStatus {
  Queued = 'QUEUED',
  Sent = 'SENT',
  Failed = 'FAILED',
  Skipped = 'SKIPPED',
}

export enum OtpPurpose {
  Login = 'LOGIN',
  VerifyEmail = 'VERIFY_EMAIL',
  VerifyPhone = 'VERIFY_PHONE',
  PasswordReset = 'PASSWORD_RESET',
}

export enum OtpChannel {
  Email = 'EMAIL',
  Sms = 'SMS',
}

export enum ConsentType {
  Analytics = 'ANALYTICS',
  Marketing = 'MARKETING',
  TermsOfService = 'TERMS_OF_SERVICE',
  PrivacyPolicy = 'PRIVACY_POLICY',
}

export enum DataRequestType {
  Access = 'ACCESS',
  Correction = 'CORRECTION',
  Deletion = 'DELETION',
}

export enum DataRequestStatus {
  Pending = 'PENDING',
  InProgress = 'IN_PROGRESS',
  Completed = 'COMPLETED',
  Rejected = 'REJECTED',
}

export enum ReportStatus {
  Open = 'OPEN',
  Reviewing = 'REVIEWING',
  ActionTaken = 'ACTION_TAKEN',
  Dismissed = 'DISMISSED',
}

export enum ReportReason {
  Fraud = 'FRAUD',
  Misleading = 'MISLEADING',
  Inappropriate = 'INAPPROPRIATE',
  Duplicate = 'DUPLICATE',
  Other = 'OTHER',
}

export enum CheckInResult {
  Valid = 'VALID',
  AlreadyUsed = 'ALREADY_USED',
  Invalid = 'INVALID',
  WrongEvent = 'WRONG_EVENT',
  NotAdmissible = 'NOT_ADMISSIBLE',
}
