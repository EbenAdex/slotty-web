import { Types } from 'mongoose';
import { grossUpPaystackFeeMinor } from '../src/common/utils/money.util';
import { bearer, checkoutBody, createAdmin, createHost, createPublishedEvent, createTestApp, lastOtp, Session, signIn, TestContext } from './utils/test-app';

describe('Director codes (integration)', () => {
  let ctx: TestContext;
  let admin: Session;
  let directorId: string;
  let codeId: string;
  let host: Session;
  let event: { eventId: string; ticketTypeIds: string[] };

  const codes = () => ctx.connection.collection('director_codes');

  beforeAll(async () => {
    ctx = await createTestApp();
    admin = await createAdmin(ctx, 'directors-admin@slotty.test', ['SUPER_ADMIN']);
    host = await createHost(ctx, 'director-event-host@example.com', '08030000061');
    // ₦10,000 ticket, host pays Slotty's fee (default), buyer pays Paystack's.
    event = await createPublishedEvent(ctx, host, [{ name: 'Regular', priceMinor: 1_000_000, capacity: 50 }]);
  });
  afterAll(async () => {
    await ctx.close();
  });

  it('allows at most 5 active directors, admin only', async () => {
    const buyer = await signIn(ctx, 'not-admin@example.com');
    await ctx.http.get('/api/v1/admin/directors').set(...bearer(buyer)).expect(403);
    const ids: string[] = [];
    for (let i = 1; i <= 5; i++) {
      const res = await ctx.http.post('/api/v1/admin/directors').set(...bearer(admin)).send({ name: i === 1 ? 'Ade Bello' : `Director ${i}` }).expect(201);
      ids.push(res.body.data.id);
    }
    directorId = ids[0];
    await ctx.http.post('/api/v1/admin/directors').set(...bearer(admin)).send({ name: 'Sixth' }).expect(422);
    // Deactivating one frees a slot.
    await ctx.http.patch(`/api/v1/admin/directors/${ids[4]}`).set(...bearer(admin)).send({ isActive: false }).expect(200);
    await ctx.http.post('/api/v1/admin/directors').set(...bearer(admin)).send({ name: 'Replacement' }).expect(201);
    const list = await ctx.http.get('/api/v1/admin/directors').set(...bearer(admin)).expect(200);
    expect(list.body.data.filter((d: { isActive: boolean }) => d.isActive)).toHaveLength(5);
  });

  it('creates codes paused; activation and window rules apply to validation', async () => {
    const created = await ctx.http
      .post('/api/v1/admin/director-codes')
      .set(...bearer(admin))
      .send({ directorId, code: 'ade-2027', purpose: 'BOTH', maxUses: 3 })
      .expect(201);
    codeId = created.body.data.id;
    expect(created.body.data).toMatchObject({ code: 'ADE-2027', isActive: false, status: 'PAUSED', standardFeeBps: 500, discountedFeeBps: 300, usedCount: 0 });

    const paused = await ctx.http.post('/api/v1/director-codes/validate').send({ code: 'ADE-2027', context: 'signup' }).expect(200);
    expect(paused.body.data).toMatchObject({ valid: false, reason: 'INACTIVE' });

    await ctx.http.post(`/api/v1/admin/director-codes/${codeId}/activate`).set(...bearer(admin)).send({ note: 'Ade asked' }).expect(200);
    const ok = await ctx.http.post('/api/v1/director-codes/validate').send({ code: 'ade-2027', context: 'signup' }).expect(200);
    expect(ok.body.data).toMatchObject({ valid: true, code: 'ADE-2027', purpose: 'BOTH', directorName: 'Ade Bello' });

    const preview = await ctx.http.post('/api/v1/director-codes/validate').send({ code: 'ADE-2027', context: 'checkout', eventId: event.eventId, subtotalMinor: 1_000_000 }).expect(200);
    expect(preview.body.data).toMatchObject({ valid: true, feeMode: 'HOST', originalFeeMinor: 50_000, discountedFeeMinor: 30_000, savingsMinor: 20_000 });

    const scheduled = await ctx.http
      .post('/api/v1/admin/director-codes')
      .set(...bearer(admin))
      .send({ directorId, code: 'ADE-LATER', purpose: 'REGISTRATION', isActive: true, startsAt: new Date(Date.now() + 86_400_000).toISOString() })
      .expect(201);
    expect(scheduled.body.data.status).toBe('SCHEDULED');
    expect((await ctx.http.post('/api/v1/director-codes/validate').send({ code: 'ADE-LATER', context: 'signup' }).expect(200)).body.data.reason).toBe('NOT_STARTED');
    expect((await ctx.http.post('/api/v1/director-codes/validate').send({ code: 'NOPE-123', context: 'signup' }).expect(200)).body.data.reason).toBe('NOT_FOUND');
    await ctx.http.post('/api/v1/admin/director-codes').set(...bearer(admin)).send({ directorId, code: 'ADE-2027', purpose: 'BOTH' }).expect(409);
    await ctx.http.post('/api/v1/admin/director-codes').set(...bearer(admin)).send({ directorId, code: 'BAD-FEES', purpose: 'BOTH', standardFeeBps: 300, discountedFeeBps: 500 }).expect(400);
  });

  it('attaches the director permanently at signup and notifies admins', async () => {
    await ctx.http.post('/api/v1/auth/register').send({ fullName: 'Chidi Okafor', email: 'chidi@example.com', directorCode: 'WRONG-CODE' }).expect(422);
    await ctx.http.post('/api/v1/auth/register').send({ fullName: 'Chidi Okafor', email: 'chidi@example.com', directorCode: 'ade-2027' }).expect(202);
    const verified = await ctx.http.post('/api/v1/auth/otp/verify').send({ identifier: 'chidi@example.com', code: lastOtp(ctx, 'chidi@example.com') }).expect(200);
    const userId = verified.body.data.user.id as string;
    const user = await ctx.connection.collection('users').findOne({ _id: new Types.ObjectId(userId) });
    expect(user!.directorReferral).toMatchObject({ directorId: new Types.ObjectId(directorId), codeUsed: 'ADE-2027' });
    expect((await codes().findOne({ _id: new Types.ObjectId(codeId) }))!.usedCount).toBe(1);

    const notes = await ctx.http.get('/api/v1/admin/notifications').query({ unread: true }).set(...bearer(admin)).expect(200);
    expect(notes.body.data[0]).toMatchObject({ type: 'DIRECTOR_SIGNUP', message: 'Ade Bello brought in Chidi Okafor using ADE-2027' });
    await ctx.http.post(`/api/v1/admin/notifications/${notes.body.data[0].id}/read`).set(...bearer(admin)).expect(200);

    // Pausing stops new uses, but the existing attribution stays.
    await ctx.http.post(`/api/v1/admin/director-codes/${codeId}/deactivate`).set(...bearer(admin)).send({}).expect(200);
    await ctx.http.post('/api/v1/auth/register').send({ fullName: 'Late Person', email: 'late@example.com', directorCode: 'ADE-2027' }).expect(422);
    expect((await ctx.connection.collection('users').findOne({ _id: new Types.ObjectId(userId) }))!.directorReferral.codeUsed).toBe('ADE-2027');
    await ctx.http.post(`/api/v1/admin/director-codes/${codeId}/activate`).set(...bearer(admin)).send({}).expect(200);

    const attributions = await ctx.http.get('/api/v1/admin/director-codes/attributions').query({ directorId, eventType: 'SIGNUP' }).set(...bearer(admin)).expect(200);
    expect(attributions.body.data).toEqual([expect.objectContaining({ code: 'ADE-2027', subjectName: 'Chidi Okafor', userId })]);
  });

  it('recomputes the Slotty fee from 5% to 3% at checkout, never trusting the client', async () => {
    const buyer = await signIn(ctx, 'director-buyer@example.com');
    const res = await ctx.http
      .post('/api/v1/checkout')
      .set(...bearer(buyer))
      .send({ ...checkoutBody(event.eventId, [{ ticketTypeId: event.ticketTypeIds[0], quantity: 1 }], 'director-buyer@example.com'), directorCode: 'ade-2027', totalMinor: 1 })
      .expect(400); // unknown client fields such as totals are refused outright
    expect(res.body.error.code).toBe('VALIDATION_FAILED');

    const ok = await ctx.http
      .post('/api/v1/checkout')
      .set(...bearer(buyer))
      .send({ ...checkoutBody(event.eventId, [{ ticketTypeId: event.ticketTypeIds[0], quantity: 1 }], 'director-buyer@example.com'), directorCode: 'ade-2027' })
      .expect(201);
    const order = ok.body.data.order;
    // Host-absorbed: Slotty's fee drops ₦500 -> ₦300 and the host keeps the difference; the buyer total is unchanged.
    expect(order).toMatchObject({ feeMinor: 30_000, feeBearer: 'HOST', totalMinor: 1_000_000 + grossUpPaystackFeeMinor(1_000_000), directorDiscount: { code: 'ADE-2027', originalFeeMinor: 50_000, discountedFeeMinor: 30_000, savingsMinor: 20_000 } });
    const stored = await ctx.connection.collection('orders').findOne({ reference: order.reference });
    expect(stored).toMatchObject({ directorCode: 'ADE-2027', standardFeeMinor: 50_000, hostNetMinor: 970_000 });

    // Unpaid: no use counted and nothing attributed yet.
    expect((await codes().findOne({ _id: new Types.ObjectId(codeId) }))!.usedCount).toBe(1);
    expect(await ctx.connection.collection('director_attributions').countDocuments({ orderId: stored!._id })).toBe(0);
    ctx.payments.markPaid(order.reference);
    await ctx.http.get(`/api/v1/orders/${order.reference}/status`).expect(200);
    await ctx.http.get(`/api/v1/orders/${order.reference}/status`).expect(200); // re-check never double counts
    expect((await codes().findOne({ _id: new Types.ObjectId(codeId) }))!.usedCount).toBe(2);
    expect(await ctx.connection.collection('orders').findOne({ reference: order.reference })).toMatchObject({ status: 'PAID', feeMinor: 30_000 });

    const attr = await ctx.http.get('/api/v1/admin/director-codes/attributions').query({ eventType: 'CHECKOUT' }).set(...bearer(admin)).expect(200);
    expect(attr.body.data[0]).toMatchObject({ orderId: String(stored!._id), originalFeeMinor: 50_000, discountedFeeMinor: 30_000, savingsMinor: 20_000 });
    const notes = await ctx.http.get('/api/v1/admin/notifications').set(...bearer(admin)).expect(200);
    expect(notes.body.data[0]).toMatchObject({ type: 'DIRECTOR_CHECKOUT', data: expect.objectContaining({ savingsMinor: 20_000 }) });
  });

  it('lowers the buyer total when the buyer pays the Slotty fee', async () => {
    const buyerPays = await createPublishedEvent(ctx, host, [{ name: 'VIP', priceMinor: 1_000_000, capacity: 10 }], { feeBearer: 'BUYER' });
    const buyer = await signIn(ctx, 'director-buyer2@example.com');
    const ok = await ctx.http
      .post('/api/v1/checkout')
      .set(...bearer(buyer))
      .send({ ...checkoutBody(buyerPays.eventId, [{ ticketTypeId: buyerPays.ticketTypeIds[0], quantity: 1 }], 'director-buyer2@example.com'), directorCode: 'ADE-2027' })
      .expect(201);
    expect(ok.body.data.order).toMatchObject({ feeMinor: 30_000, totalMinor: 1_030_000 + grossUpPaystackFeeMinor(1_030_000) });
    ctx.payments.markPaid(ok.body.data.order.reference);
    await ctx.http.get(`/api/v1/orders/${ok.body.data.order.reference}/status`).expect(200);
  });

  it('counts unpaid checkouts toward maxUses so the limit cannot be overshot, and a paused code keeps a paid discount', async () => {
    await ctx.http.post('/api/v1/admin/director-codes').set(...bearer(admin)).send({ directorId, code: 'ONE-USE', purpose: 'CHECKOUT_FEE', isActive: true, maxUses: 1 }).expect(201);
    const a = await signIn(ctx, 'one-use-a@example.com');
    const b = await signIn(ctx, 'one-use-b@example.com');
    const first = await ctx.http
      .post('/api/v1/checkout')
      .set(...bearer(a))
      .send({ ...checkoutBody(event.eventId, [{ ticketTypeId: event.ticketTypeIds[0], quantity: 1 }], 'one-use-a@example.com'), directorCode: 'ONE-USE' })
      .expect(201);
    // The unpaid checkout holds the only use.
    const blocked = await ctx.http
      .post('/api/v1/checkout')
      .set(...bearer(b))
      .send({ ...checkoutBody(event.eventId, [{ ticketTypeId: event.ticketTypeIds[0], quantity: 1 }], 'one-use-b@example.com'), directorCode: 'ONE-USE' })
      .expect(422);
    expect(blocked.body.error.details).toMatchObject({ reason: 'LIMIT_REACHED' });
    // Paused before the buyer pays: the discount they were charged still counts and is attributed.
    const id = (await codes().findOne({ code: 'ONE-USE' }))!._id;
    await ctx.http.post(`/api/v1/admin/director-codes/${String(id)}/deactivate`).set(...bearer(admin)).send({}).expect(200);
    ctx.payments.markPaid(first.body.data.order.reference);
    await ctx.http.get(`/api/v1/orders/${first.body.data.order.reference}/status`).expect(200);
    expect((await codes().findOne({ _id: id }))!.usedCount).toBe(1);
    expect(await ctx.connection.collection('director_attributions').countDocuments({ codeId: id, eventType: 'CHECKOUT' })).toBe(1);
  });

  it('stops at maxUses and rejects codes used for the wrong purpose', async () => {
    // 3 uses so far: signup + two checkouts.
    expect((await codes().findOne({ _id: new Types.ObjectId(codeId) }))!.usedCount).toBe(3);
    const buyer = await signIn(ctx, 'director-buyer3@example.com');
    const full = await ctx.http
      .post('/api/v1/checkout')
      .set(...bearer(buyer))
      .send({ ...checkoutBody(event.eventId, [{ ticketTypeId: event.ticketTypeIds[0], quantity: 1 }], 'director-buyer3@example.com'), directorCode: 'ADE-2027' })
      .expect(422);
    expect(full.body.error).toMatchObject({ code: 'DIRECTOR_CODE_INVALID' });

    await ctx.http.post('/api/v1/admin/director-codes').set(...bearer(admin)).send({ directorId, code: 'SIGNUP-ONLY', purpose: 'REGISTRATION', isActive: true }).expect(201);
    expect((await ctx.http.post('/api/v1/director-codes/validate').send({ code: 'SIGNUP-ONLY', context: 'checkout' }).expect(200)).body.data.reason).toBe('WRONG_PURPOSE');
  });

  it('carries the signup director over to the host profile', async () => {
    await ctx.http.post('/api/v1/admin/director-codes').set(...bearer(admin)).send({ directorId, code: 'HOSTS-1', purpose: 'REGISTRATION', isActive: true }).expect(201);
    await ctx.http.post('/api/v1/auth/register').send({ fullName: 'Funmi Host', email: 'funmi@example.com', directorCode: 'HOSTS-1' }).expect(202);
    await ctx.http.post('/api/v1/auth/otp/verify').send({ identifier: 'funmi@example.com', code: lastOtp(ctx, 'funmi@example.com') }).expect(200);
    const newHost = await createHost(ctx, 'funmi@example.com', '08030000062', { bank: false });
    const profile = await ctx.connection.collection('host_profiles').findOne({ userId: new Types.ObjectId(newHost.userId) });
    expect(profile!.directorReferral).toMatchObject({ codeUsed: 'HOSTS-1' });
    const hosts = await ctx.http.get('/api/v1/admin/director-codes/attributions').query({ eventType: 'HOST_ONBOARD' }).set(...bearer(admin)).expect(200);
    expect(hosts.body.data[0]).toMatchObject({ code: 'HOSTS-1', userId: newHost.userId });
    // The host step did not take a second use.
    expect((await codes().findOne({ code: 'HOSTS-1' }))!.usedCount).toBe(1);
  });
});
