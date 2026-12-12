/**
 * Port for payment providers. Paystack is the first adapter; Flutterwave can
 * be added by implementing this interface without touching checkout,
 * refunds or payouts. All amounts are integer minor units.
 */
export interface InitializePaymentInput {
  reference: string;
  amountMinor: number;
  currency: string;
  email: string;
  callbackUrl: string;
  metadata: Record<string, string | number>;
  /**
   * Instant settlement: split the payment at charge time. `transactionChargeMinor`
   * (Slotty's fee) settles to Slotty's main account; the rest, less the
   * processing fee, settles to the host's subaccount.
   */
  split?: { subaccountCode: string; transactionChargeMinor: number };
}

export interface InitializePaymentResult {
  authorizationUrl: string;
  accessCode: string;
  reference: string;
}

export type ProviderTransactionStatus = 'success' | 'failed' | 'abandoned' | 'pending' | 'reversed' | 'unknown';

export interface VerifiedTransaction {
  reference: string;
  status: ProviderTransactionStatus;
  amountMinor: number;
  currency: string;
  providerTransactionId: string;
  paidAt: Date | null;
  channel: string | null;
  gatewayResponse: string | null;
  /** The provider's own processing fee on this transaction (kobo), as it reports it. Null if not reported. */
  feesMinor: number | null;
  /** Subaccount the transaction was split with (instant settlement), or null. */
  subaccountCode: string | null;
}

export interface RefundResult {
  providerRefundId: string;
  status: 'pending' | 'processing' | 'processed' | 'failed';
}

export interface Bank {
  name: string;
  code: string;
}

export interface ResolvedAccount {
  accountName: string;
  accountNumber: string;
}

export interface TransferResult {
  transferCode: string;
  status: 'pending' | 'success' | 'failed' | 'otp' | 'processing';
}

export type ProviderDisputeStatus = 'AWAITING_MERCHANT_FEEDBACK' | 'AWAITING_BANK_FEEDBACK' | 'PENDING' | 'RESOLVED';
/** MERCHANT_ACCEPTED: the buyer was refunded (Slotty lost). DECLINED: the dispute was rejected (Slotty kept the money). */
export type ProviderDisputeResolution = 'MERCHANT_ACCEPTED' | 'DECLINED' | null;

export interface ProviderDispute {
  id: string;
  transactionReference: string;
  /** Original transaction amount. */
  transactionAmountMinor: number;
  /** Amount refunded to the buyer on resolution (0 until then). */
  refundAmountMinor: number;
  currency: string;
  status: ProviderDisputeStatus;
  resolution: ProviderDisputeResolution;
  category: string | null;
  dueAt: Date | null;
  resolvedAt: Date | null;
  createdAt: Date;
  evidenceSubmitted: boolean;
}

export interface DisputeEvidenceInput {
  customerEmail: string;
  customerName: string;
  customerPhone: string;
  serviceDetails: string;
  deliveryDate?: Date | null;
}

/** Normalised webhook event, independent of the provider's payload shape. */
export type PaymentWebhookEvent =
  | { kind: 'charge.success'; reference: string; dedupeKey: string }
  | { kind: 'refund'; providerRefundId: string; transactionReference: string; status: 'processed' | 'failed' | 'pending'; dedupeKey: string }
  | { kind: 'transfer'; reference: string; transferCode: string; status: 'success' | 'failed' | 'reversed'; reason?: string; dedupeKey: string }
  | { kind: 'dispute'; providerDisputeId: string; dedupeKey: string }
  | { kind: 'ignored'; type: string; dedupeKey: string };

export abstract class PaymentProvider {
  abstract readonly name: string;
  abstract initializeTransaction(input: InitializePaymentInput): Promise<InitializePaymentResult>;
  abstract verifyTransaction(reference: string): Promise<VerifiedTransaction>;
  abstract refund(input: { transactionReference: string; amountMinor: number; note: string }): Promise<RefundResult>;
  abstract listBanks(): Promise<Bank[]>;
  abstract resolveAccount(accountNumber: string, bankCode: string): Promise<ResolvedAccount>;
  /** Settlement subaccount for instant settlement. Slotty's share is set per transaction, never as a percentage. */
  abstract createSubaccount(input: { businessName: string; bankCode: string; accountNumber: string; description?: string }): Promise<string>;
  abstract createTransferRecipient(input: { name: string; accountNumber: string; bankCode: string }): Promise<string>;
  abstract initiateTransfer(input: { amountMinor: number; recipientCode: string; reference: string; reason: string }): Promise<TransferResult>;
  abstract fetchDispute(id: string): Promise<ProviderDispute>;
  /** Disputes created in [from, to), newest first, one page at a time. */
  abstract listDisputes(input: { from: Date; to: Date; page: number; perPage: number }): Promise<ProviderDispute[]>;
  abstract submitDisputeEvidence(id: string, input: DisputeEvidenceInput): Promise<void>;
  /** Must use a constant-time comparison. */
  abstract verifyWebhookSignature(rawBody: Buffer, signature: string | undefined): boolean;
  abstract parseWebhook(rawBody: Buffer): PaymentWebhookEvent;
}
