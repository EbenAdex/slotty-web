import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { maskEmail, maskPhone } from '../../../common/utils/identity.util';
import { AppConfig } from '../../../config/configuration';

export interface EmailAttachment {
  filename: string;
  /** Base64-encoded file content. */
  content: string;
  /** Set to show the attachment inline: reference it in HTML as <img src="cid:CONTENT_ID">. */
  contentId?: string;
}

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
  /** Passed to providers that support idempotent sends, so a retried job never sends twice. */
  idempotencyKey?: string;
  attachments?: EmailAttachment[];
}

export interface SmsMessage {
  to: string;
  body: string;
}

export interface SendResult {
  providerMessageId: string | null;
}

/** Thrown for errors that retrying will not fix (bad recipient, channel disabled). */
export class PermanentDeliveryError extends Error {}

export abstract class EmailProvider {
  abstract send(message: EmailMessage): Promise<SendResult>;
}

export abstract class SmsProvider {
  abstract readonly enabled: boolean;
  abstract send(message: SmsMessage): Promise<SendResult>;
}

export abstract class WhatsAppProvider {
  abstract readonly enabled: boolean;
  abstract send(message: SmsMessage): Promise<SendResult>;
}

const PROVIDER_TIMEOUT_MS = 10_000;

@Injectable()
export class ResendEmailProvider extends EmailProvider {
  constructor(private readonly config: ConfigService<AppConfig, true>) {
    super();
  }

  async send(message: EmailMessage): Promise<SendResult> {
    const { resendApiKey, from } = this.config.get('email', { infer: true });
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
        ...(message.idempotencyKey ? { 'Idempotency-Key': message.idempotencyKey } : {}),
      },
      body: JSON.stringify({
        from,
        to: [message.to],
        subject: message.subject,
        html: message.html,
        text: message.text,
        headers: message.headers,
        ...(message.attachments?.length
          ? { attachments: message.attachments.map((a) => ({ filename: a.filename, content: a.content, ...(a.contentId ? { content_id: a.contentId } : {}) })) }
          : {}),
      }),
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    });
    const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (res.status === 422 || res.status === 400) throw new PermanentDeliveryError(`Resend rejected email: ${body.message ?? res.status}`);
    if (!res.ok) throw new Error(`Resend error ${res.status}: ${body.message ?? 'unknown'}`);
    return { providerMessageId: body.id ?? null };
  }
}

/**
 * Development/test provider. Keeps recent messages in memory (tests read
 * OTP codes from here). Message bodies are only logged outside production
 * and never in production (environment validation forbids this provider there).
 */
@Injectable()
export class LogEmailProvider extends EmailProvider {
  private readonly logger = new Logger('Email');
  readonly outbox: EmailMessage[] = [];

  constructor(private readonly config: ConfigService<AppConfig, true>) {
    super();
  }

  async send(message: EmailMessage): Promise<SendResult> {
    this.outbox.push(message);
    if (this.outbox.length > 200) this.outbox.shift();
    if (this.config.get('env', { infer: true }) === 'development') {
      this.logger.log(`[dev email] to=${maskEmail(message.to)} subject="${message.subject}"\n${message.text}`);
    }
    return { providerMessageId: `log-${Date.now()}` };
  }
}

@Injectable()
export class TermiiSmsProvider extends SmsProvider {
  readonly enabled = true;
  constructor(private readonly config: ConfigService<AppConfig, true>) {
    super();
  }

  async send(message: SmsMessage): Promise<SendResult> {
    const sms = this.config.get('sms', { infer: true });
    const to = message.to.replace(/^\+/, '');
    // With an approved sender ID: the Messaging API. Without one: the Number
    // API, which sends from a Termii-managed number and needs no sender ID.
    const base = sms.termiiBaseUrl;
    const [url, payload] = sms.termiiSenderId
      ? [
          `${base}/api/sms/send`,
          { api_key: sms.termiiApiKey, to, from: sms.termiiSenderId, sms: message.body, type: 'plain', channel: sms.termiiChannel },
        ]
      : [`${base}/api/sms/number/send`, { api_key: sms.termiiApiKey, to, sms: message.body }];
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    });
    const body = (await res.json().catch(() => ({}))) as { message_id?: string; message?: string };
    if (res.status === 404) {
      throw new PermanentDeliveryError(
        `Termii rejected SMS (404 at ${url}): ${body.message ?? 'not found'}. Check TERMII_BASE_URL matches your Termii dashboard${sms.termiiSenderId ? '' : ', and that the Number API is enabled on your account'}.`,
      );
    }
    if (res.status >= 400 && res.status < 500) throw new PermanentDeliveryError(`Termii rejected SMS: ${body.message ?? res.status}`);
    if (!res.ok) throw new Error(`Termii error ${res.status}`);
    return { providerMessageId: body.message_id ?? null };
  }
}

@Injectable()
export class LogSmsProvider extends SmsProvider {
  private readonly logger = new Logger('Sms');
  readonly enabled = true;
  readonly outbox: SmsMessage[] = [];
  constructor(private readonly config: ConfigService<AppConfig, true>) {
    super();
  }

  async send(message: SmsMessage): Promise<SendResult> {
    this.outbox.push(message);
    if (this.outbox.length > 200) this.outbox.shift();
    if (this.config.get('env', { infer: true }) === 'development') {
      this.logger.log(`[dev sms] to=${maskPhone(message.to)} ${message.body}`);
    }
    return { providerMessageId: `log-${Date.now()}` };
  }
}

@Injectable()
export class DisabledSmsProvider extends SmsProvider {
  readonly enabled = false;
  async send(): Promise<SendResult> {
    throw new PermanentDeliveryError('SMS delivery is not configured');
  }
}

/**
 * WhatsApp Business API delivery is an open product decision (spec section 17).
 * The channel exists end to end (notification records, preferences, routing),
 * but no provider is wired up yet, so sends are reported as SKIPPED rather
 * than pretending to succeed.
 */
@Injectable()
export class UnconfiguredWhatsAppProvider extends WhatsAppProvider {
  readonly enabled = false;
  async send(): Promise<SendResult> {
    throw new PermanentDeliveryError('WhatsApp delivery is not configured');
  }
}
