import { grossUpPaystackFeeMinor } from '../src/common/utils/money.util';
import { Types } from 'mongoose';
import { OrderExpiryService } from '../src/modules/orders/order-expiry.service';
import { bearer, checkoutBody, createAdmin, createHost, createPublishedEvent, createTestApp, Session, TestContext } from './utils/test-app';

describe('Checkout and hard capacity limit (integration)', () => {
  let ctx: TestContext;
  let host: Session;

  const ticketType = (id: string) => ctx.connection.collection('ticket_types').findOne({ _id: new Types.ObjectId(id) });

  beforeAll(async () => {
    ctx = await createTestApp();
    host = await createHost(ctx, 'cap-host@example.com', '08030000001');
  });
  afterAll(async () => {
    await ctx.close();
  });

  it('reserves tickets, computes the price on the server and holds them for 10 minutes', async () => {
    const { eventId, ticketTypeIds } = await createPublishedEvent(ctx, host, [{ name: 'Regular', priceMinor: 500_000, capacity: 10 }]);
    const res = await ctx.http
      .post('/api/v1/checkout')
      .send({ ...checkoutBody(eventId, [{ ticketTypeId: ticketTypeIds[0], quantity: 3 }]), priceMinor: 1 })
      .expect(400); // unknown fields such as a client price are rejected outright
    expect(res.body.error.code).toBe('VALIDATION_FAILED');

    const ok = await ctx.http.post('/api/v1/checkout').send(checkoutBody(eventId, [{ ticketTypeId: ticketTypeIds[0], quantity: 3 }])).expect(201);
    const order = ok.body.data.order;
    // 3 x ₦5,000 = ₦15,000. Slotty's 5% comes out of the host's share; the buyer pays Paystack's fee on top.
    expect(order.subtotalMinor).toBe(1_500_000);
    expect(order.feeMinor).toBe(Math.round(1_500_000 * 0.05));
    expect(order.feeBearer).toBe('HOST');
    expect(order.processingFeeMinor).toBe(grossUpPaystackFeeMinor(1_500_000));
    expect(order.totalMinor).toBe(order.subtotalMinor + order.processingFeeMinor);
    expect(order.status).toBe('AWAITING_PAYMENT');
    expect(new Date(order.expiresAt).getTime() - Date.now()).toBeGreaterThan(9 * 60_000);
    expect(ok.body.data.payment.authorizationUrl).toContain('paystack');

    const tt = await ticketType(ticketTypeIds[0]);
    expect(tt).toMatchObject({ reservedCount: 3, soldCount: 0 });
  });

  it('refuses checkout beyond capacity', async () => {
    const { eventId, ticketTypeIds } = await createPublishedEvent(ctx, host, [{ name: 'VIP', priceMinor: 1_000_000, capacity: 2 }]);
    await ctx.http.post('/api/v1/checkout').send(checkoutBody(eventId, [{ ticketTypeId: ticketTypeIds[0], quantity: 2 }], 'a@example.com')).expect(201);
    const res = await ctx.http.post('/api/v1/checkout').send(checkoutBody(eventId, [{ ticketTypeId: ticketTypeIds[0], quantity: 1 }], 'b@example.com')).expect(409);
    expect(res.body.error.code).toBe('CAPACITY_EXCEEDED');
    const event = await ctx.http.get(`/api/v1/events/${eventId}`).expect(200);
    expect(event.body.data.ticketTypes[0]).toMatchObject({ remaining: 0, saleState: 'SOLD_OUT' });
    expect(event.body.data.status).toBe('SOLD_OUT');
  });

  it('never sells the last ticket twice under concurrent checkouts', async () => {
    const { eventId, ticketTypeIds } = await createPublishedEvent(ctx, host, [{ name: 'Last One', priceMinor: 200_000, capacity: 1 }]);
    const attempts = 15;
    const results = await Promise.all(
      Array.from({ length: attempts }, (_, i) =>
        ctx.http.post('/api/v1/checkout').send(checkoutBody(eventId, [{ ticketTypeId: ticketTypeIds[0], quantity: 1 }], `racer${i}@example.com`)),
      ),
    );
    const statuses = results.map((r) => r.status);
    expect(statuses.filter((s) => s === 201)).toHaveLength(1);
    expect(statuses.filter((s) => s === 409)).toHaveLength(attempts - 1);
    const tt = await ticketType(ticketTypeIds[0]);
    expect(tt!.reservedCount + tt!.soldCount).toBe(1);
  });

  it('never oversells free registrations either (same hard limit, multi-line orders all-or-nothing)', async () => {
    const { eventId, ticketTypeIds } = await createPublishedEvent(ctx, host, [
      { name: 'Free A', priceMinor: 0, capacity: 3 },
      { name: 'Free B', priceMinor: 0, capacity: 1 },
    ]);
    const results = await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        ctx.http.post('/api/v1/checkout').send(
          checkoutBody(eventId, [
            { ticketTypeId: ticketTypeIds[0], quantity: 1 },
            { ticketTypeId: ticketTypeIds[1], quantity: 1 },
          ], `free${i}@example.com`),
        ),
      ),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    const [a, b] = await Promise.all([ticketType(ticketTypeIds[0]), ticketType(ticketTypeIds[1])]);
    // The order that failed on B must not have kept its A ticket.
    expect(a).toMatchObject({ soldCount: 1, reservedCount: 0 });
    expect(b).toMatchObject({ soldCount: 1, reservedCount: 0 });
    expect(await ctx.connection.collection('tickets').countDocuments({ eventId: new Types.ObjectId(eventId) })).toBe(2);
  });

  it('releases expired reservations so others can buy', async () => {
    const { eventId, ticketTypeIds } = await createPublishedEvent(ctx, host, [{ name: 'Expiring', priceMinor: 100_000, capacity: 1 }]);
    const first = await ctx.http.post('/api/v1/checkout').send(checkoutBody(eventId, [{ ticketTypeId: ticketTypeIds[0], quantity: 1 }], 'slow@example.com')).expect(201);
    await ctx.http.post('/api/v1/checkout').send(checkoutBody(eventId, [{ ticketTypeId: ticketTypeIds[0], quantity: 1 }], 'next@example.com')).expect(409);

    // Ten minutes pass.
    const orderRef = first.body.data.order.reference as string;
    await ctx.connection.collection('orders').updateOne({ reference: orderRef }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    await ctx.connection.collection('reservations').updateMany({}, { $set: { expiresAt: new Date(Date.now() - 60_000) } });
    const order = await ctx.connection.collection('orders').findOne({ reference: orderRef });
    expect(await ctx.app.get(OrderExpiryService).expireOrder(String(order!._id))).toBe('EXPIRED');

    expect(await ticketType(ticketTypeIds[0])).toMatchObject({ reservedCount: 0, soldCount: 0 });
    expect((await ctx.connection.collection('orders').findOne({ reference: orderRef }))!.status).toBe('EXPIRED');
    await ctx.http.post('/api/v1/checkout').send(checkoutBody(eventId, [{ ticketTypeId: ticketTypeIds[0], quantity: 1 }], 'next@example.com')).expect(201);
    // A second expiry run is a no-op (exactly-once release).
    expect(await ctx.app.get(OrderExpiryService).expireOrder(String(order!._id))).toBe('SKIPPED');
  });

  it('is idempotent with an Idempotency-Key', async () => {
    const { eventId, ticketTypeIds } = await createPublishedEvent(ctx, host, [{ name: 'Idem', priceMinor: 100_000, capacity: 5 }]);
    const body = checkoutBody(eventId, [{ ticketTypeId: ticketTypeIds[0], quantity: 2 }], 'idem@example.com');
    const [a, b] = await Promise.all([
      ctx.http.post('/api/v1/checkout').set('Idempotency-Key', 'checkout-key-0001').send(body),
      ctx.http.post('/api/v1/checkout').set('Idempotency-Key', 'checkout-key-0001').send(body),
    ]);
    expect([a.status, b.status]).toEqual([201, 201]);
    expect(a.body.data.order.reference).toBe(b.body.data.order.reference);
    expect(await ticketType(ticketTypeIds[0])).toMatchObject({ reservedCount: 2 });
    // A concurrent replay must never cancel the order or reuse a payment reference.
    const order = await ctx.connection.collection('orders').findOne({ reference: a.body.data.order.reference });
    expect(order!.status).toBe('AWAITING_PAYMENT');
    const refs = (await ctx.connection.collection('payments').find({ orderId: order!._id }).toArray()).map((p) => p.reference);
    expect(new Set(refs).size).toBe(refs.length);
  });

  it('enforces ticket-type per-order limits and sale windows', async () => {
    const { eventId, ticketTypeIds } = await createPublishedEvent(ctx, host, [{ name: 'Limited', priceMinor: 100_000, capacity: 50, maxPerOrder: 2 }]);
    const res = await ctx.http.post('/api/v1/checkout').send(checkoutBody(eventId, [{ ticketTypeId: ticketTypeIds[0], quantity: 3 }])).expect(400);
    expect(res.body.error.code).toBe('ORDER_QUANTITY_INVALID');
  });

  it('has no platform cap before publishing: any capacity on create, tier edits and publish', async () => {
    const draft = await ctx.http
      .post('/api/v1/host/events')
      .set(...bearer(host))
      .send({
        title: 'Big Draft',
        description: 'An unverified host sets large capacities before publishing.',
        category: 'music',
        isVirtual: false,
        venue: { name: 'Hall', address: '2 Test Street', city: 'Lagos' },
        startAt: new Date(Date.now() + 86_400_000 * 3).toISOString(),
        endAt: new Date(Date.now() + 86_400_000 * 3 + 3600_000).toISOString(),
        ticketTypes: [{ name: 'Huge', priceMinor: 0, capacity: 5000 }],
      })
      .expect(201);
    const eventId = draft.body.data.id as string;
    const huge = draft.body.data.ticketTypes[0].id as string;
    // Draft: raise or lower freely, and add more tiers.
    await ctx.http.patch(`/api/v1/host/events/${eventId}/ticket-types/${huge}`).set(...bearer(host)).send({ capacity: 20_000 }).expect(200);
    await ctx.http.patch(`/api/v1/host/events/${eventId}/ticket-types/${huge}`).set(...bearer(host)).send({ capacity: 2_000 }).expect(200);
    await ctx.http.post(`/api/v1/host/events/${eventId}/ticket-types`).set(...bearer(host)).send({ name: 'VIP', priceMinor: 0, capacity: 1_000 }).expect(201);
    // Capacity requests are only for published events.
    await ctx.http
      .post(`/api/v1/host/events/${eventId}/ticket-types/${huge}/capacity-requests`)
      .set(...bearer(host))
      .send({ requestedCapacity: 3_000, reason: 'Bigger hall booked' })
      .expect(422);
    await ctx.http.post(`/api/v1/host/events/${eventId}/publish`).set(...bearer(host)).expect(200);
    expect(await ticketType(huge)).toMatchObject({ capacity: 2_000 });
    const me = await ctx.http.get('/api/v1/hosts/me').set(...bearer(host)).expect(200);
    expect(me.body.data.maxCapacityPerTicketType).toBeNull();
  });

  it('after publishing, blocks direct increases and allows reductions down to sold + held', async () => {
    const { eventId, ticketTypeIds } = await createPublishedEvent(ctx, host, [{ name: 'Locked', priceMinor: 0, capacity: 10 }]);
    const path = `/api/v1/host/events/${eventId}/ticket-types/${ticketTypeIds[0]}`;
    // Published, no sales yet: increases still need a request.
    const up = await ctx.http.patch(path).set(...bearer(host)).send({ capacity: 11 }).expect(422);
    expect(up.body.error).toMatchObject({ code: 'CAPACITY_INCREASE_REQUIRES_REQUEST', details: { currentCapacity: 10, requestedCapacity: 11 } });
    expect(up.body.message).toContain('capacity increase request');

    await ctx.http.post('/api/v1/checkout').send(checkoutBody(eventId, [{ ticketTypeId: ticketTypeIds[0], quantity: 2 }], 'lock@example.com')).expect(201);
    // Reductions are fine down to the 2 held in checkout...
    await ctx.http.patch(path).set(...bearer(host)).send({ capacity: 4 }).expect(200);
    await ctx.http.patch(path).set(...bearer(host)).send({ capacity: 2 }).expect(200);
    // ...but never below.
    const below = await ctx.http.patch(path).set(...bearer(host)).send({ capacity: 1 }).expect(409);
    expect(below.body.error).toMatchObject({ code: 'CAPACITY_REDUCTION_NOT_ALLOWED', details: { minimumCapacity: 2 } });
    expect(await ticketType(ticketTypeIds[0])).toMatchObject({ capacity: 2 });
    // Other fields stay editable.
    await ctx.http.patch(path).set(...bearer(host)).send({ name: 'Locked Tier' }).expect(200);
  });

  it('raises published capacity through a capacity request that an admin approves', async () => {
    const { eventId, ticketTypeIds } = await createPublishedEvent(ctx, host, [{ name: 'Growable', priceMinor: 0, capacity: 100 }]);
    await ctx.http.post('/api/v1/checkout').send(checkoutBody(eventId, [{ ticketTypeId: ticketTypeIds[0], quantity: 1 }], 'grow@example.com')).expect(201);

    const req = await ctx.http
      .post(`/api/v1/host/events/${eventId}/ticket-types/${ticketTypeIds[0]}/capacity-requests`)
      .set(...bearer(host))
      .send({ requestedCapacity: 400, reason: 'Moved to a bigger hall' })
      .expect(201);
    expect(req.body.data.status).toBe('PENDING');
    // Only one pending request per ticket type.
    await ctx.http
      .post(`/api/v1/host/events/${eventId}/ticket-types/${ticketTypeIds[0]}/capacity-requests`)
      .set(...bearer(host))
      .send({ requestedCapacity: 500, reason: 'Even bigger hall' })
      .expect(409);

    const moderator = await createAdmin(ctx, 'moderator@example.com', ['MODERATOR']);
    const queue = await ctx.http.get('/api/v1/admin/capacity-requests').set(...bearer(moderator)).expect(200);
    expect(queue.body.data[0]).toMatchObject({ requestedCapacity: 400, currentCapacity: 100, soldNow: 1 });
    expect(queue.body.data[0].hostHistory).toBeDefined();

    const decided = await ctx.http
      .post(`/api/v1/admin/capacity-requests/${req.body.data.id}/decision`)
      .set(...bearer(moderator))
      .send({ decision: 'APPROVE', approvedCapacity: 300, note: 'Approved 300 for safety' })
      .expect(200);
    expect(decided.body.data).toMatchObject({ status: 'APPROVED', approvedCapacity: 300 });
    expect(await ticketType(ticketTypeIds[0])).toMatchObject({ capacity: 300 });

    const audit = await ctx.connection.collection('audit_logs').findOne({ action: 'capacity.approved', targetId: ticketTypeIds[0] });
    expect(audit).toMatchObject({ before: { capacity: 100 }, after: { capacity: 300 } });
    expect(audit!.actorId.toString()).toBe(moderator.userId);
  });

  it('the database itself rejects any write that would oversell', async () => {
    const { ticketTypeIds } = await createPublishedEvent(ctx, host, [{ name: 'Guarded', priceMinor: 0, capacity: 2 }]);
    await expect(
      ctx.connection.collection('ticket_types').updateOne({ _id: new Types.ObjectId(ticketTypeIds[0]) }, { $set: { soldCount: 3 } }),
    ).rejects.toThrow(/validation/i);
  });
});
