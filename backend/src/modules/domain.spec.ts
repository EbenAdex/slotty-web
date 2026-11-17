import { ConfigService } from '@nestjs/config';
import { AppConfig } from '../config/configuration';
import { validateEnvironment } from '../config/env.validation';
import { namesMatch } from './hosts/name-match.util';
import { PaystackProvider } from './payments/provider/paystack.provider';
import { canTransition } from './events/event-state';
import { EventStatus } from '../common/enums';
import { QrTokenService } from './tickets/qr-token.service';
import { createHmac } from 'crypto';

const config = (overrides: Partial<AppConfig> = {}) =>
  ({
    get: (key: keyof AppConfig) =>
      ({
        security: { qrSigningSecret: 'unit-test-qr-secret-unit-test-qr-secret', dataEncryptionKey: Buffer.alloc(32), otpPepper: 'pepper' },
        paystack: { secretKey: 'sk_test_x', webhookSecret: 'sk_test_x', baseUrl: 'https://api.paystack.co' },
        ...overrides,
      })[key],
  }) as unknown as ConfigService<AppConfig, true>;

describe('bank account name matching', () => {
  it('matches names regardless of order, case and punctuation', () => {
    expect(namesMatch('OBI ADAEZE CHIOMA', 'Adaeze Obi')).toBe(true);
    expect(namesMatch('OBI, ADAEZE-CHIOMA', 'adaeze chioma obi')).toBe(true);
  });
  it('rejects different people and single-name matches', () => {
    expect(namesMatch('OBI ADAEZE', 'Tunde Bakare')).toBe(false);
    expect(namesMatch('OBI ADAEZE', 'Obi')).toBe(false);
    expect(namesMatch('OBI ADAEZE', 'Obi Chukwu')).toBe(false);
  });
});

describe('QR tokens', () => {
  const qr = new QrTokenService(config());

  it('builds verifiable payloads that break when altered', () => {
    const payload = qr.build('TKT-ABCDEFGHJKLM', 'nonce-1');
    const parsed = qr.parse(payload)!;
    expect(parsed.publicId).toBe('TKT-ABCDEFGHJKLM');
    expect(qr.verify(parsed.publicId, 'nonce-1', parsed.signature)).toBe(true);
    // Rotating the nonce invalidates old images; a different ticket id cannot reuse the signature.
    expect(qr.verify(parsed.publicId, 'nonce-2', parsed.signature)).toBe(false);
    expect(qr.verify('TKT-ABCDEFGHJKLN', 'nonce-1', parsed.signature)).toBe(false);
  });

  it('rejects malformed payloads before touching the database', () => {
    expect(qr.parse('SLT1.TKT-abc.123')).toBeNull();
    expect(qr.parse('{"ticket":"x"}')).toBeNull();
  });
});

describe('Paystack webhook signature', () => {
  const provider = new PaystackProvider(config());
  const body = Buffer.from(JSON.stringify({ event: 'charge.success', data: { id: 1, reference: 'SLT-ABC', status: 'success' } }));
  const sign = (b: Buffer, secret = 'sk_test_x') => createHmac('sha512', secret).update(b).digest('hex');

  it('accepts the exact HMAC-SHA512 of the raw body', () => {
    expect(provider.verifyWebhookSignature(body, sign(body))).toBe(true);
  });
  it('rejects a modified body, another key, or a missing header', () => {
    expect(provider.verifyWebhookSignature(Buffer.from(body.toString().replace('SLT-ABC', 'SLT-XYZ')), sign(body))).toBe(false);
    expect(provider.verifyWebhookSignature(body, sign(body, 'sk_test_other'))).toBe(false);
    expect(provider.verifyWebhookSignature(body, undefined)).toBe(false);
  });
  it('produces stable dedupe keys for redeliveries', () => {
    expect(provider.parseWebhook(body).dedupeKey).toBe(provider.parseWebhook(Buffer.from(body)).dedupeKey);
  });
});

describe('event status transitions', () => {
  it('allows the normal lifecycle and forbids reviving finished events', () => {
    expect(canTransition(EventStatus.Draft, EventStatus.Published)).toBe(true);
    expect(canTransition(EventStatus.Published, EventStatus.Suspended)).toBe(true);
    expect(canTransition(EventStatus.Cancelled, EventStatus.Published)).toBe(false);
    expect(canTransition(EventStatus.Ended, EventStatus.Published)).toBe(false);
  });
});

describe('environment validation', () => {
  const base = {
    MONGODB_URI: 'mongodb://localhost/x',
    JWT_ACCESS_SECRET: 'a'.repeat(40),
    JWT_REFRESH_SECRET: 'b'.repeat(40),
    QR_SIGNING_SECRET: 'c'.repeat(40),
    DATA_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
    OTP_PEPPER: 'd'.repeat(20),
    PAYSTACK_SECRET_KEY: 'sk_test_x',
  };

  it('accepts a complete development configuration', () => {
    expect(validateEnvironment(base).PORT).toBe(4000);
  });
  it('fails fast on missing or weak secrets', () => {
    expect(() => validateEnvironment({ ...base, JWT_ACCESS_SECRET: 'short' })).toThrow(/JWT_ACCESS_SECRET/);
    expect(() => validateEnvironment({ ...base, MONGODB_URI: undefined })).toThrow(/MONGODB_URI/);
  });
  it('refuses unsafe settings in production', () => {
    const prod = { ...base, NODE_ENV: 'production', EMAIL_PROVIDER: 'resend', RESEND_API_KEY: 're_x', PAYSTACK_SECRET_KEY: 'sk_live_x' };
    expect(() => validateEnvironment({ ...prod, QUEUE_DRIVER: 'inline' })).toThrow(/QUEUE_DRIVER/);
    expect(() => validateEnvironment({ ...prod, RATE_LIMIT_ENABLED: 'false' })).toThrow(/RATE_LIMIT_ENABLED/);
    expect(() => validateEnvironment({ ...prod, PAYSTACK_SECRET_KEY: 'sk_test_x' })).toThrow(/test key/);
    expect(validateEnvironment(prod).NODE_ENV).toBe('production');
  });
});
