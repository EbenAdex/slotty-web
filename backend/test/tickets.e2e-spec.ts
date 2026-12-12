import { QueueName } from '../src/jobs/job-scheduler';
import { bearer, checkoutBody, createHost, createPublishedEvent, createTestApp, EventSetup, Session, signIn, TestContext } from './utils/test-app';

describe('Tickets, QR codes and check-in (integration)', () => {
  let ctx: TestContext;
  let host: Session;
  let otherHost: Session;
  let buyer: Session;
  let event: EventSetup;
  let otherEvent: EventSetup;
  let qrPayloads: string[];

  beforeAll(async () => {
    ctx = await createTestApp();
    host = await createHost(ctx, 'gate-host@example.com', '08030000003');
    otherHost = await createHost(ctx, 'other-host@example.com', '08030000004');
    event = await createPublishedEvent(ctx, host, [{ name: 'Free Entry', priceMinor: 0, capacity: 20 }]);
    otherEvent = await createPublishedEvent(ctx, otherHost, [{ name: 'Elsewhere', priceMinor: 0, capacity: 20 }]);
    buyer = await signIn(ctx, 'ticket-buyer@example.com');
    await ctx.http
      .post('/api/v1/checkout')
      .set(...bearer(buyer))
      .send(checkoutBody(event.eventId, [{ ticketTypeId: event.ticketTypeIds[0], quantity: 3 }], 'ticket-buyer@example.com'))
      .expect(201);
    const list = await ctx.http.get('/api/v1/tickets').set(...bearer(buyer)).expect(200);
    qrPayloads = [];
    for (const t of list.body.data as { id: string }[]) {
      const detail = await ctx.http.get(`/api/v1/tickets/${t.id}`).set(...bearer(buyer)).expect(200);
      qrPayloads.push(detail.body.data.qrPayload);
    }
  });
  afterAll(async () => {
    await ctx.close();
  });

  it('emails every ticket QR code with the order confirmation', async () => {
    await ctx.jobs.runPending(QueueName.Notifications);
    const mail = ctx.email.outbox.find((m) => m.to === 'ticket-buyer@example.com' && m.subject.startsWith('Your tickets'));
    expect(mail).toBeTruthy();
    expect(mail!.attachments).toHaveLength(3);
    const ids = qrPayloads.map((q) => q.split('.')[1]);
    for (const a of mail!.attachments!) {
      const id = a.contentId!.replace(/^qr-/, '');
      expect(ids).toContain(id);
      expect(mail!.html).toContain(`cid:${a.contentId}`);
      expect(Buffer.from(a.content, 'base64').subarray(1, 4).toString()).toBe('PNG');
    }
    // The QR secret is generated at send time, never stored with the notification.
    const stored = await ctx.connection.collection('notifications').findOne({ template: 'order_confirmed', recipient: 'ticket-buyer@example.com' });
    expect(JSON.stringify(stored!.variables)).not.toContain('SLT1.');
  });

  const scan = (who: Session, eventId: string, qrPayload: string) =>
    ctx.http.post(`/api/v1/check-in/events/${eventId}/scan`).set(...bearer(who)).send({ qrPayload });

  it('generates one ticket per admission with its own signed QR and no personal data in the QR', async () => {
    expect(qrPayloads).toHaveLength(3);
    expect(new Set(qrPayloads).size).toBe(3);
    for (const qr of qrPayloads) {
      expect(qr).toMatch(/^SLT1\.TKT-[2-9A-HJ-NP-Z]{12}\.[A-Za-z0-9_-]{32}$/);
      expect(qr).not.toContain('ticket-buyer');
    }
    const detail = await ctx.http.get('/api/v1/tickets').set(...bearer(buyer)).expect(200);
    expect(detail.body.meta.total).toBe(3);
    const pdf = await ctx.http.get(`/api/v1/tickets/${detail.body.data[0].id}/pdf`).set(...bearer(buyer)).expect(200);
    expect(pdf.headers['content-type']).toContain('application/pdf');
    const ics = await ctx.http.get(`/api/v1/tickets/${detail.body.data[0].id}/calendar.ics`).set(...bearer(buyer)).expect(200);
    expect(ics.text).toContain('BEGIN:VEVENT');
  });

  it("does not let other users see someone else's ticket", async () => {
    const stranger = await signIn(ctx, 'stranger@example.com');
    const id = qrPayloads[0].split('.')[1];
    await ctx.http.get(`/api/v1/tickets/${id}`).set(...bearer(stranger)).expect(404);
  });

  it('admits a valid ticket once and reports who scanned it on reuse', async () => {
    const first = await scan(host, event.eventId, qrPayloads[0]).expect(200);
    expect(first.body.data).toMatchObject({ result: 'VALID', stats: { checkedIn: 1, total: 3 } });
    const again = await scan(host, event.eventId, qrPayloads[0]).expect(200);
    expect(again.body.data.result).toBe('ALREADY_USED');
    expect(again.body.data.usedAt).toBeDefined();
    expect(again.body.data.usedBy).toBeDefined();
  });

  it('accepts exactly one of many simultaneous scans of the same ticket', async () => {
    const results = await Promise.all(Array.from({ length: 8 }, () => scan(host, event.eventId, qrPayloads[1])));
    const outcomes = results.map((r) => r.body.data.result);
    expect(outcomes.filter((r) => r === 'VALID')).toHaveLength(1);
    expect(outcomes.filter((r) => r === 'ALREADY_USED')).toHaveLength(7);
  });

  it('rejects tampered, guessed and wrong-event QR codes', async () => {
    const [prefix, id, sig] = qrPayloads[2].split('.');
    const tampered = `${prefix}.${id}.${sig.slice(0, -1)}${sig.endsWith('A') ? 'B' : 'A'}`;
    expect((await scan(host, event.eventId, tampered).expect(200)).body.data.result).toBe('INVALID');
    expect((await scan(host, event.eventId, 'SLT1.TKT-ABCDEFGHJKLM.' + 'x'.repeat(32)).expect(200)).body.data.result).toBe('INVALID');
    expect((await scan(host, event.eventId, 'garbage').expect(200)).body.data.result).toBe('INVALID');
    // The other host scanning at their own event: valid QR, wrong event.
    const wrong = await scan(otherHost, otherEvent.eventId, qrPayloads[2]).expect(200);
    expect(wrong.body.data.result).toBe('WRONG_EVENT');
    // And the ticket was NOT consumed by that wrong-event scan.
    expect((await scan(host, event.eventId, qrPayloads[2]).expect(200)).body.data.result).toBe('VALID');
  });

  it('only lets assigned gate staff scan, and only for their host', async () => {
    const staffEmail = 'gatekeeper@example.com';
    await ctx.http
      .post('/api/v1/host/gate-staff')
      .set(...bearer(host))
      .send({ identifier: staffEmail, label: 'Main gate', eventIds: [event.eventId] })
      .expect(201);
    const staff = await signIn(ctx, staffEmail);

    const assignments = await ctx.http.get('/api/v1/gate/assignments').set(...bearer(staff)).expect(200);
    expect(assignments.body.data.map((a: { eventId: string }) => a.eventId)).toEqual([event.eventId]);

    // Staff can scan this event...
    expect((await scan(staff, event.eventId, qrPayloads[0]).expect(200)).body.data.result).toBe('ALREADY_USED');
    // ...but not another host's event.
    await scan(staff, otherEvent.eventId, qrPayloads[0]).expect(403);
    // Another host cannot scan at this host's event.
    await scan(otherHost, event.eventId, qrPayloads[0]).expect(403);
    // Plain attendees have no scanner access.
    await scan(buyer, event.eventId, qrPayloads[0]).expect(403);
    // Gate staff cannot use host management endpoints.
    await ctx.http.get('/api/v1/host/events').set(...bearer(staff)).expect(403);

    const staffList = await ctx.http.get('/api/v1/host/gate-staff').set(...bearer(host)).expect(200);
    await ctx.http.delete(`/api/v1/host/gate-staff/${staffList.body.data[0].id}`).set(...bearer(host)).expect(200);
    await scan(staff, event.eventId, qrPayloads[0]).expect(403);
  });

  it('serves a hashed offline manifest and reconciles offline scans', async () => {
    const extra = await signIn(ctx, 'offline-buyer@example.com');
    await ctx.http
      .post('/api/v1/checkout')
      .set(...bearer(extra))
      .send(checkoutBody(event.eventId, [{ ticketTypeId: event.ticketTypeIds[0], quantity: 1 }], 'offline-buyer@example.com'))
      .expect(201);
    const list = await ctx.http.get('/api/v1/tickets').set(...bearer(extra)).expect(200);
    const qr = (await ctx.http.get(`/api/v1/tickets/${list.body.data[0].id}`).set(...bearer(extra)).expect(200)).body.data.qrPayload as string;

    const manifest = await ctx.http.get(`/api/v1/check-in/events/${event.eventId}/manifest`).set(...bearer(host)).expect(200);
    expect(manifest.body.data.tickets.length).toBeGreaterThanOrEqual(4);
    expect(JSON.stringify(manifest.body.data)).not.toContain(qr);
    expect(JSON.stringify(manifest.body.data)).not.toContain('offline-buyer');

    const now = Date.now();
    const sync = await ctx.http
      .post(`/api/v1/check-in/events/${event.eventId}/sync`)
      .set(...bearer(host))
      .send({ scans: [{ qrPayload: qr, scannedAt: new Date(now - 60_000).toISOString() }, { qrPayload: qr, scannedAt: new Date(now - 30_000).toISOString() }] })
      .expect(200);
    expect(sync.body.data.map((r: { result: string }) => r.result)).toEqual(['VALID', 'ALREADY_USED']);
    expect(sync.body.data[1].conflict).toBe(true);
  });
});
