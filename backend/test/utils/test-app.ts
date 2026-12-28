import { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { randomBytes } from 'crypto';
import type { Connection } from 'mongoose';
import request from 'supertest';
import type TestAgent from 'supertest/lib/agent';
import { InlineJobScheduler } from '../../src/jobs/inline-job-scheduler';
import { LogEmailProvider, LogSmsProvider } from '../../src/modules/notifications/providers/notification-providers';
import { PaymentProvider } from '../../src/modules/payments/provider/payment-provider';
import { generateTotp } from '../../src/common/utils/totp.util';
import { FakePaymentProvider } from './fake-payment-provider';

export interface TestContext {
  app: INestApplication;
  http: TestAgent;
  jobs: InlineJobScheduler;
  email: LogEmailProvider;
  sms: LogSmsProvider;
  payments: FakePaymentProvider;
  connection: Connection;
  close: () => Promise<void>;
}

/** Each test file gets its own database on the shared replica set. */
function configureTestEnv(): void {
  const base = process.env.TEST_MONGODB_BASE_URI;
  if (!base) throw new Error('TEST_MONGODB_BASE_URI not set (global setup did not run)');
  const dbName = `slotty_test_${randomBytes(6).toString('hex')}`;
  const url = new URL(base);
  url.pathname = `/${dbName}`;
  Object.assign(process.env, {
    NODE_ENV: 'test',
    MONGODB_URI: url.toString(),
    JWT_ACCESS_SECRET: 'test-access-secret-test-access-secret-0123',
    JWT_REFRESH_SECRET: 'test-refresh-secret-test-refresh-secret-01',
    QR_SIGNING_SECRET: 'test-qr-signing-secret-test-qr-signing-se',
    DATA_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
    OTP_PEPPER: 'test-otp-pepper-0123456789',
    PAYSTACK_SECRET_KEY: 'sk_test_fake_secret_for_tests',
    PAYSTACK_PUBLIC_KEY: 'pk_test_fake',
    EMAIL_PROVIDER: 'log',
    SMS_PROVIDER: 'log',
    QUEUE_DRIVER: 'inline',
    RATE_LIMIT_ENABLED: 'false',
    SWAGGER_ENABLED: 'false',
    DEFAULT_LARGE_REFUND_THRESHOLD_MINOR: '5000000',
    LOG_LEVEL: 'error',
  });
}

export async function createTestApp(): Promise<TestContext> {
  configureTestEnv();
  // Imported after the environment is set: configuration is validated at import.
  const { AppModule } = await import('../../src/app.module');
  const { configureApp } = await import('../../src/bootstrap/setup-app');
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PaymentProvider)
    .useClass(FakePaymentProvider)
    .compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ rawBody: true, logger: ['error'] });
  configureApp(app);
  await app.init();
  const connection = app.get<Connection>(getConnectionToken());
  return {
    app,
    http: request(app.getHttpServer()),
    jobs: app.get(InlineJobScheduler),
    email: app.get(LogEmailProvider),
    sms: app.get(LogSmsProvider),
    payments: app.get(PaymentProvider) as FakePaymentProvider,
    connection,
    close: async () => {
      await connection.dropDatabase();
      await app.close();
    },
  };
}

// ---- Scenario helpers -------------------------------------------------------------

export interface Session {
  accessToken: string;
  refreshToken: string;
  userId: string;
}

export function lastOtp(ctx: TestContext, to: string): string {
  const all = [...ctx.email.outbox.map((m) => ({ to: m.to, text: m.text })), ...ctx.sms.outbox.map((m) => ({ to: m.to, text: m.body }))];
  const target = to.includes("@") ? to.trim().toLowerCase() : to;
  const msg = [...all].reverse().find((m) => m.to === target && /code is \d{6}/.test(m.text));
  if (!msg) throw new Error(`No OTP sent to ${to}`);
  return /code is (\d{6})/.exec(msg.text)![1];
}

/** Signs in (creating the account on first use) via the real OTP flow. */
export async function signIn(ctx: TestContext, email: string): Promise<Session> {
  await ctx.http.post('/api/v1/auth/otp/request').send({ identifier: email }).expect(200);
  const res = await ctx.http.post('/api/v1/auth/otp/verify').send({ identifier: email, code: lastOtp(ctx, email) }).expect(200);
  return { accessToken: res.body.data.accessToken, refreshToken: res.body.data.refreshToken, userId: res.body.data.user.id };
}

export const bearer = (s: Session | string): [string, string] => ['Authorization', `Bearer ${typeof s === 'string' ? s : s.accessToken}`];

/**
 * Creates a host with verified email + phone, onboarded and ready to create
 * events. By default also links a payout bank account (Paystack transfer
 * recipient), which paid events need before publishing.
 */
export async function createHost(ctx: TestContext, email: string, phone: string, opts: { bank?: boolean } = {}): Promise<Session> {
  const session = await signIn(ctx, email);
  await ctx.http.post('/api/v1/auth/contact/request').set(...bearer(session)).send({ kind: 'PHONE', value: phone }).expect(200);
  const e164 = phone.startsWith('0') ? `+234${phone.slice(1)}` : phone;
  await ctx.http.post('/api/v1/auth/contact/confirm').set(...bearer(session)).send({ kind: 'PHONE', value: phone, code: lastOtp(ctx, e164) }).expect(200);
  await ctx.http.post('/api/v1/hosts/onboard').set(...bearer(session)).send({ displayName: `Host ${email}` }).expect(201);
  if (opts.bank !== false) await linkBankAccount(ctx, session);
  return session;
}

/** Links a bank account whose resolved name (fake provider) matches the submitted legal name. */
let accountCounter = 0;

/** Links a bank account (unique per host unless one is given, so hosts are not flagged as sharing an account). */
export async function linkBankAccount(ctx: TestContext, host: Session, accountNumber?: string): Promise<string> {
  await ctx.http.post('/api/v1/hosts/me/verification').set(...bearer(host)).send({ legalName: 'Adaeze Chioma Obi' }).expect(201);
  const number = accountNumber ?? `9${String(process.pid % 1000).padStart(3, '0')}${String(++accountCounter).padStart(6, '0')}`;
  const res = await ctx.http.post('/api/v1/hosts/me/bank-account').set(...bearer(host)).send({ bankCode: '058', accountNumber: number }).expect(201);
  return res.body.data.recipientCode as string;
}

export interface EventSetup {
  eventId: string;
  slug: string;
  ticketTypeIds: string[];
}

export async function createPublishedEvent(
  ctx: TestContext,
  host: Session,
  ticketTypes: { name: string; priceMinor: number; capacity: number; maxPerOrder?: number }[],
  extra: Record<string, unknown> = {},
): Promise<EventSetup> {
  const start = new Date(Date.now() + 7 * 86_400_000);
  const res = await ctx.http
    .post('/api/v1/host/events')
    .set(...bearer(host))
    .send({
      title: 'Lagos Test Night',
      description: 'An event created by the automated integration test suite.',
      category: 'music',
      isVirtual: false,
      venue: { name: 'Test Hall', address: '1 Test Street, Victoria Island', city: 'Lagos' },
      startAt: start.toISOString(),
      endAt: new Date(start.getTime() + 4 * 3600_000).toISOString(),
      ticketTypes: ticketTypes.map((t) => ({ maxPerOrder: 10, ...t })),
      ...extra,
    })
    .expect(201);
  const eventId = res.body.data.id as string;
  await ctx.http.post(`/api/v1/host/events/${eventId}/publish`).set(...bearer(host)).expect(200);
  return { eventId, slug: res.body.data.slug, ticketTypeIds: (res.body.data.ticketTypes as { id: string }[]).map((t) => t.id) };
}

export function checkoutBody(eventId: string, items: { ticketTypeId: string; quantity: number }[], email = 'buyer@example.com') {
  return { eventId, items, buyer: { name: 'Test Buyer', email, phone: '08031234567' } };
}

/** Grants admin roles directly in the database (bootstrapping), then enrols TOTP via the API. */
export async function createAdmin(ctx: TestContext, email: string, roleKeys: string[]): Promise<Session & { totpSecret: string }> {
  const session = await signIn(ctx, email);
  const { Types } = await import('mongoose');
  await ctx.connection.collection('admin_users').insertOne({ userId: new Types.ObjectId(session.userId), roleKeys, isActive: true, createdAt: new Date(), updatedAt: new Date() });
  await ctx.connection.collection('users').updateOne({ _id: new Types.ObjectId(session.userId) }, { $addToSet: { roles: 'ADMIN' } });
  const setup = await ctx.http.post('/api/v1/auth/mfa/setup').set(...bearer(session)).expect(201);
  const secret = setup.body.data.secret as string;
  const enabled = await ctx.http.post('/api/v1/auth/mfa/enable').set(...bearer(session)).send({ code: generateTotp(secret) }).expect(200);
  return { ...session, accessToken: enabled.body.data.accessToken, totpSecret: secret };
}
