import { HttpException, HttpStatus } from '@nestjs/common';

/** Stable, machine-readable error codes. The frontend switches on these, not on messages. */
export enum ErrorCode {
  ValidationFailed = 'VALIDATION_FAILED',
  Unauthorized = 'UNAUTHORIZED',
  Forbidden = 'FORBIDDEN',
  NotFound = 'NOT_FOUND',
  Conflict = 'CONFLICT',
  RateLimited = 'RATE_LIMITED',
  InternalError = 'INTERNAL_ERROR',
  ServiceUnavailable = 'SERVICE_UNAVAILABLE',

  AccountSuspended = 'ACCOUNT_SUSPENDED',
  InvalidCredentials = 'INVALID_CREDENTIALS',
  OtpInvalid = 'OTP_INVALID',
  OtpExpired = 'OTP_EXPIRED',
  OtpAttemptsExceeded = 'OTP_ATTEMPTS_EXCEEDED',
  RefreshTokenInvalid = 'REFRESH_TOKEN_INVALID',
  RefreshTokenReused = 'REFRESH_TOKEN_REUSED',
  MfaRequired = 'MFA_REQUIRED',
  MfaInvalid = 'MFA_INVALID',
  IdentityConflict = 'IDENTITY_CONFLICT',

  EventNotSellable = 'EVENT_NOT_SELLABLE',
  EventInvalidTransition = 'EVENT_INVALID_TRANSITION',
  TicketTypeNotOnSale = 'TICKET_TYPE_NOT_ON_SALE',
  CapacityExceeded = 'CAPACITY_EXCEEDED',
  CapacityLimitExceeded = 'HOST_CAPACITY_LIMIT_EXCEEDED',
  CapacityReductionNotAllowed = 'CAPACITY_REDUCTION_NOT_ALLOWED',
  /** Published events: raise capacity through a capacity request. */
  CapacityIncreaseRequiresRequest = 'CAPACITY_INCREASE_REQUIRES_REQUEST',
  OrderQuantityInvalid = 'ORDER_QUANTITY_INVALID',
  TooManyPendingOrders = 'TOO_MANY_PENDING_ORDERS',
  ReservationExpired = 'RESERVATION_EXPIRED',
  OrderNotPayable = 'ORDER_NOT_PAYABLE',

  PaymentProviderError = 'PAYMENT_PROVIDER_ERROR',
  WebhookSignatureInvalid = 'WEBHOOK_SIGNATURE_INVALID',

  RefundNotAllowed = 'REFUND_NOT_ALLOWED',
  PayoutNotAllowed = 'PAYOUT_NOT_ALLOWED',
  InsufficientBalance = 'INSUFFICIENT_BALANCE',
  HostFundsRequired = 'HOST_FUNDS_REQUIRED',
  BankAccountUnderReview = 'BANK_ACCOUNT_UNDER_REVIEW',
  DirectorCodeInvalid = 'DIRECTOR_CODE_INVALID',
  InstantSettlementNotEligible = 'INSTANT_SETTLEMENT_NOT_ELIGIBLE',
  SecondApprovalRequired = 'SECOND_APPROVAL_REQUIRED',
  SelfApprovalNotAllowed = 'SELF_APPROVAL_NOT_ALLOWED',
  HostNotVerified = 'HOST_NOT_VERIFIED',
  BankNameMismatch = 'BANK_NAME_MISMATCH',
  /** Paid tickets need a linked, verified payout bank account. */
  PayoutAccountRequired = 'PAYOUT_ACCOUNT_REQUIRED',

  TransactionsUnavailable = 'TRANSACTIONS_UNAVAILABLE',
}

export interface AppExceptionOptions {
  details?: unknown;
  cause?: unknown;
}

/** Domain error carrying an HTTP status and a stable error code. */
export class AppException extends HttpException {
  constructor(
    public readonly code: ErrorCode,
    message: string,
    status: HttpStatus,
    public readonly extra: AppExceptionOptions = {},
  ) {
    super({ code, message, details: extra.details }, status, { cause: extra.cause });
  }

  static notFound(entity: string): AppException {
    return new AppException(ErrorCode.NotFound, `${entity} not found`, HttpStatus.NOT_FOUND);
  }

  static forbidden(message = 'You do not have access to this resource'): AppException {
    return new AppException(ErrorCode.Forbidden, message, HttpStatus.FORBIDDEN);
  }

  static badRequest(code: ErrorCode, message: string, details?: unknown): AppException {
    return new AppException(code, message, HttpStatus.BAD_REQUEST, { details });
  }

  static conflict(code: ErrorCode, message: string, details?: unknown): AppException {
    return new AppException(code, message, HttpStatus.CONFLICT, { details });
  }

  static unprocessable(code: ErrorCode, message: string, details?: unknown): AppException {
    return new AppException(code, message, HttpStatus.UNPROCESSABLE_ENTITY, { details });
  }
}
