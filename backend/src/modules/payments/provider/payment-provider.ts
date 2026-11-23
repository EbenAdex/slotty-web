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

/** Normalised webhook event, independent of the provider's payload shape. */
export type PaymentWebhookEvent =
  | { kind: 'charge.success'; reference: string; dedupeKey: string }
  | { kind: 'refund'; providerRefundId: string; transactionReference: string; status: 'processed' | 'failed' | 'pending'; dedupeKey: string }
  | { kind: 'transfer'; reference: string; transferCode: string; status: 'success' | 'failed' | 'reversed'; reason?: string; dedupeKey: string }
  | { kind: 'ignored'; type: string; dedupeKey: string };

export abstract class PaymentProvider {
  abstract readonly name: string;
  abstract initializeTransaction(input: InitializePaymentInput): Promise<InitializePaymentResult>;
  abstract verifyTransaction(reference: string): Promise<VerifiedTransaction>;
  abstract refund(input: { transactionReference: string; amountMinor: number; note: string }): Promise<RefundResult>;
  abstract listBanks(): Promise<Bank[]>;
  abstract resolveAccount(accountNumber: string, bankCode: string): Promise<ResolvedAccount>;
  abstract createTransferRecipient(input: { name: string; accountNumber: string; bankCode: string }): Promise<string>;
  abstract initiateTransfer(input: { amountMinor: number; recipientCode: string; reference: string; reason: string }): Promise<TransferResult>;
  /** Must use a constant-time comparison. */
  abstract verifyWebhookSignature(rawBody: Buffer, signature: string | undefined): boolean;
  abstract parseWebhook(rawBody: Buffer): PaymentWebhookEvent;
}
