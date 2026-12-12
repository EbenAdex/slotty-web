import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppException, ErrorCode } from '../../../common/exceptions/app.exception';
import { hmacSha512Hex, safeEqual, sha256Hex } from '../../../common/utils/crypto.util';
import { AppConfig } from '../../../config/configuration';
import {
  Bank,
  DisputeEvidenceInput,
  ProviderDispute,
  ProviderDisputeResolution,
  ProviderDisputeStatus,
  InitializePaymentInput,
  InitializePaymentResult,
  PaymentProvider,
  PaymentWebhookEvent,
  ProviderTransactionStatus,
  RefundResult,
  ResolvedAccount,
  TransferResult,
  VerifiedTransaction,
} from './payment-provider';

interface PaystackDispute {
  id: number | string;
  refund_amount?: number | null;
  currency?: string;
  status?: string;
  resolution?: string | null;
  category?: string | null;
  dueAt?: string | null;
  resolvedAt?: string | null;
  created_at?: string;
  createdAt?: string;
  evidence?: unknown;
  transaction?: { reference?: string; amount?: number; currency?: string } | null;
}

interface PaystackEnvelope<T> {
  status: boolean;
  message: string;
  data: T;
}

const REQUEST_TIMEOUT_MS = 15_000;
const BANK_CACHE_MS = 24 * 3600 * 1000;

/**
 * Paystack REST adapter (https://paystack.com/docs/api). Card data is
 * entered on Paystack's hosted checkout; Slotty never receives it.
 */
@Injectable()
export class PaystackProvider extends PaymentProvider {
  readonly name = 'paystack';
  private readonly logger = new Logger('Paystack');
  private bankCache: { banks: Bank[]; expiresAt: number } | null = null;

  constructor(private readonly config: ConfigService<AppConfig, true>) {
    super();
  }

  async initializeTransaction(input: InitializePaymentInput): Promise<InitializePaymentResult> {
    const data = await this.request<{ authorization_url: string; access_code: string; reference: string }>('POST', '/transaction/initialize', {
      reference: input.reference,
      amount: input.amountMinor,
      currency: input.currency,
      email: input.email,
      callback_url: input.callbackUrl,
      metadata: input.metadata,
      ...(input.split
        ? {
            subaccount: input.split.subaccountCode,
            // Flat amount (kobo) settling to Slotty's main account; overrides the subaccount's percentage_charge.
            transaction_charge: input.split.transactionChargeMinor,
            // Paystack's fee comes out of the host's portion. The buyer already paid it on top.
            bearer: 'subaccount',
          }
        : {}),
    });
    return { authorizationUrl: data.authorization_url, accessCode: data.access_code, reference: data.reference };
  }

  async verifyTransaction(reference: string): Promise<VerifiedTransaction> {
    const data = await this.request<{
      id: number;
      reference: string;
      status: string;
      amount: number;
      currency: string;
      paid_at: string | null;
      channel: string | null;
      gateway_response: string | null;
      fees?: number | null;
      subaccount?: { subaccount_code?: string } | null;
    }>('GET', `/transaction/verify/${encodeURIComponent(reference)}`);
    return {
      reference: data.reference,
      status: this.mapStatus(data.status),
      amountMinor: data.amount,
      currency: data.currency,
      providerTransactionId: String(data.id),
      paidAt: data.paid_at ? new Date(data.paid_at) : null,
      channel: data.channel,
      gatewayResponse: data.gateway_response?.slice(0, 300) ?? null,
      feesMinor: typeof data.fees === 'number' && Number.isInteger(data.fees) && data.fees >= 0 ? data.fees : null,
      subaccountCode: data.subaccount?.subaccount_code || null,
    };
  }

  async refund(input: { transactionReference: string; amountMinor: number; note: string }): Promise<RefundResult> {
    const data = await this.request<{ id: number; status: string }>('POST', '/refund', {
      transaction: input.transactionReference,
      amount: input.amountMinor,
      merchant_note: input.note.slice(0, 200),
    });
    const status = data.status === 'processed' ? 'processed' : data.status === 'failed' ? 'failed' : data.status === 'processing' ? 'processing' : 'pending';
    return { providerRefundId: String(data.id), status };
  }

  async listBanks(): Promise<Bank[]> {
    if (this.bankCache && this.bankCache.expiresAt > Date.now()) return this.bankCache.banks;
    const data = await this.request<{ name: string; code: string; active: boolean }[]>('GET', '/bank?country=nigeria&perPage=200');
    const banks = data.filter((b) => b.active).map((b) => ({ name: b.name, code: b.code }));
    this.bankCache = { banks, expiresAt: Date.now() + BANK_CACHE_MS };
    return banks;
  }

  async resolveAccount(accountNumber: string, bankCode: string): Promise<ResolvedAccount> {
    const data = await this.request<{ account_name: string; account_number: string }>(
      'GET',
      `/bank/resolve?account_number=${encodeURIComponent(accountNumber)}&bank_code=${encodeURIComponent(bankCode)}`,
    );
    return { accountName: data.account_name, accountNumber: data.account_number };
  }

  async createSubaccount(input: { businessName: string; bankCode: string; accountNumber: string; description?: string }): Promise<string> {
    const data = await this.request<{ subaccount_code: string }>('POST', '/subaccount', {
      business_name: input.businessName.slice(0, 100),
      settlement_bank: input.bankCode,
      account_number: input.accountNumber,
      // Slotty's share is set per transaction via transaction_charge.
      percentage_charge: 0,
      ...(input.description ? { description: input.description.slice(0, 200) } : {}),
    });
    return data.subaccount_code;
  }

  async createTransferRecipient(input: { name: string; accountNumber: string; bankCode: string }): Promise<string> {
    const data = await this.request<{ recipient_code: string }>('POST', '/transferrecipient', {
      type: 'nuban',
      name: input.name,
      account_number: input.accountNumber,
      bank_code: input.bankCode,
      currency: 'NGN',
    });
    return data.recipient_code;
  }

  async initiateTransfer(input: { amountMinor: number; recipientCode: string; reference: string; reason: string }): Promise<TransferResult> {
    const data = await this.request<{ transfer_code: string; status: string }>('POST', '/transfer', {
      source: 'balance',
      amount: input.amountMinor,
      recipient: input.recipientCode,
      reference: input.reference,
      reason: input.reason.slice(0, 100),
    });
    const known = ['pending', 'success', 'failed', 'otp', 'processing'] as const;
    const status = (known as readonly string[]).includes(data.status) ? (data.status as TransferResult['status']) : 'pending';
    return { transferCode: data.transfer_code, status };
  }

  async fetchDispute(id: string): Promise<ProviderDispute> {
    const data = await this.request<PaystackDispute>('GET', `/dispute/${encodeURIComponent(id)}`);
    return this.mapDispute(data);
  }

  async listDisputes(input: { from: Date; to: Date; page: number; perPage: number }): Promise<ProviderDispute[]> {
    const query = new URLSearchParams({ from: input.from.toISOString(), to: input.to.toISOString(), page: String(input.page), perPage: String(input.perPage) });
    const data = await this.request<PaystackDispute[]>('GET', `/dispute?${query.toString()}`);
    return data.map((d) => this.mapDispute(d));
  }

  async submitDisputeEvidence(id: string, input: DisputeEvidenceInput): Promise<void> {
    await this.request<unknown>('PUT', `/dispute/${encodeURIComponent(id)}/evidence`, {
      customer_email: input.customerEmail,
      customer_name: input.customerName.slice(0, 100),
      customer_phone: input.customerPhone,
      service_details: input.serviceDetails.slice(0, 2000),
      ...(input.deliveryDate ? { delivery_date: input.deliveryDate.toISOString().slice(0, 10) } : {}),
    });
  }

  private mapDispute(d: PaystackDispute): ProviderDispute {
    const statuses: Record<string, ProviderDisputeStatus> = {
      'awaiting-merchant-feedback': 'AWAITING_MERCHANT_FEEDBACK',
      'awaiting-bank-feedback': 'AWAITING_BANK_FEEDBACK',
      pending: 'PENDING',
      resolved: 'RESOLVED',
    };
    const resolutions: Record<string, ProviderDisputeResolution> = { 'merchant-accepted': 'MERCHANT_ACCEPTED', declined: 'DECLINED' };
    const date = (v: string | null | undefined) => (v ? new Date(v) : null);
    return {
      id: String(d.id),
      transactionReference: String(d.transaction?.reference ?? ''),
      transactionAmountMinor: Number(d.transaction?.amount ?? 0),
      refundAmountMinor: Number(d.refund_amount ?? 0),
      currency: d.currency ?? d.transaction?.currency ?? 'NGN',
      status: statuses[String(d.status)] ?? 'PENDING',
      resolution: d.resolution ? (resolutions[d.resolution] ?? null) : null,
      category: d.category ?? null,
      dueAt: date(d.dueAt),
      resolvedAt: date(d.resolvedAt),
      createdAt: date(d.created_at ?? d.createdAt) ?? new Date(),
      evidenceSubmitted: !!d.evidence,
    };
  }

  /** Paystack signs the raw body with HMAC-SHA512 using the secret key. */
  verifyWebhookSignature(rawBody: Buffer, signature: string | undefined): boolean {
    if (!signature || !/^[a-f0-9]{128}$/i.test(signature)) return false;
    const expected = hmacSha512Hex(this.config.get('paystack', { infer: true }).webhookSecret, rawBody);
    return safeEqual(expected, signature.toLowerCase());
  }

  parseWebhook(rawBody: Buffer): PaymentWebhookEvent {
    const payload = JSON.parse(rawBody.toString('utf8')) as { event?: string; data?: Record<string, unknown> };
    const type = String(payload.event ?? 'unknown');
    const data = payload.data ?? {};
    // Dedupe on event type + provider object id + status: identical redeliveries collapse,
    // genuinely new state changes (e.g. refund pending -> processed) are processed.
    const objectId = String(data.id ?? data.reference ?? data.transfer_code ?? '');
    const dedupeKey = `${type}:${objectId}:${String(data.status ?? '')}:${objectId ? '' : sha256Hex(rawBody)}`;

    if (type === 'charge.success') {
      return { kind: 'charge.success', reference: String(data.reference ?? ''), dedupeKey };
    }
    if (type.startsWith('refund.')) {
      const transaction = (data.transaction_reference ?? (data.transaction as { reference?: string } | undefined)?.reference ?? '') as string;
      const status = type === 'refund.processed' ? 'processed' : type === 'refund.failed' ? 'failed' : 'pending';
      return { kind: 'refund', providerRefundId: String(data.id ?? data.refund_reference ?? ''), transactionReference: String(transaction), status, dedupeKey };
    }
    if (type === 'transfer.success' || type === 'transfer.failed' || type === 'transfer.reversed') {
      return {
        kind: 'transfer',
        reference: String(data.reference ?? ''),
        transferCode: String(data.transfer_code ?? ''),
        status: type === 'transfer.success' ? 'success' : type === 'transfer.failed' ? 'failed' : 'reversed',
        reason: typeof data.reason === 'string' ? data.reason : undefined,
        dedupeKey,
      };
    }
    if (type.startsWith('charge.dispute.')) {
      return { kind: 'dispute', providerDisputeId: String(data.id ?? ''), dedupeKey };
    }
    return { kind: 'ignored', type, dedupeKey };
  }

  private mapStatus(status: string): ProviderTransactionStatus {
    const known: ProviderTransactionStatus[] = ['success', 'failed', 'abandoned', 'pending', 'reversed'];
    if ((known as string[]).includes(status)) return status as ProviderTransactionStatus;
    if (status === 'ongoing' || status === 'processing' || status === 'queued') return 'pending';
    return 'unknown';
  }

  private async request<T>(method: 'GET' | 'POST' | 'PUT', path: string, body?: unknown): Promise<T> {
    const { baseUrl, secretKey } = this.config.get('paystack', { infer: true });
    let res: Response;
    try {
      res = await fetch(`${baseUrl}${path}`, {
        method,
        headers: { Authorization: `Bearer ${secretKey}`, 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      this.logger.error({ msg: 'Paystack request failed', path: path.split('?')[0], error: (error as Error).message });
      throw new AppException(ErrorCode.PaymentProviderError, 'Payment provider is unavailable. Please try again.', HttpStatus.BAD_GATEWAY);
    }
    const json = (await res.json().catch(() => null)) as PaystackEnvelope<T> | null;
    if (!res.ok || !json?.status) {
      this.logger.warn({ msg: 'Paystack error response', path: path.split('?')[0], status: res.status, message: json?.message });
      throw new AppException(
        ErrorCode.PaymentProviderError,
        json?.message ? `Payment provider: ${json.message}` : 'Payment provider error',
        res.status >= 500 ? HttpStatus.BAD_GATEWAY : HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }
    return json.data;
  }
}
