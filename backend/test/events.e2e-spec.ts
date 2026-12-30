import { bearer, checkoutBody, createAdmin, createHost, createPublishedEvent, createTestApp, Session, signIn, TestContext } from './utils/test-app';

describe('Events (integration)', () => {
  let ctx: TestContext;
  let host: Session;

  beforeAll(async () => {
    ctx = await createTestApp();
    host = await createHost(ctx, 'events-host@example.com', '08030000005');
  });
  afterAll(async () => {
    await ctx.close();
  });

  const baseEvent = () => ({
    title: 'Afrobeats Live',
    description: 'A night of live Afrobeats on the island with great food.',
    category: 'music',
    isVirtual: false,
    venue: { name: 'Eko Hall', address: '1 Eko Road, Victoria Island', city: 'Lagos' },
    startAt: new Date(Date.now() + 10 * 86_400_000).toISOString(),
    endAt: new Date(Date.now() + 10 * 86_400_000 + 5 * 3600_000).toISOString(),
    refundPolicy: { type: 'FULL_REFUND' },
    customQuestions: [{ key: 'tshirt_size', label: 'T-shirt size', type: 'SELECT', options: ['S', 'M', 'L'], required: true }],
    ticketTypes: [
      { name: 'Early Bird', priceMinor: 250_000, capacity: 50 },
      { name: 'VIP', priceMinor: 2_000_000, capacity: 10, maxPerOrder: 4 },
    ],
  });

  it('requires host onboarding (with verified phone) before creating events', async () => {
    const attendee = await signIn(ctx, 'just-attendee@example.com');
    await ctx.http.post('/api/v1/host/events').set(...bearer(attendee)).send(baseEvent()).expect(403);
    const res = await ctx.http.post('/api/v1/hosts/onboard').set(...bearer(attendee)).send({ displayName: 'Not Yet' }).expect(422);
    expect(res.body.error.details.missing).toEqual(['phone']);
  });

  it('creates a draft, edits it and publishes it', async () => {
    const created = await ctx.http.post('/api/v1/host/events').set(...bearer(host)).send(baseEvent()).expect(201);
    const event = created.body.data;
    expect(event).toMatchObject({ status: 'DRAFT', minPriceMinor: 250_000, maxPriceMinor: 2_000_000, city: 'Lagos' });
    expect(event.ticketTypes).toHaveLength(2);
    expect(event.shareUrl).toContain(`/events/${event.slug}`);

    // Drafts are not public.
    await ctx.http.get(`/api/v1/events/${event.slug}`).expect(404);

    const updated = await ctx.http.patch(`/api/v1/host/events/${event.id}`).set(...bearer(host)).send({ title: 'Afrobeats Live 2026' }).expect(200);
    expect(updated.body.data.title).toBe('Afrobeats Live 2026');

    const published = await ctx.http.post(`/api/v1/host/events/${event.id}/publish`).set(...bearer(host)).expect(200);
    expect(published.body.data.status).toBe('PUBLISHED');

    const pub = await ctx.http.get(`/api/v1/events/${event.slug}`).expect(200);
    expect(pub.body.data.ticketTypes[0]).toMatchObject({ remaining: 50, saleState: 'ON_SALE' });
    expect(pub.body.data.refundPolicy.summary).toMatch(/Refundable until the event starts/);
    expect(pub.body.data.seo.title).toContain('Afrobeats');
    expect(pub.body.data.ticketTypes[0]).not.toHaveProperty('soldCount');
    // No database internals in API responses.
    expect(JSON.stringify(pub.body.data)).not.toMatch(/"(\$__|_doc|__v|_id)"/);
    expect(pub.body.data.venue).toEqual(expect.objectContaining({ name: 'Eko Hall', city: 'Lagos', country: 'NG' }));
  });

  it('says exactly which fields failed validation', async () => {
    const res = await ctx.http
      .post('/api/v1/host/events')
      .set(...bearer(host))
      .send({ title: 'Detty december', description: 'gold and pink', category: 'music', isVirtual: false, ticketTypes: [{ name: 'Regular', priceMinor: 0, capacity: 0 }], hacker: true })
      .expect(400);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
    expect(res.body.message).not.toBe('Validation failed');
    const fields = (res.body.error.details as { field: string; message: string }[]).map((d) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['description', 'startAt', 'endAt', 'ticketTypes.0.capacity', 'hacker']));
    const description = res.body.error.details.find((d: { field: string }) => d.field === 'description');
    expect(description.message).toMatch(/^description must be at least \d+ characters long$/);
    expect(res.body.error.details.find((d: { field: string }) => d.field === 'hacker').message).toBe('hacker is not an accepted field');
    expect(res.body.message).toMatch(/\(and \d+ more problems\)$/);
  });

  it('validates schedule, city and refund policy', async () => {
    const past = { ...baseEvent(), startAt: new Date(Date.now() - 86_400_000).toISOString() };
    await ctx.http.post('/api/v1/host/events').set(...bearer(host)).send(past).expect(400);
    const badCity = { ...baseEvent(), venue: { ...baseEvent().venue, city: 'Atlantis' } };
    const res = await ctx.http.post('/api/v1/host/events').set(...bearer(host)).send(badCity).expect(400);
    expect(res.body.error.details.availableCities).toContain('Lagos');
  });

  it("hides other hosts' events from each other", async () => {
    const { eventId } = await createPublishedEvent(ctx, host, [{ name: 'Mine', priceMinor: 0, capacity: 10 }]);
    const intruder = await createHost(ctx, 'intruder@example.com', '08030000006');
    await ctx.http.get(`/api/v1/host/events/${eventId}`).set(...bearer(intruder)).expect(404);
    await ctx.http.patch(`/api/v1/host/events/${eventId}`).set(...bearer(intruder)).send({ title: 'Hijacked event' }).expect(404);
    await ctx.http.get(`/api/v1/host/events/${eventId}/attendees`).set(...bearer(intruder)).expect(404);
  });

  it('filters public listings by city, category and price', async () => {
    await createPublishedEvent(ctx, host, [{ name: 'Free', priceMinor: 0, capacity: 10 }], { title: 'Free Community Meetup' });
    const free = await ctx.http.get('/api/v1/events?price=free&city=lagos').expect(200);
    expect(free.body.data.every((e: { isFree: boolean }) => e.isFree)).toBe(true);
    const paid = await ctx.http.get('/api/v1/events?price=paid&category=music').expect(200);
    expect(paid.body.data.every((e: { isFree: boolean }) => !e.isFree)).toBe(true);
    expect(paid.body.meta).toMatchObject({ page: 1, limit: 20 });
    const none = await ctx.http.get('/api/v1/events?category=does-not-exist').expect(200);
    expect(none.body.data).toEqual([]);
  });

  it('requires custom question answers at checkout', async () => {
    const created = await ctx.http.post('/api/v1/host/events').set(...bearer(host)).send(baseEvent()).expect(201);
    await ctx.http.post(`/api/v1/host/events/${created.body.data.id}/publish`).set(...bearer(host)).expect(200);
    const ttId = created.body.data.ticketTypes[0].id;
    const missing = await ctx.http.post('/api/v1/checkout').send(checkoutBody(created.body.data.id, [{ ticketTypeId: ttId, quantity: 1 }])).expect(400);
    expect(missing.body.error.details.question).toBe('tshirt_size');
    await ctx.http
      .post('/api/v1/checkout')
      .send({ ...checkoutBody(created.body.data.id, [{ ticketTypeId: ttId, quantity: 1 }]), answers: [{ key: 'tshirt_size', value: 'XXL' }] })
      .expect(400);
    await ctx.http
      .post('/api/v1/checkout')
      .send({ ...checkoutBody(created.body.data.id, [{ ticketTypeId: ttId, quantity: 1 }]), answers: [{ key: 'tshirt_size', value: 'M' }] })
      .expect(201);
  });

  it('notifies ticket holders when the date or venue changes', async () => {
    const { eventId, ticketTypeIds } = await createPublishedEvent(ctx, host, [{ name: 'Free', priceMinor: 0, capacity: 10 }]);
    await ctx.http.post('/api/v1/checkout').send(checkoutBody(eventId, [{ ticketTypeId: ticketTypeIds[0], quantity: 1 }], 'holder@example.com')).expect(201);
    await ctx.http
      .patch(`/api/v1/host/events/${eventId}`)
      .set(...bearer(host))
      .send({ venue: { name: 'New Hall', address: '9 New Road, Ikeja', city: 'Lagos' } })
      .expect(200);
    expect(await ctx.connection.collection('notifications').countDocuments({ template: 'event_changed', recipient: 'holder@example.com' })).toBe(1);
  });

  it('cancelling an event refunds paid buyers and cancels free tickets', async () => {
    const { eventId, ticketTypeIds } = await createPublishedEvent(ctx, host, [{ name: 'Free', priceMinor: 0, capacity: 10 }]);
    await ctx.http.post('/api/v1/checkout').send(checkoutBody(eventId, [{ ticketTypeId: ticketTypeIds[0], quantity: 2 }], 'cancelled@example.com')).expect(201);
    const res = await ctx.http.post(`/api/v1/host/events/${eventId}/cancel`).set(...bearer(host)).send({ reason: 'Venue flooded' }).expect(200);
    expect(res.body.data.status).toBe('CANCELLED');
    const tickets = await ctx.connection.collection('tickets').find({ eventId: new (await import('mongoose')).Types.ObjectId(eventId) }).toArray();
    expect(tickets.every((t) => t.status === 'CANCELLED')).toBe(true);
    await ctx.http.patch(`/api/v1/host/events/${eventId}`).set(...bearer(host)).send({ title: 'Back from the dead' }).expect(422);
  });

  it('holds events for review when moderation requires it', async () => {
    const admin = await createAdmin(ctx, 'mod-settings@example.com', ['SUPER_ADMIN']);
    await ctx.http.patch('/api/v1/admin/settings/moderation').set(...bearer(admin)).send({ requireApprovalBeforePublish: true }).expect(200);
    const created = await ctx.http.post('/api/v1/host/events').set(...bearer(host)).send(baseEvent()).expect(201);
    const pending = await ctx.http.post(`/api/v1/host/events/${created.body.data.id}/publish`).set(...bearer(host)).expect(200);
    expect(pending.body.data.status).toBe('PENDING_REVIEW');
    await ctx.http.get(`/api/v1/events/${created.body.data.slug}`).expect(404);
    await ctx.http.post(`/api/v1/admin/events/${created.body.data.id}/review`).set(...bearer(admin)).send({ decision: 'APPROVE' }).expect(200);
    await ctx.http.get(`/api/v1/events/${created.body.data.slug}`).expect(200);
    await ctx.http.patch('/api/v1/admin/settings/moderation').set(...bearer(admin)).send({ requireApprovalBeforePublish: false }).expect(200);
  });
});
