import { Types } from 'mongoose';
import { MaintenanceService } from '../src/modules/maintenance/maintenance.module';
import { bearer, checkoutBody, createAdmin, createHost, createPublishedEvent, createTestApp, Session, TestContext } from './utils/test-app';

describe('Admin console: orders, reconciliation, dashboard, users, settings (integration)', () => {
  let ctx: TestContext;
  let owner: Session;
  let support: Session;
  let host: Session;

  beforeAll(async () => {
    ctx = await createTestApp();
    owner = await createAdmin(ctx, 'console-owner@slotty.test', ['SUPER_ADMIN']);
    support = await createAdmin(ctx, 'console-support@slotty.test', ['SUPPORT']);
    host = await createHost(ctx, 'console-host@example.com', '08030000021');
  });
  afterAll(async () => {
    await ctx.close();
  });

  async function paidCheckout(email: string, priceMinor = 300_000) {
    const { eventId, ticketTypeIds } = await createPublishedEvent(ctx, host, [{ name: 'Regular', priceMinor, capacity: 20 }]);
    const res = await ctx.http.post('/api/v1/checkout').send(checkoutBody(eventId, [{ ticketTypeId: ticketTypeIds[0], quantity: 2 }], email)).expect(201);
    return { eventId, ticketTypeIds, order: res.body.data.order as { reference: string; totalMinor: number; expiresAt: string } };
  }

  function chargeSuccessWebhook(reference: string, amount: number) {
    const signed = ctx.payments.signedWebhook({ event: 'charge.success', data: { id: Date.now(), reference, amount, status: 'success', currency: 'NGN' } });
    return ctx.http.post('/api/v1/webhooks/paystack').set('Content-Type', 'application/json').set('x-paystack-signature', signed.signature).send(signed.body);
  }

  it('lists stuck orders (charged, no tickets) and reconciles them, audit-logged', async () => {
    const { order } = await paidCheckout('stuck-buyer@example.com');
    // Paystack signs a charge.success, but verification does not confirm yet (e.g. provider lag).
    await chargeSuccessWebhook(order.reference, order.totalMinor).expect(200);

    const stuck = await ctx.http.get('/api/v1/admin/orders').query({ status: 'STUCK_NO_TICKET' }).set(...bearer(support)).expect(200);
    const row = stuck.body.data.find((o: { orderReference: string }) => o.orderReference === order.reference);
    expect(row).toMatchObject({ status: 'STUCK_NO_TICKET', ticketsIssued: 0, buyerEmail: 'stuck-buyer@example.com', amountMinor: order.totalMinor });

    // Exact search by email and by reference.
    const byEmail = await ctx.http.get('/api/v1/admin/orders').query({ search: 'STUCK-BUYER@example.com' }).set(...bearer(support)).expect(200);
    expect(byEmail.body.data.map((o: { orderReference: string }) => o.orderReference)).toContain(order.reference);
    const byRef = await ctx.http.get('/api/v1/admin/orders').query({ search: order.reference.toLowerCase() }).set(...bearer(support)).expect(200);
    expect(byRef.body.data).toHaveLength(1);

    ctx.payments.markPaid(order.reference);
    const fixed = await ctx.http.post(`/api/v1/admin/orders/${row.id}/reconcile`).set(...bearer(support)).send({ note: 'Buyer emailed bank debit proof' }).expect(200);
    expect(fixed.body.data.outcome).toBe('FULFILLED');
    expect(fixed.body.data.order).toMatchObject({ status: 'PAID', ticketsIssued: 2 });

    // Safe to repeat.
    const again = await ctx.http.post(`/api/v1/admin/orders/${row.id}/reconcile`).set(...bearer(support)).send({ note: 'Double click' }).expect(200);
    expect(again.body.data.outcome).toBe('ALREADY_FULFILLED');
    expect(await ctx.connection.collection('tickets').countDocuments({ orderId: new Types.ObjectId(row.id) })).toBe(2);

    const audit = await ctx.http.get('/api/v1/admin/audit-logs').query({ action: 'order.reconciled_by_admin', actor: 'console-support@slotty.test' }).set(...bearer(owner)).expect(200);
    expect(audit.body.data[0]).toMatchObject({ actorEmail: 'console-support@slotty.test', actorRole: 'SUPPORT', entityLabel: order.reference, targetType: 'Order' });
    const none = await ctx.http.get('/api/v1/admin/audit-logs').query({ action: 'order.reconciled_by_admin', from: new Date(Date.now() + 3600_000).toISOString() }).set(...bearer(owner)).expect(200);
    expect(none.body.data).toHaveLength(0);
  });

  it('re-checks unconfirmed payments on a backoff schedule and gives up after the last check', async () => {
    const { order } = await paidCheckout('backoff-buyer@example.com');
    const maintenance = ctx.app.get(MaintenanceService);
    const payment = () => ctx.connection.collection('payments').findOne({ reference: order.reference });
    const created = (await payment())!.createdAt as Date;
    const at = (ms: number) => new Date(created.getTime() + ms);

    await maintenance.reconcilePayments(at(5 * 60_000));
    expect((await payment())!.checkCount).toBe(0); // not due yet

    await maintenance.reconcilePayments(at(16 * 60_000));
    expect(await payment()).toMatchObject({ checkCount: 1, nextCheckAt: at(3600_000) });
    await maintenance.reconcilePayments(at(17 * 60_000));
    expect((await payment())!.checkCount).toBe(1); // not checked twice in the same window

    for (let i = 0; i < 4; i++) await maintenance.reconcilePayments(at(25 * 3600_000));
    expect(await payment()).toMatchObject({ checkCount: 4, nextCheckAt: null, status: 'ABANDONED' });
  });

  it('sends ticket emails that were recorded but never queued (safety net)', async () => {
    const { order } = await paidCheckout('requeue-buyer@example.com');
    ctx.payments.markPaid(order.reference);
    await ctx.http.get(`/api/v1/orders/${order.reference}/status`).expect(200);
    // Simulate the production failure: the record exists but its job never reached the queue.
    const note = await ctx.connection.collection('notifications').findOne({ template: 'order_confirmed', recipient: 'requeue-buyer@example.com' });
    expect(note).toBeTruthy();
    await ctx.connection.collection('notifications').updateOne({ _id: note!._id }, { $set: { status: 'QUEUED', createdAt: new Date(Date.now() - 30 * 60_000) } });
    ctx.email.outbox.length = 0;

    const { NotificationsService } = await import('../src/modules/notifications/notifications.service');
    expect(await ctx.app.get(NotificationsService).requeueStale()).toBeGreaterThanOrEqual(1);
    // Same job id as the original: the in-memory queue (like BullMQ) treats it as already seen, so run it directly.
    await ctx.app.get(NotificationsService).processQueued(String(note!._id));
    expect(ctx.email.outbox.some((m) => m.to === 'requeue-buyer@example.com')).toBe(true);
    expect((await ctx.connection.collection('notifications').findOne({ _id: note!._id }))!.status).toBe('SENT');
  });

  it('never sends a ticket email or reminder after it is too late (e.g. stuck from before the queue fix)', async () => {
    const { order } = await paidCheckout('late-email-buyer@example.com');
    ctx.payments.markPaid(order.reference);
    await ctx.http.get(`/api/v1/orders/${order.reference}/status`).expect(200);
    const notes = ctx.connection.collection('notifications');
    const note = await notes.findOne({ template: 'order_confirmed', recipient: 'late-email-buyer@example.com' });
    expect(note!.expiresAt).toBeInstanceOf(Date);
    const { NotificationsService } = await import('../src/modules/notifications/notifications.service');
    const service = ctx.app.get(NotificationsService);
    ctx.email.outbox.length = 0;

    // Event already over.
    await notes.updateOne({ _id: note!._id }, { $set: { status: 'QUEUED', expiresAt: new Date(Date.now() - 60_000) } });
    await service.processQueued(String(note!._id));
    expect(await notes.findOne({ _id: note!._id })).toMatchObject({ status: 'SKIPPED', lastError: expect.stringContaining('EXPIRED') });

    // Old record without expiresAt (queued before this fix): judged from the event dates it carries.
    await notes.updateOne({ _id: note!._id }, { $set: { status: 'QUEUED', expiresAt: null, 'variables.endAt': new Date(Date.now() - 60_000).toISOString() } });
    await service.processQueued(String(note!._id));
    expect((await notes.findOne({ _id: note!._id }))!.status).toBe('SKIPPED');
    expect(ctx.email.outbox.some((m) => m.to === 'late-email-buyer@example.com')).toBe(false);
  });

  it('applies runtime checkout settings: max tickets per order and hold minutes, within safe bounds', async () => {
    await ctx.http.patch('/api/v1/admin/settings/checkout').set(...bearer(owner)).send({ reservationHoldMinutes: 30 }).expect(400);
    await ctx.http.patch('/api/v1/admin/settings/checkout').set(...bearer(owner)).send({ maxTicketsPerOrder: 1, reservationHoldMinutes: 5 }).expect(200);
    const current = await ctx.http.get('/api/v1/admin/settings/checkout').set(...bearer(owner)).expect(200);
    expect(current.body.data).toMatchObject({ maxTicketsPerOrder: 1, reservationHoldMinutes: 5 });
    try {
      const { eventId, ticketTypeIds } = await createPublishedEvent(ctx, host, [{ name: 'Capped', priceMinor: 100_000, capacity: 20 }]);
      const tooMany = await ctx.http.post('/api/v1/checkout').send(checkoutBody(eventId, [{ ticketTypeId: ticketTypeIds[0], quantity: 2 }], 'cap@example.com')).expect(400);
      expect(tooMany.body.error.code).toBe('ORDER_QUANTITY_INVALID');
      const ok = await ctx.http.post('/api/v1/checkout').send(checkoutBody(eventId, [{ ticketTypeId: ticketTypeIds[0], quantity: 1 }], 'cap@example.com')).expect(201);
      const holdMs = new Date(ok.body.data.order.expiresAt).getTime() - Date.now();
      expect(holdMs).toBeGreaterThan(4 * 60_000);
      expect(holdMs).toBeLessThanOrEqual(5 * 60_000);
      expect(ok.body.message).toContain('5 minutes');
    } finally {
      await ctx.http.patch('/api/v1/admin/settings/checkout').set(...bearer(owner)).send({ maxTicketsPerOrder: 50, reservationHoldMinutes: 10 }).expect(200);
    }
    const fees = await ctx.http.get('/api/v1/admin/settings/fees').set(...bearer(owner)).expect(200);
    expect(fees.body.data).toMatchObject({ percentBps: 500, flatMinorPerPaidTicket: 0, flatMinorPerFreeTicket: 0, defaultFeeBearer: 'HOST', buyerPaysProcessingFee: true });
  });

  it('keeps settings that a partial update did not send, and allows null only for nullable settings', async () => {
    await ctx.http.patch('/api/v1/admin/settings/fees').set(...bearer(owner)).send({ percentBps: 300 }).expect(200);
    const fees = await ctx.http.get('/api/v1/admin/settings/fees').set(...bearer(owner)).expect(200);
    expect(fees.body.data).toEqual({ percentBps: 300, flatMinorPerPaidTicket: 0, flatMinorPerFreeTicket: 0, defaultFeeBearer: 'HOST', buyerPaysProcessingFee: true });
    await ctx.http.patch('/api/v1/admin/settings/fees').set(...bearer(owner)).send({ percentBps: 500 }).expect(200);

    await ctx.http.patch('/api/v1/admin/settings/host-limits').set(...bearer(owner)).send({ verifiedMaxCapacityPerTicketType: 5000 }).expect(200);
    await ctx.http.patch('/api/v1/admin/settings/host-limits').set(...bearer(owner)).send({ verifiedMaxCapacityPerTicketType: null }).expect(200);
    const all = await ctx.http.get('/api/v1/admin/settings').set(...bearer(owner)).expect(200);
    expect(all.body.data.hostLimits.verifiedMaxCapacityPerTicketType).toBeNull();
    expect(typeof all.body.data.hostLimits.unverifiedMaxCapacityPerTicketType).toBe('number');
  });

  it('returns dashboard series and totals, and user spend with grouped join source', async () => {
    const { order } = await paidCheckout('dash-buyer@example.com', 500_000);
    ctx.payments.markPaid(order.reference);
    await ctx.http.get(`/api/v1/orders/${order.reference}/status`).expect(200);

    const dash = await ctx.http.get('/api/v1/admin/dashboard').query({ days: 7 }).set(...bearer(owner)).expect(200);
    const data = dash.body.data;
    expect(data.dailySeries).toHaveLength(7);
    expect(data.dailySeries[6].grossSalesMinor).toBeGreaterThanOrEqual(order.totalMinor);
    expect(data.dailySeries[6].newSignups).toBeGreaterThanOrEqual(1);
    for (const key of ['soldOutEvents', 'issuedRefundsMinor', 'anonymousVisitorsTotal']) expect(typeof data[key]).toBe('number');
    expect(data.users.newToday).toBeGreaterThanOrEqual(1);

    const users = await ctx.http.get('/api/v1/admin/users').query({ joinSource: 'TICKET_PURCHASE', q: 'dash-buyer' }).set(...bearer(owner)).expect(200);
    expect(users.body.data[0]).toMatchObject({ email: 'dash-buyer@example.com', joinSource: 'TICKET_PURCHASE', ordersCount: 1, totalSpentMinor: order.totalMinor });
    const direct = await ctx.http.get('/api/v1/admin/users').query({ joinSource: 'DIRECT_SIGNUP', q: 'dash-buyer' }).set(...bearer(owner)).expect(200);
    expect(direct.body.data).toHaveLength(0);
  });

  it('lifts a host suspension without reviving their suspended events', async () => {
    const target = await createHost(ctx, 'suspend-me@example.com', '08030000022');
    const { eventId } = await createPublishedEvent(ctx, target, [{ name: 'Free', priceMinor: 0, capacity: 5 }]);
    await ctx.http.post(`/api/v1/admin/hosts/${target.userId}/suspend`).set(...bearer(owner)).send({ reason: 'Fraud review in progress' }).expect(200);
    await ctx.http.post(`/api/v1/admin/hosts/${target.userId}/unsuspend`).set(...bearer(owner)).send({ note: 'Review closed, all clear' }).expect(200);
    await ctx.http.post(`/api/v1/admin/hosts/${target.userId}/unsuspend`).set(...bearer(owner)).send({ note: 'Second attempt here' }).expect(409);

    const user = await ctx.connection.collection('users').findOne({ _id: new Types.ObjectId(target.userId) });
    expect(user!.status).toBe('ACTIVE');
    expect((await ctx.connection.collection('host_profiles').findOne({ userId: new Types.ObjectId(target.userId) }))!.suspendedAt).toBeNull();
    expect((await ctx.connection.collection('events').findOne({ _id: new Types.ObjectId(eventId) }))!.status).toBe('SUSPENDED');
  });

  it('deletes unused cities and deactivates cities that events use', async () => {
    const created = await ctx.http.post('/api/v1/admin/cities').set(...bearer(owner)).send({ name: 'Ilorin', state: 'Kwara' }).expect(201);
    await ctx.http.delete(`/api/v1/admin/cities/${created.body.data.id}`).set(...bearer(owner)).expect(200);
    expect(await ctx.connection.collection('cities').findOne({ slug: 'ilorin' })).toBeNull();

    const lagos = await ctx.connection.collection('cities').findOne({ slug: 'lagos' });
    await ctx.http.delete(`/api/v1/admin/cities/${String(lagos!._id)}`).set(...bearer(owner)).expect(200);
    expect((await ctx.connection.collection('cities').findOne({ slug: 'lagos' }))!.isActive).toBe(false);
    await ctx.http.patch(`/api/v1/admin/cities/${String(lagos!._id)}`).set(...bearer(owner)).send({ isActive: true }).expect(200);
  });
});
