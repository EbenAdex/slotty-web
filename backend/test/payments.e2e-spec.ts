import { Types } from 'mongoose';
import { QueueName } from '../src/jobs/job-scheduler';
import { OrderExpiryService } from '../src/modules/orders/order-expiry.service';
import { bearer, checkoutBody, createHost, createPublishedEvent, createTestApp, Session, signIn, TestContext } from './utils/test-app';

describe('Paystack payments and webhooks (integration)', () => {
  let ctx: TestContext;
  let host: Session;

  beforeAll(async () => {
    ctx = await createTestApp();
    host = await createHost(ctx, 'pay-host@example.com', '08030000002');
  });
  afterAll(async () => {
    await ctx.close();
  });

  async function startCheckout(capacity = 5, quantity = 2, email = 'payer@example.com') {
    const event = await createPublishedEvent(ctx, host, [{ name: 'Regular', priceMinor: 300_000, capacity }]);
    const res = await ctx.http.post('/api/v1/checkout').send(checkoutBody(event.eventId, [{ ticketTypeId: event.ticketTypeIds[0], quantity }], email)).expect(201);
    return { ...event, reference: res.body.data.order.reference as string, total: res.body.data.order.totalMinor as number };
  }

  function sendWebhook(payload: Record<string, unknown>, signature?: string) {
    const signed = ctx.payments.signedWebhook(payload);
    return ctx.http
      .post('/api/v1/webhooks/paystack')
      .set('Content-Type', 'application/json')
      .set('x-paystack-signature', signature ?? signed.signature)
      .send(signed.body);
  }

  const chargeSuccess = (reference: string, amount: number) => ({ event: 'charge.success', data: { id: Number(Date.now()), reference, amount, status: 'success', currency: 'NGN' } });
  const ticketsFor = async (reference: string) => {
    const order = await ctx.connection.collection('orders').findOne({ reference });
    return ctx.connection.collection('tickets').countDocuments({ orderId: order!._id });
  };

  it('issues tickets exactly once on a verified charge.success webhook', async () => {
    const { reference, total, ticketTypeIds } = await startCheckout();
    ctx.payments.markPaid(reference);
    await sendWebhook(chargeSuccess(reference, total)).expect(200);

    const order = await ctx.connection.collection('orders').findOne({ reference });
    expect(order).toMatchObject({ status: 'PAID' });
    expect(await ticketsFor(reference)).toBe(2);
    const tt = await ctx.connection.collection('ticket_types').findOne({ _id: new Types.ObjectId(ticketTypeIds[0]) });
    expect(tt).toMatchObject({ soldCount: 2, reservedCount: 0 });
    const payment = await ctx.connection.collection('payments').findOne({ reference });
    expect(payment).toMatchObject({ status: 'SUCCEEDED', confirmedVia: 'WEBHOOK' });
    // Confirmation email queued, not sent inline.
    expect(ctx.jobs.pending.some((j) => j.queue === QueueName.Notifications)).toBe(true);
  });

  it('ignores duplicate webhooks (no duplicate tickets or payments)', async () => {
    const { reference, total } = await startCheckout();
    ctx.payments.markPaid(reference);
    const payload = chargeSuccess(reference, total);
    await Promise.all([sendWebhook(payload), sendWebhook(payload), sendWebhook(payload)]);
    await sendWebhook(payload).expect(200);
    expect(await ticketsFor(reference)).toBe(2);
    expect(await ctx.connection.collection('payments').countDocuments({ reference })).toBe(1);
    const record = await ctx.connection.collection('webhook_events').findOne({ reference });
    expect(record!.deliveries).toBeGreaterThanOrEqual(2);
  });

  it('rejects webhooks with an invalid signature', async () => {
    const { reference, total } = await startCheckout();
    ctx.payments.markPaid(reference);
    const res = await sendWebhook(chargeSuccess(reference, total), 'a'.repeat(128)).expect(401);
    expect(res.body.error.code).toBe('WEBHOOK_SIGNATURE_INVALID');
    await ctx.http.post('/api/v1/webhooks/paystack').send({ event: 'charge.success' }).expect(401);
    expect(await ticketsFor(reference)).toBe(0);
  });

  it('does not trust the webhook payload: an unpaid transaction issues nothing', async () => {
    const { reference, total } = await startCheckout();
    // Correctly signed, but Paystack verification says it is not paid.
    await sendWebhook(chargeSuccess(reference, total)).expect(200);
    expect(await ticketsFor(reference)).toBe(0);
    expect((await ctx.connection.collection('orders').findOne({ reference }))!.status).toBe('AWAITING_PAYMENT');
  });

  it('never issues tickets when the paid amount differs, and refunds what was received', async () => {
    const { reference, total, ticketTypeIds } = await startCheckout();
    ctx.payments.markPaid(reference, total - 100);
    await sendWebhook(chargeSuccess(reference, total - 100)).expect(200);

    expect(await ticketsFor(reference)).toBe(0);
    expect((await ctx.connection.collection('orders').findOne({ reference }))!).toMatchObject({ status: 'FAILED', failureReason: 'AMOUNT_MISMATCH' });
    const refund = await ctx.connection.collection('refunds').findOne({ initiator: 'SYSTEM', reason: /AMOUNT_MISMATCH/ });
    expect(refund).toMatchObject({ amountMinor: total - 100, status: 'APPROVED' });
    // Reservation released.
    expect(await ctx.connection.collection('ticket_types').findOne({ _id: new Types.ObjectId(ticketTypeIds[0]) })).toMatchObject({ reservedCount: 0, soldCount: 0 });

    await ctx.jobs.runPending(QueueName.Refunds);
    expect(ctx.payments.refunds.some((r) => r.transactionReference === reference && r.amountMinor === total - 100)).toBe(true);
    expect(await ctx.connection.collection('audit_logs').findOne({ action: 'payment.amount_mismatch', targetType: 'Order' })).not.toBeNull();
  });

  it('fulfils a late payment after the reservation expired if stock remains', async () => {
    const { reference, total } = await startCheckout(5, 1, 'late-ok@example.com');
    await expireNow(reference);
    ctx.payments.markPaid(reference);
    await sendWebhook(chargeSuccess(reference, total)).expect(200);
    expect((await ctx.connection.collection('orders').findOne({ reference }))!.status).toBe('PAID');
    expect(await ticketsFor(reference)).toBe(1);
  });

  it('refunds a late payment when the tickets sold out meanwhile', async () => {
    const { reference, total, eventId, ticketTypeIds } = await startCheckout(1, 1, 'late-sad@example.com');
    await expireNow(reference);
    // Someone else buys the last ticket (free path not available: pay for it).
    const other = await ctx.http.post('/api/v1/checkout').send(checkoutBody(eventId, [{ ticketTypeId: ticketTypeIds[0], quantity: 1 }], 'winner@example.com')).expect(201);
    ctx.payments.markPaid(other.body.data.order.reference);
    await sendWebhook(chargeSuccess(other.body.data.order.reference, other.body.data.order.totalMinor)).expect(200);

    ctx.payments.markPaid(reference);
    await sendWebhook(chargeSuccess(reference, total)).expect(200);
    expect(await ticketsFor(reference)).toBe(0);
    expect((await ctx.connection.collection('orders').findOne({ reference }))!).toMatchObject({ status: 'FAILED', failureReason: 'SOLD_OUT_AFTER_PAYMENT' });
    const tt = await ctx.connection.collection('ticket_types').findOne({ _id: new Types.ObjectId(ticketTypeIds[0]) });
    expect(tt!.soldCount).toBe(1); // still never above capacity
    expect(await ctx.connection.collection('refunds').countDocuments({ reason: /SOLD_OUT_AFTER_PAYMENT/ })).toBe(1);
    // The buyer is told their payment is being refunded.
    expect(await ctx.connection.collection('notifications').countDocuments({ template: 'payment_unfulfillable', recipient: 'late-sad@example.com' })).toBe(1);
  });

  it('keeps a failed payment unpaid and releases stock only at expiry', async () => {
    const { reference, total, ticketTypeIds } = await startCheckout(3, 1, 'fail@example.com');
    ctx.payments.markFailed(reference);
    await sendWebhook(chargeSuccess(reference, total)).expect(200);
    expect(await ticketsFor(reference)).toBe(0);
    expect((await ctx.connection.collection('payments').findOne({ reference }))!.status).toBe('FAILED');
    expect(await ctx.connection.collection('ticket_types').findOne({ _id: new Types.ObjectId(ticketTypeIds[0]) })).toMatchObject({ reservedCount: 1 });
    await expireNow(reference);
    expect(await ctx.connection.collection('ticket_types').findOne({ _id: new Types.ObjectId(ticketTypeIds[0]) })).toMatchObject({ reservedCount: 0 });
  });

  it('status endpoint verifies with Paystack server-side (redirect alone proves nothing)', async () => {
    const { reference } = await startCheckout(5, 1, 'poll@example.com');
    const before = await ctx.http.get(`/api/v1/orders/${reference}/status`).expect(200);
    expect(before.body.data.status).toBe('AWAITING_PAYMENT');
    ctx.payments.markPaid(reference);
    const after = await ctx.http.get(`/api/v1/orders/${reference}/status`).expect(200);
    expect(after.body.data.status).toBe('PAID');
    expect(after.body.data).not.toHaveProperty('buyerEmail');
  });

  it('links a guest purchase to the existing account with that email (no double counting)', async () => {
    const buyer = await signIn(ctx, 'returning@example.com');
    const usersBefore = await ctx.connection.collection('users').countDocuments();
    const { reference } = await startCheckout(5, 1, 'Returning@Example.com');
    expect(await ctx.connection.collection('users').countDocuments()).toBe(usersBefore);
    const order = await ctx.connection.collection('orders').findOne({ reference });
    expect(String(order!.userId)).toBe(buyer.userId);
    const mine = await ctx.http.get('/api/v1/orders').set(...bearer(buyer)).expect(200);
    expect(mine.body.data.map((o: { reference: string }) => o.reference)).toContain(reference);
  });

  async function expireNow(reference: string): Promise<void> {
    const order = await ctx.connection.collection('orders').findOne({ reference });
    await ctx.connection.collection('orders').updateOne({ _id: order!._id }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    // Provider says "not paid yet" at expiry time.
    const state = ctx.payments.transactions.get(reference);
    const saved = state?.status;
    if (state && saved === 'success') state.status = 'pending';
    await ctx.app.get(OrderExpiryService).expireOrder(String(order!._id));
    if (state && saved) state.status = saved;
  }
});
