export interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: PaginationMetaDto;
}

export interface PaginationMetaDto {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export type UserRole = "ATTENDEE" | "HOST" | "GATE_STAFF" | "ADMIN";
export type UserStatus = "ACTIVE" | "SUSPENDED" | "DELETED";

export interface UserResponseDto {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  emailVerified: boolean;
  phoneVerified: boolean;
  hasPassword: boolean;
  roles: UserRole[];
  status: UserStatus;
  createdAt: string;
}

export interface AuthTokensDto {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresIn: number;
  refreshTokenExpiresAt: string;
  user: UserResponseDto;
  isNewUser: boolean;
  mfaRequired: boolean;
}

export interface BankDetailsResponseDto {
  bankName: string;
  accountNumberLast4: string;
  accountName: string;
  verifiedAt: string;
}

export interface HostProfileResponseDto {
  id: string;
  hostId?: string;
  userId: string;
  displayName: string;
  organisationName?: string;
  bio?: string;
  avatarUrl?: string;
  legalName?: string;
  verificationStatus: "UNVERIFIED" | "PENDING" | "VERIFIED" | "REJECTED";
  verificationNote?: string | null;
  isVerified: boolean;
  socials?: {
    instagram?: string | null;
    twitter?: string | null;
    tiktok?: string | null;
    website?: string | null;
  } | null;
  bankDetails?: BankDetailsResponseDto | null;
  maxCapacityPerTicketType: number | null;
  earlyPayoutEnabled: boolean;
  createdAt: string;
}

export interface CategoryRefDto {
  id: string;
  name: string;
  slug: string;
}

export interface HostRefDto {
  hostId: string;
  displayName: string;
  isVerified: boolean;
}

export type EventStatus =
  | "DRAFT"
  | "PENDING_REVIEW"
  | "PUBLISHED"
  | "SOLD_OUT"
  | "ENDED"
  | "CANCELLED"
  | "SUSPENDED";

export interface EventSummaryDto {
  id: string;
  slug: string;
  title: string;
  bannerUrl?: string;
  startAt: string;
  endAt: string;
  timezone: string;
  isVirtual: boolean;
  city?: string;
  venueName?: string;
  category?: CategoryRefDto;
  minPriceMinor: number;
  maxPriceMinor: number;
  currency: string;
  isFree: boolean;
  status: EventStatus;
  host?: HostRefDto;
  shareUrl: string;
}

export interface PublicTicketTypeDto {
  id: string;
  name: string;
  description?: string;
  priceMinor: number;
  currency: string;
  remaining: number;
  minPerOrder: number;
  maxPerOrder: number;
  salesStartAt?: string | null;
  salesEndAt?: string | null;
  saleState: "ON_SALE" | "SOLD_OUT" | "NOT_STARTED" | "ENDED" | "INACTIVE";
}

export interface EventDetailDto extends EventSummaryDto {
  description: string;
  gallery: string[];
  venue: {
    name?: string;
    address?: string;
    city?: string;
    state?: string;
    country: string;
    mapUrl?: string;
  };
  refundPolicy: {
    type: "NO_REFUNDS" | "UNTIL_DATE" | "FULL_REFUND";
    refundDeadline?: string | null;
    summary: string;
  };
  feeBearer: "HOST" | "BUYER";
  customQuestions: {
    key: string;
    label: string;
    type: "TEXT" | "SELECT" | "NUMBER";
    options: string[];
    required: boolean;
  }[];
  ticketTypes: PublicTicketTypeDto[];
  hostProfile?: {
    hostId: string;
    displayName: string;
    organisationName?: string;
    bio?: string;
    avatarUrl?: string;
    isVerified: boolean;
    memberSince: string;
    socials?: {
      instagram?: string | null;
      twitter?: string | null;
      tiktok?: string | null;
      website?: string | null;
    } | null;
  };
}

export interface OrderItemResponseDto {
  ticketTypeId: string;
  name: string;
  unitPriceMinor: number;
  quantity: number;
  lineTotalMinor: number;
}

export interface OrderResponseDto {
  reference: string;
  status:
    | "PENDING"
    | "AWAITING_PAYMENT"
    | "PAID"
    | "FAILED"
    | "EXPIRED"
    | "PARTIALLY_REFUNDED"
    | "REFUNDED"
    | "CANCELLED";
  eventId: string;
  eventTitle?: string;
  items: OrderItemResponseDto[];
  buyerName: string;
  buyerEmail: string;
  subtotalMinor: number;
  feeMinor: number;
  totalMinor: number;
  feeBearer: "HOST" | "BUYER";
  currency: string;
  ticketCount: number;
  refundedMinor: number;
  expiresAt?: string | null;
  paidAt?: string | null;
  failureReason?: string | null;
  createdAt: string;
}

export interface TicketDto {
  id: string;
  orderReference: string;
  ticketTypeName: string;
  holderName: string;
  unitPriceMinor: number;
  status: "VALID" | "USED" | "REFUNDED" | "CANCELLED";
  usedAt?: string | null;
  issuedAt: string;
  event: {
    id: string;
    title: string;
    slug: string;
    bannerUrl?: string;
    startAt: string;
    endAt: string;
    timezone: string;
    isVirtual: boolean;
    venueName?: string;
    venueAddress?: string;
    city?: string;
    mapUrl?: string;
  };
}

export interface TicketDetailDto extends TicketDto {
  qrPayload: string;
  qrImageDataUrl: string;
}

export interface HostOverviewDto {
  totalEvents: number;
  upcomingEvents: number;
  ticketsSold: number;
  grossSalesMinor: number;
  netRevenueMinor: number;
}

export interface HostBalanceDto {
  currency: string;
  totalEarnedMinor: number;
  releasedMinor: number;
  pendingReleaseMinor: number;
  pendingRefundsMinor: number;
  paidOutMinor: number;
  inFlightPayoutsMinor: number;
  availableMinor: number;
  earlyAvailableMinor: number;
  holdHoursAfterEventEnd: number;
}

export interface BankDto {
  name: string;
  code: string;
}

export function formatNairaFromMinor(minor: number | undefined | null): string {
  const naira = Math.round(Number(minor || 0)) / 100;
  return `₦${naira.toLocaleString("en-NG", {
    minimumFractionDigits: naira % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export interface CategoryDto {
  id: string;
  name: string;
  slug: string;
  description?: string;
  isActive: boolean;
  sortOrder: number;
}

export interface CityDto {
  id: string;
  name: string;
  slug: string;
  state?: string;
  country: string;
  isActive: boolean;
  sortOrder: number;
}

export interface CheckoutItemDto {
  ticketTypeId: string;
  quantity: number;
}

export interface CheckoutDto {
  eventId: string;
  items: CheckoutItemDto[];
  buyer: {
    name: string;
    email: string;
    phone?: string;
  };
  answers?: { key: string; value: string }[];
}

export interface PaymentInstructionsDto {
  provider: string;
  authorizationUrl: string;
  accessCode: string;
  reference: string;
  publicKey: string;
}

export interface CheckoutResponseDto {
  order: OrderResponseDto;
  payment: PaymentInstructionsDto | null;
}

export interface OrderStatusDto {
  reference: string;
  status: OrderResponseDto["status"];
  ticketCount: number;
  expiresAt?: string | null;
  eventTitle?: string;
}

export interface GateAssignmentDto {
  eventId: string;
  title: string;
  startAt: string;
  endAt: string;
  venueName?: string;
  hostId: string;
  access: "HOST" | "GATE_STAFF";
}

export interface CheckInStatsDto {
  checkedIn: number;
  total: number;
}

export interface ScanResultDto {
  result: "VALID" | "ALREADY_USED" | "INVALID" | "WRONG_EVENT" | "NOT_ADMISSIBLE";
  message: string;
  ticket?: {
    id: string;
    holderName: string;
    ticketTypeName: string;
  };
  usedAt?: string | null;
  usedBy?: string | null;
  ticketEventTitle?: string;
  stats: CheckInStatsDto;
}

export interface HostTicketTypeDto extends PublicTicketTypeDto {
  capacity: number;
  soldCount: number;
  reservedCount: number;
  isActive: boolean;
  sortOrder: number;
  capacityLocked: boolean;
}

export interface HostEventDto extends EventDetailDto {
  ticketTypes: HostTicketTypeDto[];
  onlineUrl?: string | null;
  reviewNote?: string | null;
  cancellationReason?: string | null;
  suspensionReason?: string | null;
  publishedAt?: string | null;
  totals: {
    capacity: number;
    sold: number;
    reserved: number;
    remaining: number;
  };
  createdAt: string;
}

export interface TicketTypeSalesDto {
  ticketTypeId: string;
  name: string;
  priceMinor: number;
  capacity: number;
  sold: number;
  reserved: number;
  remaining: number;
  checkedIn: number;
  grossMinor: number;
}

export interface EventDashboardDto {
  eventId: string;
  title: string;
  status: EventStatus;
  ticketsSold: number;
  remainingCapacity: number;
  ordersCount: number;
  grossSalesMinor: number;
  netRevenueMinor: number;
  refundedMinor: number;
  checkedIn: number;
  ticketTypes: TicketTypeSalesDto[];
}

export interface AttendeeDto {
  ticketId: string;
  holderName: string;
  email: string;
  phone?: string | null;
  ticketTypeName: string;
  status: "VALID" | "USED" | "REFUNDED" | "CANCELLED";
  orderReference: string;
  checkedInAt?: string | null;
  answers: Record<string, string>;
  purchasedAt: string;
}

export interface PayoutDto {
  id: string;
  reference: string;
  hostId: string;
  amountMinor: number;
  currency: string;
  status: "REQUESTED" | "APPROVED" | "PROCESSING" | "PAID" | "REJECTED" | "FAILED";
  isEarly: boolean;
  bankName: string;
  accountNumberLast4: string;
  accountName: string;
  requestedAt: string;
  paidAt?: string | null;
  decisionNote?: string | null;
  failureReason?: string | null;
}

export interface GateStaffDto {
  id: string;
  userId: string;
  name?: string;
  email?: string | null;
  phone?: string | null;
  label?: string;
  allEvents: boolean;
  eventIds: string[];
  isActive: boolean;
  createdAt: string;
}

export interface AdminDashboardDto {
  users: {
    totalUsers: number;
    newToday: number;
    newThisWeek: number;
    newThisMonth: number;
    attendeesOnly: number;
    hostsOnly: number;
    attendeesAndHosts: number;
    bySource: Record<string, number>;
  };
  growth: { date: string; newUsers: number }[];
  visitors: { date: string; pageViews: number; uniqueVisitors: number }[];
  visitorConversionRate: number | null;
  totalEvents: number;
  liveEvents: number;
  ticketsSold: number;
  grossSalesMinor: number;
  slottyFeeRevenueMinor: number;
  refundedMinor: number;
  issuedRefundsMinor: number;
  soldOutEvents: number;
  anonymousVisitorsTotal: number;
  dailySeries: {
    date: string;
    grossSalesMinor: number;
    feeRevenueMinor: number;
    ordersPaid: number;
    newSignups: number;
  }[];
  pending: {
    capacityRequests: number;
    hostVerifications: number;
    reportedEvents: number;
    refundRequests: number;
    approvals: number;
    dataRequests: number;
    disputesAwaitingEvidence: number;
    breachesAwaitingNdpc: number;
    newComplaints: number;
    newContactMessages: number;
  };
}

export interface RefundResponseDto {
  id: string;
  orderReference: string;
  eventId: string;
  eventTitle?: string;
  ticketIds: string[];
  amountMinor: number;
  currency: string;
  reason: string;
  status:
    | "REQUESTED"
    | "AWAITING_SECOND_APPROVAL"
    | "APPROVED"
    | "PROCESSING"
    | "PROCESSED"
    | "REJECTED"
    | "FAILED";
  initiator: "ATTENDEE" | "ADMIN" | "SYSTEM";
  decisionNote?: string | null;
  failureReason?: string | null;
  processedAt?: string | null;
  requiresSecondApproval: boolean;
  createdAt: string;
}

export interface CapacityRequestDto {
  id: string;
  eventId: string;
  eventTitle?: string;
  ticketTypeId: string;
  ticketTypeName?: string;
  hostId: string;
  hostName?: string;
  currentCapacity: number;
  soldAtRequest: number;
  soldNow?: number;
  requestedCapacity: number;
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
  approvedCapacity?: number | null;
  decisionNote?: string | null;
  createdAt: string;
}

export interface ReportDto {
  id: string;
  eventId: string;
  eventTitle?: string;
  reason: "FRAUD" | "MISLEADING" | "INAPPROPRIATE" | "DUPLICATE" | "OTHER";
  details?: string;
  status: "OPEN" | "REVIEWING" | "ACTION_TAKEN" | "DISMISSED";
  resolutionNote?: string | null;
  createdAt: string;
}