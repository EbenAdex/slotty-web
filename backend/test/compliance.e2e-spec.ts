import { Types } from 'mongoose';
import { QueueName } from '../src/jobs/job-scheduler';
import { bearer, checkoutBody, createAdmin, createHost, createPublishedEvent, createTestApp, Session, signIn, TestContext } from './utils/test-app';

describe('Disputes, breach register, support inbox, consents and admin sessions (integration)', () => {
  let ctx: TestContext;
  let owner: Session;
  let finance: Session;
  let support: Session;
  let host: Session;

  beforeAll(async () => {
    ctx = await createTestApp();
    owner = await createAdmin(ctx, 'p3-owner@slotty.test', ['SUPER_ADMIN']);
    finance = await createAdmin(ctx, 'p3-finance@slotty.test', ['FINANCE']);
    support = await createAdmin(ctx, 'p3-support@slotty.test', ['SUPPORT']);
    host = await createHost(ctx, 'p3-host@example.com', '08030000041');
  });
  afterAll(async () => {
    await ctx.close();
  });

  const lastEmailTo = async (to: string) => {
    await ctx.jobs.runPending(QueueName.Notifications);
    return [...ctx.email.outbox].reverse().find((m) => m.to === to && !m.subject.startsWith('Your Slotty code'));
  };
  const webhook = (payload: Record<string, unknown>) => {
    const signed = ctx.payments.signedWebhook(payload);
    return ctx.http.post('/api/v1/webhooks/paystack').set('Content-Type', 'application/json').set('x-paystack-signature', signed.signature).send(signed.body);
  };

  async function paidOrder(email: string) {
    const { eventId, ticketTypeIds } = await createPublishedEvent(ctx, host, [{ name: 'Regular', priceMinor: 400_000, capacity: 20 }]);
    const res = await ctx.http.post('/api/v1/checkout').send(checkoutBody(eventId, [{ ticketTypeId: ticketTypeIds[0], quantity: 2 }], email)).expect(201);
    const order = res.body.data.order as { reference: string; totalMinor: number; feeMinor: number };
    ctx.payments.markPaid(order.reference);
    await ctx.http.get(`/api/v1/orders/${order.reference}/status`).expect(200);
    return order;
  }

  describe('disputes', () => {
    it('records a charge-back from the webhook, submits evidence, and applies a lost dispute once', async () => {
      const order = await paidOrder('dispute-buyer@example.com');
      const pd = ctx.payments.openDispute(order.reference);
      await webhook({ event: 'charge.dispute.create', data: { id: Number(pd.id), status: 'awaiting-merchant-feedback' } }).expect(200);

      await ctx.http.get('/api/v1/admin/disputes').set(...bearer(support)).expect(403);
      const open = await ctx.http.get('/api/v1/admin/disputes').query({ status: 'OPEN' }).set(...bearer(finance)).expect(200);
      const row = open.body.data.find((d: { disputeReference: string }) => d.disputeReference === pd.id);
      expect(row).toMatchObject({ orderReference: order.reference, buyerEmail: 'dispute-buyer@example.com', amountMinor: order.totalMinor, status: 'AWAITING_MERCHANT_FEEDBACK', evidenceSubmitted: false });
      const dash = await ctx.http.get('/api/v1/admin/dashboard').set(...bearer(owner)).expect(200);
      expect(dash.body.data.pending.disputesAwaitingEvidence).toBe(1);

      const submitted = await ctx.http.post(`/api/v1/admin/disputes/${row.id}/evidence`).set(...bearer(finance)).send({ note: 'Tickets were delivered by email.' }).expect(200);
      expect(submitted.body.data.evidenceSubmitted).toBe(true);
      const sent = ctx.payments.evidence.find((e) => e.disputeId === pd.id)!.input;
      expect(sent.customerEmail).toBe('dispute-buyer@example.com');
      expect(sent.serviceDetails).toContain(order.reference);
      expect(sent.serviceDetails).toContain('No ticket was scanned');
      expect(sent.serviceDetails).toContain('Tickets were delivered by email.');
      // Paystack is no longer waiting for evidence.
      await ctx.http.get(`/api/v1/admin/disputes/${row.id}`).set(...bearer(finance)).expect(200);
      await webhook({ event: 'charge.dispute.remind', data: { id: Number(pd.id), status: 'awaiting-bank-feedback' } }).expect(200);
      await ctx.http.post(`/api/v1/admin/disputes/${row.id}/evidence`).set(...bearer(finance)).send({ note: 'Second try at this' }).expect(409);

      // Lost: the bank refunded the buyer from Slotty's balance.
      ctx.payments.resolveDispute(pd.id, 'MERCHANT_ACCEPTED');
      await webhook({ event: 'charge.dispute.resolve', data: { id: Number(pd.id), status: 'resolved' } }).expect(200);
      await ctx.http.post('/api/v1/admin/disputes/sync').set(...bearer(finance)).expect(200); // replay must not double-apply

      const stored = await ctx.connection.collection('orders').findOne({ reference: order.reference });
      expect(stored).toMatchObject({ status: 'REFUNDED', refundedMinor: order.totalMinor });
      expect(await ctx.connection.collection('tickets').countDocuments({ orderId: stored!._id, status: 'VALID' })).toBe(0);
      // Refunds are on the host: everything the buyer got back comes out of their escrow.
      expect(stored!.hostRefundedMinor).toBe(order.totalMinor);
    });

    it('picks up disputes whose webhook never arrived via sync', async () => {
      const order = await paidOrder('sync-buyer@example.com');
      const pd = ctx.payments.openDispute(order.reference);
      const res = await ctx.http.post('/api/v1/admin/disputes/sync').set(...bearer(finance)).expect(200);
      expect(res.body.data.synced).toBeGreaterThanOrEqual(1);
      expect(await ctx.connection.collection('disputes').countDocuments({ providerDisputeId: pd.id })).toBe(1);
    });
  });

  describe('breach register', () => {
    it('tracks the 72-hour NDPC deadline and cannot be closed without notification or a reason', async () => {
      const detectedAt = new Date(Date.now() - 2 * 3600_000);
      await ctx.http.post('/api/v1/admin/privacy/breaches').set(...bearer(support)).send({}).expect(403);
      const created = await ctx.http
        .post('/api/v1/admin/privacy/breaches')
        .set(...bearer(owner))
        .send({ title: 'Export emailed to wrong recipient', severity: 'HIGH', affectedUsersCount: 120, detectedAt, summary: 'An attendee export with names and emails was sent to the wrong host.' })
        .expect(201);
      const breach = created.body.data;
      expect(breach).toMatchObject({ status: 'OPEN', ndpcReported: false, ndpcOverdue: false });
      expect(breach.hoursToNdpcDeadline).toBeGreaterThan(69);
      expect(breach.hoursToNdpcDeadline).toBeLessThanOrEqual(70);
      expect((await lastEmailTo('p3-owner@slotty.test'))?.subject).toContain('[Data breach] HIGH');
      expect((await ctx.http.get('/api/v1/admin/dashboard').set(...bearer(owner)).expect(200)).body.data.pending.breachesAwaitingNdpc).toBe(1);

      await ctx.http.post(`/api/v1/admin/privacy/breaches/${breach.id}/close`).set(...bearer(owner)).send({ note: 'Recipient deleted the file' }).expect(422);
      await ctx.http.post(`/api/v1/admin/privacy/breaches/${breach.id}/notes`).set(...bearer(owner)).send({ note: 'Recipient confirmed deletion in writing' }).expect(200);
      const notified = await ctx.http
        .post(`/api/v1/admin/privacy/breaches/${breach.id}/ndpc-notified`)
        .set(...bearer(owner))
        .send({ reference: 'NDPC/BR/2026/0042', note: 'Filed on the NDPC portal' })
        .expect(200);
      expect(notified.body.data).toMatchObject({ ndpcReported: true, ndpcReference: 'NDPC/BR/2026/0042', hoursToNdpcDeadline: null });
      await ctx.http.post(`/api/v1/admin/privacy/breaches/${breach.id}/ndpc-notified`).set(...bearer(owner)).send({ note: 'Again' }).expect(409);
      const closed = await ctx.http.post(`/api/v1/admin/privacy/breaches/${breach.id}/close`).set(...bearer(owner)).send({ note: 'Recipient deleted the file' }).expect(200);
      expect(closed.body.data.status).toBe('CLOSED');
      expect(closed.body.data.notes).toHaveLength(3);
      expect(await ctx.connection.collection('audit_logs').countDocuments({ targetType: 'DataBreach', targetId: breach.id })).toBe(4);
    });
  });

  describe('support inbox', () => {
    it('accepts public messages, rate-limits per email, and lets support reply and resolve without any email', async () => {
      const body = { type: 'COMPLAINT', category: 'PAYMENT', subject: 'Charged twice', details: 'My card was debited twice for one ticket.', name: 'Ada Obi', email: 'Complainer@Example.com' };
      const sent = await ctx.http.post('/api/v1/support/messages').send(body).expect(201);
      const reference = sent.body.data.reference as string;
      expect(reference).toMatch(/^SUP-/);
      // Support stays in the app: nothing is emailed.
      expect(await lastEmailTo('complainer@example.com')).toBeUndefined();

      // Hidden honeypot field: looks accepted, nothing is stored.
      await ctx.http.post('/api/v1/support/messages').send({ ...body, website: 'http://spam.example' }).expect(201);
      expect(await ctx.connection.collection('support_tickets').countDocuments({ reporterEmail: 'complainer@example.com' })).toBe(1);

      for (let i = 0; i < 4; i++) await ctx.http.post('/api/v1/support/messages').send({ ...body, type: 'CONTACT', subject: `Hello ${i}` }).expect(201);
      await ctx.http.post('/api/v1/support/messages').send(body).expect(429);

      await ctx.http.get('/api/v1/admin/complaints').set(...bearer(finance)).expect(403);
      const list = await ctx.http.get('/api/v1/admin/complaints').query({ status: 'NEW' }).set(...bearer(support)).expect(200);
      const complaint = list.body.data.find((t: { reference: string }) => t.reference === reference);
      expect(complaint).toMatchObject({ reporterEmail: 'complainer@example.com', category: 'PAYMENT', status: 'NEW' });
      // A complaint is not reachable through the contact-message routes.
      await ctx.http.post(`/api/v1/admin/contact-messages/${complaint.id}/respond`).set(...bearer(support)).send({ message: 'Hi there' }).expect(404);

      const replied = await ctx.http.post(`/api/v1/admin/complaints/${complaint.id}/respond`).set(...bearer(support)).send({ message: 'Sorry about that.\n\nThe second debit will be reversed by your bank.' }).expect(200);
      expect(replied.body.data).toMatchObject({ status: 'ACKNOWLEDGED' });
      expect(replied.body.data.responses).toHaveLength(1);
      expect(replied.body.data.messages.map((m: { senderRole: string }) => m.senderRole)).toEqual(['USER', 'ADMIN']);

      await ctx.http.post(`/api/v1/admin/complaints/${complaint.id}/resolve`).set(...bearer(support)).send({ note: 'Bank reversal confirmed by the buyer.' }).expect(200);
      expect(await lastEmailTo('complainer@example.com')).toBeUndefined();
      await ctx.http.post(`/api/v1/admin/complaints/${complaint.id}/respond`).set(...bearer(support)).send({ message: 'One more thing' }).expect(409);

      const contacts = await ctx.http.get('/api/v1/admin/contact-messages').query({ search: 'complainer@example.com' }).set(...bearer(support)).expect(200);
      expect(contacts.body.data).toHaveLength(4);
    });

    it('works as a two-way chat between the signed-in user and support', async () => {
      const user = await signIn(ctx, 'chatter@example.com');
      const other = await signIn(ctx, 'nosy@example.com');
      await ctx.http
        .post('/api/v1/support/messages')
        .set(...bearer(user))
        .send({ type: 'COMPLAINT', category: 'TICKETS', subject: 'No QR code', details: 'My ticket email had no QR code in it.', name: 'Chat User', email: 'chatter@example.com' })
        .expect(201);
      const mine = await ctx.http.get('/api/v1/support/messages/me').set(...bearer(user)).expect(200);
      expect(mine.body.data).toHaveLength(1);
      const id = mine.body.data[0].id as string;
      expect(mine.body.data[0].messages).toEqual([expect.objectContaining({ senderRole: 'USER', senderName: 'Chat User', body: 'My ticket email had no QR code in it.' })]);

      // Strictly the owner's.
      await ctx.http.get(`/api/v1/support/messages/me/${id}`).set(...bearer(other)).expect(404);
      await ctx.http.post(`/api/v1/support/messages/${id}/replies`).set(...bearer(other)).send({ message: 'Hijack' }).expect(404);
      await ctx.http.get('/api/v1/support/messages/me').expect(401);

      await ctx.http.post(`/api/v1/admin/complaints/${id}/acknowledge`).set(...bearer(support)).send({ message: 'Looking into it now.' }).expect(200);
      const seen = await ctx.http.get(`/api/v1/support/messages/me/${id}`).set(...bearer(user)).expect(200);
      expect(seen.body.data).toMatchObject({ status: 'ACKNOWLEDGED', lastMessageRole: 'ADMIN' });
      // Users see "Slotty Support", never the admin's identity.
      expect(seen.body.data.messages[1]).toMatchObject({ senderRole: 'ADMIN', senderName: 'Slotty Support', senderId: null, body: 'Looking into it now.' });

      // A follow-up goes back to NEW and to the top of the admin queue; it does not count against the 5-per-day limit.
      for (let i = 0; i < 6; i++) await ctx.http.post(`/api/v1/support/messages/${id}/replies`).set(...bearer(user)).send({ message: `Still nothing (${i})` }).expect(201);
      const queue = await ctx.http.get('/api/v1/admin/complaints').query({ status: 'NEW' }).set(...bearer(support)).expect(200);
      expect(queue.body.data[0]).toMatchObject({ id, status: 'NEW', lastMessageRole: 'USER' });
      expect(queue.body.data[0].messages).toHaveLength(8);

      await ctx.http.post(`/api/v1/admin/complaints/${id}/respond`).set(...bearer(support)).send({ message: 'Resent your tickets.' }).expect(200);
      await ctx.http.post(`/api/v1/admin/complaints/${id}/resolve`).set(...bearer(support)).send({ note: 'Tickets resent.' }).expect(200);
      const closed = await ctx.http.post(`/api/v1/support/messages/${id}/replies`).set(...bearer(user)).send({ message: 'Thanks!' }).expect(409);
      expect(closed.body.error.code).toBe('CONFLICT');
      expect(await lastEmailTo('chatter@example.com')).toBeUndefined();
    });

    it('turns pre-chat tickets (details + responses only) into a conversation', async () => {
      const user = await signIn(ctx, 'legacy@example.com');
      const at = new Date(Date.now() - 3600_000);
      const inserted = await ctx.connection.collection('support_tickets').insertOne({
        reference: 'SUP-J9PKAMKQ', type: 'CONTACT', category: 'OTHER', subject: 'Old one', details: 'Before chat existed.',
        reporterName: 'Legacy User', reporterEmail: 'legacy@example.com', reporterUserId: new Types.ObjectId(user.userId), status: 'ACKNOWLEDGED',
        responses: [{ message: 'Old admin reply', by: new Types.ObjectId(), at }], createdAt: new Date(at.getTime() - 60_000), updatedAt: at,
      });
      const id = String(inserted.insertedId);
      const view = await ctx.http.get(`/api/v1/support/messages/me/${id}`).set(...bearer(user)).expect(200);
      expect(view.body.data.messages.map((m: { senderRole: string; body: string }) => [m.senderRole, m.body])).toEqual([['USER', 'Before chat existed.'], ['ADMIN', 'Old admin reply']]);
      const replied = await ctx.http.post(`/api/v1/support/messages/${id}/replies`).set(...bearer(user)).send({ message: 'Following up' }).expect(201);
      expect(replied.body.data.messages).toHaveLength(3);
      expect((await ctx.connection.collection('support_tickets').findOne({ _id: inserted.insertedId }))!.messages).toHaveLength(3);
    });
  });

  describe('privacy', () => {
    it('lists consent history and erases socials and support messages with the account', async () => {
      const user = await signIn(ctx, 'erase-me@example.com');
      await ctx.http.post('/api/v1/consents').set(...bearer(user)).send({ type: 'MARKETING', granted: true, policyVersion: '2026-11-01', source: 'settings' }).expect(201);
      await ctx.http.post('/api/v1/consents').set(...bearer(user)).send({ type: 'MARKETING', granted: false, policyVersion: '2026-11-01', source: 'settings' }).expect(201);
      const consents = await ctx.http.get('/api/v1/admin/privacy/consents').query({ email: 'erase-me@example.com' }).set(...bearer(support)).expect(200);
      expect(consents.body.data.map((c: { granted: boolean }) => c.granted)).toEqual([false, true]);
      expect(consents.body.data[0]).toMatchObject({ userEmail: 'erase-me@example.com', type: 'MARKETING' });

      await ctx.http.patch('/api/v1/users/me').set(...bearer(user)).send({ socials: { instagram: '@erase.me' } }).expect(200);
      await ctx.http
        .post('/api/v1/support/messages')
        .set(...bearer(user))
        .send({ type: 'CONTACT', category: 'ACCOUNT', subject: 'Delete me please', details: 'Please delete my account and data.', name: 'Erase Me', email: 'erase-me@example.com' })
        .expect(201);
      const exported = await ctx.http.get(`/api/v1/admin/privacy/export/${user.userId}`).set(...bearer(support)).expect(200);
      expect(exported.body.data.supportMessages).toHaveLength(1);

      const request = await ctx.http.post('/api/v1/privacy/requests').set(...bearer(user)).send({ type: 'DELETION' }).expect(201);
      await ctx.http.post(`/api/v1/admin/data-requests/${request.body.data.id}/handle`).set(...bearer(support)).send({ status: 'COMPLETED' }).expect(200);
      const erased = await ctx.connection.collection('users').findOne({ _id: new Types.ObjectId(user.userId) });
      expect(erased!.socials).toBeUndefined();
      const ticket = await ctx.connection.collection('support_tickets').findOne({ subject: '[erased]' });
      expect(ticket).toMatchObject({ reporterEmail: 'erased@deleted.invalid', details: '[erased]', reporterUserId: null });
      expect(await ctx.connection.collection('support_tickets').countDocuments({ reporterEmail: 'erase-me@example.com' })).toBe(0);
    });
  });

  describe('admin sessions', () => {
    it('lists admin sessions and revokes one immediately', async () => {
      const victim = await createAdmin(ctx, 'p3-revoked@slotty.test', ['SUPPORT']);
      await ctx.http.get('/api/v1/admin/complaints').set(...bearer(victim)).expect(200);

      await ctx.http.get('/api/v1/admin/sessions').set(...bearer(support)).expect(403);
      const list = await ctx.http.get('/api/v1/admin/sessions').set(...bearer(owner)).expect(200);
      const mine = list.body.data.find((s: { email: string; current: boolean }) => s.email === 'p3-owner@slotty.test' && s.current);
      expect(mine).toMatchObject({ roleKeys: ['SUPER_ADMIN'], mfaVerified: true });
      const theirs = list.body.data.find((s: { email: string; mfaVerified: boolean }) => s.email === 'p3-revoked@slotty.test' && s.mfaVerified);

      await ctx.http.delete(`/api/v1/admin/sessions/${theirs.id}`).set(...bearer(owner)).expect(200);
      await ctx.http.get('/api/v1/admin/complaints').set(...bearer(victim)).expect(401);
      await ctx.http.delete(`/api/v1/admin/sessions/${theirs.id}`).set(...bearer(owner)).expect(404);
    });
  });
});
