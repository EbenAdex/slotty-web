import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac } from 'crypto';
import { AppConfig } from '../../src/config/configuration';
import {
  Bank,
  DisputeEvidenceInput,
  ProviderDispute,
  InitializePaymentInput,
  InitializePaymentResult,
  ProviderTransactionStatus,
  RefundResult,
  ResolvedAccount,
  TransferResult,
  VerifiedTransaction,
} from '../../src/modules/payments/provider/payment-provider';
import { PaystackProvider } from '../../src/modules/payments/provider/paystack.provider';
import { estimatePaystackFeeMinor } from '../../src/common/utils/money.util';

interface FakeTransaction {
  reference: string;
  expectedAmountMinor: number;
  paidAmountMinor: number;
  currency: string;
  status: ProviderTransactionStatus;
  split: { subaccountCode: string; transactionChargeMinor: number } | null;
}

/**
 * Paystack stand-in for integration tests. ONLY the network calls are faked;
 * webhook signature verification and payload parsing are the real
 * PaystackProvider code. Tests drive the "provider side" explicitly
 * (markPaid, failRefunds...) so success is never assumed.
 */
@Injectable()
export class FakePaymentProvider extends PaystackProvider {
  readonly transactions = new Map<string, FakeTransaction>();
  readonly refunds: { transactionReference: string; amountMinor: number; id: string }[] = [];
  readonly transfers: { reference: string; amountMinor: number; recipientCode: string }[] = [];
  readonly recipients: { code: string; name: string; bankCode: string; accountNumber: string }[] = [];
  readonly subaccounts: { code: string; businessName: string; bankCode: string; accountNumber: string }[] = [];
  /** When false, verification omits `fees` (as Paystack might), so the estimate is used. */
  reportFees = true;
  readonly disputes = new Map<string, ProviderDispute>();
  readonly evidence: { disputeId: string; input: DisputeEvidenceInput }[] = [];
  failInitialize = false;
  accountName = 'OBI ADAEZE CHIOMA';

  constructor(private readonly cfg: ConfigService<AppConfig, true>) {
    super(cfg);
  }

  override async initializeTransaction(input: InitializePaymentInput): Promise<InitializePaymentResult> {
    if (this.failInitialize) throw new Error('Simulated provider outage');
    this.transactions.set(input.reference, {
      reference: input.reference,
      expectedAmountMinor: input.amountMinor,
      paidAmountMinor: 0,
      currency: input.currency,
      status: 'pending',
      split: input.split ?? null,
    });
    return { authorizationUrl: `https://checkout.paystack.test/${input.reference}`, accessCode: `ac_${input.reference}`, reference: input.reference };
  }

  override async verifyTransaction(reference: string): Promise<VerifiedTransaction> {
    const tx = this.transactions.get(reference);
    return {
      reference,
      status: tx?.status ?? 'unknown',
      amountMinor: tx?.paidAmountMinor ?? 0,
      currency: tx?.currency ?? 'NGN',
      providerTransactionId: `trx_${reference}`,
      paidAt: tx?.status === 'success' ? new Date() : null,
      channel: tx?.status === 'success' ? 'card' : null,
      gatewayResponse: tx?.status ?? null,
      // Paystack's local card pricing, as reported in data.fees.
      feesMinor: this.reportFees && tx?.status === 'success' ? estimatePaystackFeeMinor(tx.paidAmountMinor) : null,
      subaccountCode: tx?.split?.subaccountCode ?? null,
    };
  }

  override async refund(input: { transactionReference: string; amountMinor: number; note: string }): Promise<RefundResult> {
    const id = `rf_${this.refunds.length + 1}`;
    this.refunds.push({ transactionReference: input.transactionReference, amountMinor: input.amountMinor, id });
    return { providerRefundId: id, status: 'pending' };
  }

  override async listBanks(): Promise<Bank[]> {
    return [{ name: 'Test Bank', code: '058' }];
  }

  override async resolveAccount(accountNumber: string): Promise<ResolvedAccount> {
    return { accountName: this.accountName, accountNumber };
  }

  override async createSubaccount(input: { businessName: string; bankCode: string; accountNumber: string }): Promise<string> {
    const code = `ACCT_test${this.subaccounts.length + 1}`;
    this.subaccounts.push({ code, businessName: input.businessName, bankCode: input.bankCode, accountNumber: input.accountNumber });
    return code;
  }

  override async createTransferRecipient(input: { name: string; accountNumber: string; bankCode: string }): Promise<string> {
    const code = `RCP_test${this.recipients.length + 1}`;
    this.recipients.push({ code, ...input });
    return code;
  }

  override async initiateTransfer(input: { amountMinor: number; recipientCode: string; reference: string }): Promise<TransferResult> {
    this.transfers.push(input);
    return { transferCode: `TRF_${input.reference}`, status: 'pending' };
  }

  override async fetchDispute(id: string): Promise<ProviderDispute> {
    const dispute = this.disputes.get(id);
    if (!dispute) throw new Error(`Unknown fake dispute ${id}`);
    return { ...dispute };
  }

  override async listDisputes(input: { from: Date; to: Date; page: number; perPage: number }): Promise<ProviderDispute[]> {
    const all = [...this.disputes.values()].filter((d) => d.createdAt >= input.from && d.createdAt < input.to).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    return all.slice((input.page - 1) * input.perPage, input.page * input.perPage).map((d) => ({ ...d }));
  }

  override async submitDisputeEvidence(id: string, input: DisputeEvidenceInput): Promise<void> {
    const dispute = this.disputes.get(id);
    if (!dispute) throw new Error(`Unknown fake dispute ${id}`);
    this.evidence.push({ disputeId: id, input });
    dispute.evidenceSubmitted = true;
    dispute.status = 'AWAITING_BANK_FEEDBACK';
  }

  // ---- Test controls ----------------------------------------------------------------

  /** Simulates a buyer's bank raising a charge-back on a transaction. */
  openDispute(reference: string): ProviderDispute {
    const tx = this.transactions.get(reference);
    if (!tx) throw new Error(`Unknown fake transaction ${reference}`);
    const dispute: ProviderDispute = {
      id: String(1000 + this.disputes.size + 1),
      transactionReference: reference,
      transactionAmountMinor: tx.paidAmountMinor,
      refundAmountMinor: 0,
      currency: tx.currency,
      status: 'AWAITING_MERCHANT_FEEDBACK',
      resolution: null,
      category: 'chargeback',
      dueAt: new Date(Date.now() + 2 * 86_400_000),
      resolvedAt: null,
      createdAt: new Date(),
      evidenceSubmitted: false,
    };
    this.disputes.set(dispute.id, dispute);
    return dispute;
  }

  resolveDispute(id: string, resolution: 'MERCHANT_ACCEPTED' | 'DECLINED'): void {
    const dispute = this.disputes.get(id);
    if (!dispute) throw new Error(`Unknown fake dispute ${id}`);
    dispute.status = 'RESOLVED';
    dispute.resolution = resolution;
    dispute.resolvedAt = new Date();
    dispute.refundAmountMinor = resolution === 'MERCHANT_ACCEPTED' ? dispute.transactionAmountMinor : 0;
  }

  /** Simulates the buyer paying on Paystack (optionally a different amount). */
  markPaid(reference: string, amountMinor?: number): void {
    const tx = this.transactions.get(reference);
    if (!tx) throw new Error(`Unknown fake transaction ${reference}`);
    tx.status = 'success';
    tx.paidAmountMinor = amountMinor ?? tx.expectedAmountMinor;
  }

  markFailed(reference: string): void {
    const tx = this.transactions.get(reference);
    if (!tx) throw new Error(`Unknown fake transaction ${reference}`);
    tx.status = 'failed';
  }

  /** Builds a correctly signed Paystack webhook (as Paystack would send it). */
  signedWebhook(payload: Record<string, unknown>): { body: string; signature: string } {
    const body = JSON.stringify(payload);
    const signature = createHmac('sha512', this.cfg.get('paystack', { infer: true }).webhookSecret).update(body).digest('hex');
    return { body, signature };
  }
}
