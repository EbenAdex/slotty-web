import { generateTotp } from '../src/common/utils/totp.util';
import { QueueName } from '../src/jobs/job-scheduler';
import { bearer, checkoutBody, createAdmin, createHost, createPublishedEvent, createTestApp, Session, signIn, TestContext } from './utils/test-app';

describe('Admin, permissions, audit and finance controls (integration)', () => {
  let ctx: TestContext;
  let superAdmin: Session & { totpSecret: string };
  let support: Session;
  let finance: Session;
  let finance2: Session;
  let host: Session;

  beforeAll(async () => {
    ctx = await createTestApp();
    superAdmin = await createAdmin(ctx, 'owner@slotty.test', ['SUPER_ADMIN']);
    support = await createAdmin(ctx, 'support@slotty.test', ['SUPPORT']);
    finance = await createAdmin(ctx, 'finance@slotty.test', ['FINANCE']);
    finance2 = await createAdmin(ctx, 'finance2@slotty.test', ['FINANCE']);
    host = await createHost(ctx, 'admin-host@example.com', '08030000007');
  });
  afterAll(async () => {
    await ctx.close();
  });

  it('requires two-factor verification for admin routes', async () => {
    // A fresh session for an existing admin starts without MFA.
    const session = await signIn(ctx, 'owner@slotty.test');
    const res = await ctx.http.get('/api/v1/admin/dashboard').set(...bearer(session)).expect(403);
    expect(res.body.error.code).toBe('MFA_REQUIRED');
    // Wait for the next TOTP step so the code is not a replay of the enrolment code.
    const nextStep = Math.ceil(Date.now() / 30_000) * 30_000;
    const verified = await ctx.http
      .post('/api/v1/auth/mfa/verify')
      .set(...bearer(session))
      .send({ code: generateTotp(superAdmin.totpSecret, nextStep) })
      .expect(200);
    await ctx.http.get('/api/v1/admin/dashboard').set(...bearer(verified.body.data.accessToken)).expect(200);
    // Replaying the same code is refused.
    await ctx.http.post('/api/v1/auth/mfa/verify').set(...bearer(session)).send({ code: generateTotp(superAdmin.totpSecret, nextStep) }).expect(401);
  });

  it('blocks non-admins and enforces role permissions', async () => {
    await ctx.http.get('/api/v1/admin/dashboard').set(...bearer(host)).expect(403);
    await ctx.http.get('/api/v1/admin/dashboard').set(...bearer(support)).expect(200);
    // Support cannot see finance.
    await ctx.http.get('/api/v1/admin/transactions').set(...bearer(support)).expect(403);
    await ctx.http.get('/api/v1/admin/payouts').set(...bearer(support)).expect(403);
    await ctx.http.get('/api/v1/admin/transactions').set(...bearer(finance)).expect(200);
    // Bulk export is super-admin only.
    await ctx.http.get('/api/v1/admin/users/export.csv').set(...bearer(finance)).expect(403);
    await ctx.http.get('/api/v1/admin/users/export.csv').set(...bearer(superAdmin)).expect(200);
    // Finance cannot change fees.
    await ctx.http.patch('/api/v1/admin/settings/fees').set(...bearer(finance)).send({ percentBps: 0 }).expect(403);
  });

  it('logs every view of a user profile in a tamper-evident audit log', async () => {
    await ctx.http.get(`/api/v1/admin/users/${host.userId}`).set(...bearer(support)).expect(200);
    const entry = await ctx.connection.collection('audit_logs').findOne({ action: 'admin.user.viewed', targetId: host.userId });
    expect(entry!.actorId.toString()).toBe(support.userId);
    expect(entry!.signature).toBeDefined();

    const auditor = await createAdmin(ctx, 'auditor@slotty.test', ['SUPER_ADMIN']);
    const ok = await ctx.http.get('/api/v1/admin/audit-logs/verify').set(...bearer(auditor)).expect(200);
    expect(ok.body.data.intact).toBe(true);

    // Tampering directly in the database is detected.
    await ctx.connection.collection('audit_logs').updateOne({ _id: entry!._id }, { $set: { actorId: null } });
    const tampered = await ctx.http.get('/api/v1/admin/audit-logs/verify').set(...bearer(auditor)).expect(200);
    expect(tampered.body.data.intact).toBe(false);
    expect(tampered.body.data.invalidSignatures).toContain(entry!.seq);
  });

  it('suspending a user ends their sessions and is audited', async () => {
    const victim = await signIn(ctx, 'to-suspend@example.com');
    await ctx.http.post(`/api/v1/admin/users/${victim.userId}/suspend`).set(...bearer(support)).send({ reason: 'Chargeback fraud' }).expect(403);
    await ctx.http.post(`/api/v1/admin/users/${victim.userId}/suspend`).set(...bearer(superAdmin)).send({ reason: 'Chargeback fraud' }).expect(200);
    await ctx.http.get('/api/v1/users/me').set(...bearer(victim)).expect(401);
    expect(await ctx.connection.collection('audit_logs').countDocuments({ action: 'user.suspended', targetId: victim.userId })).toBe(1);
  });

  it('requires a second, different admin for large refunds', async () => {
    const { eventId, ticketTypeIds } = await createPublishedEvent(ctx, host, [{ name: 'Big', priceMinor: 6_000_000, capacity: 5 }], { refundPolicy: { type: 'FULL_REFUND' } });
    const buyer = await signIn(ctx, 'big-buyer@example.com');
    const checkout = await ctx.http
      .post('/api/v1/checkout')
      .set(...bearer(buyer))
      .send(checkoutBody(eventId, [{ ticketTypeId: ticketTypeIds[0], quantity: 1 }], 'big-buyer@example.com'))
      .expect(201);
    const reference = checkout.body.data.order.reference;
    ctx.payments.markPaid(reference);
    await ctx.http.get(`/api/v1/orders/${reference}/status`).expect(200);

    const refund = await ctx.http.post(`/api/v1/orders/${reference}/refund-requests`).set(...bearer(buyer)).send({ reason: 'Cannot attend' }).expect(201);
    // The buyer gets the ticket price back; the host repays its allocation (Slotty waives its 5%).
    expect(refund.body.data).toMatchObject({ amountMinor: 6_000_000, hostDeductionMinor: 5_700_000 });

    // Support has no refund rights.
    await ctx.http.post(`/api/v1/admin/refunds/${refund.body.data.id}/decision`).set(...bearer(support)).send({ decision: 'APPROVE' }).expect(403);
    const first = await ctx.http
      .post(`/api/v1/admin/refunds/${refund.body.data.id}/decision`)
      .set(...bearer(finance))
      .send({ decision: 'APPROVE', hostVerified: true, hostVerificationNote: 'Host confirmed by email', coverShortfall: true })
      .expect(200);
    expect(first.body.data.status).toBe('AWAITING_SECOND_APPROVAL');
    expect(ctx.payments.refunds).toHaveLength(0);

    const approvals = await ctx.http.get('/api/v1/admin/approvals').set(...bearer(finance)).expect(200);
    const approval = approvals.body.data.find((a: { targetId: string }) => a.targetId === refund.body.data.id);
    // The first approver cannot also give the second approval.
    const self = await ctx.http.post(`/api/v1/admin/approvals/${approval.id}/decision`).set(...bearer(finance)).send({ decision: 'APPROVE' }).expect(403);
    expect(self.body.error.code).toBe('SELF_APPROVAL_NOT_ALLOWED');
    await ctx.http.post(`/api/v1/admin/approvals/${approval.id}/decision`).set(...bearer(finance2)).send({ decision: 'APPROVE' }).expect(200);

    await ctx.jobs.runPending(QueueName.Refunds);
    expect(ctx.payments.refunds).toHaveLength(1);
    const tickets = await ctx.http.get('/api/v1/tickets').set(...bearer(buyer)).expect(200);
    expect(tickets.body.data[0].status).toBe('REFUNDED');

    // Provider confirms via webhook.
    const signed = ctx.payments.signedWebhook({ event: 'refund.processed', data: { id: ctx.payments.refunds[0].id, status: 'processed', transaction_reference: reference } });
    await ctx.http.post('/api/v1/webhooks/paystack').set('Content-Type', 'application/json').set('x-paystack-signature', signed.signature).send(signed.body).expect(200);
    const stored = await ctx.connection.collection('refunds').findOne({ providerRefundId: ctx.payments.refunds[0].id });
    expect(stored!.status).toBe('PROCESSED');
    expect((await ctx.connection.collection('orders').findOne({ reference }))!.status).toBe('REFUNDED');
  });

  it('respects the no-refunds policy', async () => {
    const { eventId, ticketTypeIds } = await createPublishedEvent(ctx, host, [{ name: 'Strict', priceMinor: 100_000, capacity: 5 }]);
    const buyer = await signIn(ctx, 'strict-buyer@example.com');
    const checkout = await ctx.http.post('/api/v1/checkout').set(...bearer(buyer)).send(checkoutBody(eventId, [{ ticketTypeId: ticketTypeIds[0], quantity: 1 }], 'strict-buyer@example.com')).expect(201);
    ctx.payments.markPaid(checkout.body.data.order.reference);
    await ctx.http.get(`/api/v1/orders/${checkout.body.data.order.reference}/status`).expect(200);
    const res = await ctx.http.post(`/api/v1/orders/${checkout.body.data.order.reference}/refund-requests`).set(...bearer(buyer)).send({ reason: 'Changed my mind' }).expect(422);
    expect(res.body.error.code).toBe('REFUND_NOT_ALLOWED');
  });

  it('computes payout balances from the ledger and blocks unauthorised payout approval', async () => {
    const balance = await ctx.http.get('/api/v1/host/payouts/balance').set(...bearer(host)).expect(200);
    // A refund larger than the host's escrow (the large refund above, approved with coverShortfall) shows as a debt.
    expect(balance.body.data.owedMinor).toBe(Math.max(0, -balance.body.data.totalEarnedMinor));
    // Earnings are held until after the event: nothing available yet.
    expect(balance.body.data.availableMinor).toBe(0);
    const res = await ctx.http.post('/api/v1/host/payouts').set(...bearer(host)).send({ amountMinor: 100_000_000 }).expect(422);
    expect(['INSUFFICIENT_BALANCE', 'PAYOUT_NOT_ALLOWED']).toContain(res.body.error.code);
    await ctx.http.get('/api/v1/admin/payouts').set(...bearer(host)).expect(403);
  });

  it('shows the live registered-user counter on the dashboard', async () => {
    const before = (await ctx.http.get('/api/v1/admin/dashboard').set(...bearer(superAdmin)).expect(200)).body.data.users.totalUsers;
    await signIn(ctx, 'brand-new@example.com');
    await signIn(ctx, 'brand-new@example.com');
    const after = (await ctx.http.get('/api/v1/admin/dashboard').set(...bearer(superAdmin)).expect(200)).body.data;
    expect(after.users.totalUsers).toBe(before + 1);
    expect(after.users.newToday).toBeGreaterThanOrEqual(1);
    expect(after.growth).toHaveLength(30);
  });
});
