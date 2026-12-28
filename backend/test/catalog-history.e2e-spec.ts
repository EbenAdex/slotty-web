import { Types } from 'mongoose';
import { bearer, checkoutBody, createHost, createPublishedEvent, createTestApp, Session, signIn, TestContext } from './utils/test-app';

describe('Past events, host directory and ticket history (integration)', () => {
  let ctx: TestContext;
  let host: Session;
  let hostId: string;
  let upcoming: { eventId: string; slug: string; ticketTypeIds: string[] };
  let ended: { eventId: string; slug: string; ticketTypeIds: string[] };
  let cancelled: { eventId: string; slug: string; ticketTypeIds: string[] };
  let unmarked: { eventId: string; slug: string; ticketTypeIds: string[] };
  let buyer: Session;

  const events = () => ctx.connection.collection('events');
  const id = (v: string) => new Types.ObjectId(v);

  beforeAll(async () => {
    ctx = await createTestApp();
    host = await createHost(ctx, 'history-host@example.com', '08030000041');
    await ctx.http.patch('/api/v1/hosts/me').set(...bearer(host)).send({ displayName: 'Afrobeat Collective', organisationName: 'Eko Sounds Ltd' }).expect(200);
    hostId = host.userId;
    const free = [{ name: 'Free', priceMinor: 0, capacity: 20 }];
    upcoming = await createPublishedEvent(ctx, host, free, { title: 'Sunset Jazz Upcoming' });
    ended = await createPublishedEvent(ctx, host, free, { title: 'Harbour Party Ended' });
    cancelled = await createPublishedEvent(ctx, host, free, { title: 'Rooftop Gig Cancelled' });
    unmarked = await createPublishedEvent(ctx, host, free, { title: 'Late Night Unmarked' });

    // Tickets bought while the events were still on.
    buyer = await signIn(ctx, 'history-buyer@example.com');
    for (const e of [upcoming, ended, cancelled]) {
      await ctx.http.post('/api/v1/checkout').set(...bearer(buyer)).send(checkoutBody(e.eventId, [{ ticketTypeId: e.ticketTypeIds[0], quantity: 1 }], 'history-buyer@example.com')).expect(201);
    }
    await ctx.http.post('/api/v1/checkout').set(...bearer(buyer)).send(checkoutBody(ended.eventId, [{ ticketTypeId: ended.ticketTypeIds[0], quantity: 1 }], 'history-buyer@example.com')).expect(201);

    const past = (daysAgo: number) => {
      const endAt = new Date(Date.now() - daysAgo * 86_400_000);
      return { startAt: new Date(endAt.getTime() - 4 * 3600_000), endAt };
    };
    await events().updateOne({ _id: id(ended.eventId) }, { $set: { ...past(3), status: 'ENDED' } });
    await events().updateOne({ _id: id(cancelled.eventId) }, { $set: { status: 'CANCELLED' } });
    // Over, but the maintenance job has not marked it ENDED yet.
    await events().updateOne({ _id: id(unmarked.eventId) }, { $set: past(1) });
    // One ticket of the ended event was scanned at the gate.
    const endedTicket = await ctx.connection.collection('tickets').findOne({ eventId: id(ended.eventId) });
    await ctx.connection.collection('tickets').updateOne({ _id: endedTicket!._id }, { $set: { status: 'USED', usedAt: new Date() } });
  });
  afterAll(async () => {
    await ctx.close();
  });

  const titles = (body: { data: { title: string }[] }) => body.data.map((e) => e.title);

  it('lists upcoming events by default and past or all events on request', async () => {
    const def = await ctx.http.get('/api/v1/events').query({ hostId }).expect(200);
    expect(titles(def.body)).toEqual(['Sunset Jazz Upcoming']);

    const past = await ctx.http.get('/api/v1/events').query({ hostId, when: 'past' }).expect(200);
    expect(titles(past.body).sort()).toEqual(['Harbour Party Ended', 'Late Night Unmarked', 'Rooftop Gig Cancelled']);
    // Reported as ENDED even before the maintenance job marks it.
    expect(past.body.data.find((e: { title: string }) => e.title === 'Late Night Unmarked').status).toBe('ENDED');

    const all = await ctx.http.get('/api/v1/events').query({ hostId, includePast: true }).expect(200);
    expect(all.body.data).toHaveLength(4);

    const endedOnly = await ctx.http.get('/api/v1/events').query({ hostId, status: 'COMPLETED' }).expect(200);
    expect(titles(endedOnly.body).sort()).toEqual(['Harbour Party Ended', 'Late Night Unmarked']);
    const cancelledOnly = await ctx.http.get('/api/v1/events').query({ hostId, status: 'CANCELLED' }).expect(200);
    expect(titles(cancelledOnly.body)).toEqual(['Rooftop Gig Cancelled']);

    // A date range entirely in the past switches to all events.
    const range = await ctx.http.get('/api/v1/events').query({ hostId, from: new Date(Date.now() - 10 * 86_400_000).toISOString(), to: new Date().toISOString() }).expect(200);
    expect(titles(range.body).sort()).toEqual(['Harbour Party Ended', 'Late Night Unmarked']);

    await ctx.http.get('/api/v1/events').query({ status: 'DRAFT' }).expect(400);
  });

  it('never shows drafts or suspended events, past or present', async () => {
    const draft = await ctx.http
      .post('/api/v1/host/events')
      .set(...bearer(host))
      .send({
        title: 'Secret Draft Show',
        description: 'An event created by the automated integration test suite.',
        category: 'music',
        isVirtual: false,
        venue: { name: 'Test Hall', address: '1 Test Street', city: 'Lagos' },
        startAt: new Date(Date.now() + 3 * 86_400_000).toISOString(),
        endAt: new Date(Date.now() + 3 * 86_400_000 + 3600_000).toISOString(),
        ticketTypes: [{ name: 'Free', priceMinor: 0, capacity: 5 }],
      })
      .expect(201);
    const suspended = await createPublishedEvent(ctx, host, [{ name: 'Free', priceMinor: 0, capacity: 5 }], { title: 'Suspended Show' });
    await events().updateOne({ _id: id(suspended.eventId) }, { $set: { status: 'SUSPENDED' } });
    // A draft whose dates are in the past must not leak into "past" either.
    await events().updateOne({ _id: id(draft.body.data.id) }, { $set: { startAt: new Date(Date.now() - 2 * 86_400_000), endAt: new Date(Date.now() - 86_400_000) } });
    for (const when of ['upcoming', 'past', 'all']) {
      const res = await ctx.http.get('/api/v1/events').query({ hostId, when }).expect(200);
      expect(titles(res.body)).not.toContain('Secret Draft Show');
      expect(titles(res.body)).not.toContain('Suspended Show');
    }
    await ctx.http.get(`/api/v1/events/${draft.body.data.slug}`).expect(404);
    await ctx.http.get(`/api/v1/events/${suspended.slug}`).expect(404);
  });

  it('searches events by host display or organisation name', async () => {
    const byName = await ctx.http.get('/api/v1/events').query({ q: 'Afrobeat', when: 'all' }).expect(200);
    expect(byName.body.data).toHaveLength(4);
    const byOrg = await ctx.http.get('/api/v1/events').query({ q: 'eko sounds' }).expect(200);
    expect(titles(byOrg.body)).toEqual(['Sunset Jazz Upcoming']);
    const byTitle = await ctx.http.get('/api/v1/events').query({ q: 'Harbour', when: 'past' }).expect(200);
    expect(titles(byTitle.body)).toEqual(['Harbour Party Ended']);
  });

  it('keeps ended and cancelled event pages viewable, with purchases blocked', async () => {
    const endedPage = await ctx.http.get(`/api/v1/events/${ended.slug}`).expect(200);
    expect(endedPage.body.data).toMatchObject({ status: 'ENDED', isPast: true, salesOpen: false });
    const cancelledPage = await ctx.http.get(`/api/v1/events/${cancelled.slug}`).expect(200);
    expect(cancelledPage.body.data).toMatchObject({ status: 'CANCELLED', isPast: true, salesOpen: false });
    const unmarkedPage = await ctx.http.get(`/api/v1/events/${unmarked.slug}`).expect(200);
    expect(unmarkedPage.body.data).toMatchObject({ status: 'ENDED', salesOpen: false });
    const live = await ctx.http.get(`/api/v1/events/${upcoming.slug}`).expect(200);
    expect(live.body.data).toMatchObject({ status: 'PUBLISHED', isPast: false, salesOpen: true });

    for (const e of [ended, cancelled, unmarked]) {
      const res = await ctx.http.post('/api/v1/checkout').send(checkoutBody(e.eventId, [{ ticketTypeId: e.ticketTypeIds[0], quantity: 1 }], 'late@example.com')).expect(422);
      expect(res.body.error.code).toBe('EVENT_NOT_SELLABLE');
    }
  });

  it('returns upcoming and past events on the host profile', async () => {
    const res = await ctx.http.get(`/api/v1/hosts/${hostId}/profile`).expect(200);
    expect(res.body.data).toMatchObject({ hostId, displayName: 'Afrobeat Collective', organisationName: 'Eko Sounds Ltd', eventsHostedCount: 3 });
    expect(titles({ data: res.body.data.upcomingEvents })).toEqual(['Sunset Jazz Upcoming']);
    expect(titles({ data: res.body.data.pastEvents })).toHaveLength(3);
    expect(res.body.data.pastEvents[0]).toEqual(expect.objectContaining({ id: expect.any(String), slug: expect.any(String), startAt: expect.any(String), endAt: expect.any(String), status: expect.any(String), minPriceMinor: 0 }));
    await ctx.http.get(`/api/v1/hosts/${new Types.ObjectId().toHexString()}/profile`).expect(404);
    // The profile record id (`id` in admin responses) works too.
    const profileDoc = await ctx.connection.collection('host_profiles').findOne({ userId: id(hostId) });
    const byProfileId = await ctx.http.get(`/api/v1/hosts/${String(profileDoc!._id)}/profile`).expect(200);
    expect(byProfileId.body.data).toMatchObject({ hostId, eventsHostedCount: 3 });
  });

  it('searches hosts publicly by name, without suspended hosts', async () => {
    const res = await ctx.http.get('/api/v1/hosts').query({ q: 'afrobeat' }).expect(200);
    expect(res.body.data).toEqual([expect.objectContaining({ hostId, displayName: 'Afrobeat Collective', organisationName: 'Eko Sounds Ltd', isVerified: false, eventsHostedCount: 3 })]);
    expect(res.body.meta).toMatchObject({ total: 1 });
    expect((await ctx.http.get('/api/v1/hosts').query({ q: 'eko' }).expect(200)).body.data).toHaveLength(1);
    expect((await ctx.http.get('/api/v1/hosts').query({ q: 'a.*' }).expect(200)).body.data).toHaveLength(0); // regex is escaped

    await ctx.connection.collection('host_profiles').updateOne({ userId: id(hostId) }, { $set: { suspendedAt: new Date() } });
    try {
      expect((await ctx.http.get('/api/v1/hosts').query({ q: 'afrobeat' }).expect(200)).body.data).toHaveLength(0);
      await ctx.http.get(`/api/v1/hosts/${hostId}/profile`).expect(404);
    } finally {
      await ctx.connection.collection('host_profiles').updateOne({ userId: id(hostId) }, { $set: { suspendedAt: null } });
    }
  });

  it('keeps past tickets, telling attended apart from had-a-ticket', async () => {
    const all = await ctx.http.get('/api/v1/tickets').query({ limit: 50 }).set(...bearer(buyer)).expect(200);
    expect(all.body.meta.total).toBe(4);
    const row = (title: string, status: string) => all.body.data.find((t: { eventTitle: string; displayStatus: string }) => t.eventTitle === title && t.displayStatus === status);
    expect(row('Sunset Jazz Upcoming', 'UPCOMING')).toMatchObject({ attended: false, status: 'VALID', eventStatus: 'PUBLISHED' });
    expect(row('Harbour Party Ended', 'CHECKED_IN')).toMatchObject({ attended: true, status: 'USED', eventStatus: 'ENDED' });
    expect(row('Harbour Party Ended', 'EXPIRED')).toMatchObject({ attended: false, status: 'VALID' });
    expect(row('Rooftop Gig Cancelled', 'EVENT_CANCELLED')).toMatchObject({ eventStatus: 'CANCELLED' });
    expect(all.body.data[0]).toEqual(
      expect.objectContaining({
        eventSlug: expect.any(String),
        startAt: expect.any(String),
        endAt: expect.any(String),
        host: { hostId, displayName: 'Afrobeat Collective', organisationName: 'Eko Sounds Ltd' },
      }),
    );

    const past = await ctx.http.get('/api/v1/tickets').query({ past: true }).set(...bearer(buyer)).expect(200);
    expect(past.body.meta.total).toBe(3);
    const upcomingOnly = await ctx.http.get('/api/v1/tickets').query({ upcoming: true }).set(...bearer(buyer)).expect(200);
    expect(upcomingOnly.body.meta.total).toBe(1);

    const detail = await ctx.http.get(`/api/v1/tickets/${row('Harbour Party Ended', 'EXPIRED').id}`).set(...bearer(buyer)).expect(200);
    expect(detail.body.data).toMatchObject({ displayStatus: 'EXPIRED', eventTitle: 'Harbour Party Ended' });
  });
});
