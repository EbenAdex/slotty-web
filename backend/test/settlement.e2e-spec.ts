import { bearer, checkoutBody, createHost, createPublishedEvent, createTestApp, linkBankAccount, Session, signIn, TestContext } from './utils/test-app';

describe('Split settlement via Paystack subaccounts, and socials (integration)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  afterAll(async () => {
    await ctx.close();
  });

  async function draftEvent(host: Session, priceMinor: number): Promise<string> {
    const start = new Date(Date.now() + 7 * 86_400_000);
    const res = await ctx.http
      .post('/api/v1/host/events')
      .set(...bearer(host))
      .send({
        title: 'Split Night',
        description: 'An event created by the automated integration test suite.',
        category: 'music',
        isVirtual: false,
        venue: { name: 'Test Hall', address: '1 Test Street, Victoria Island', city: 'Lagos' },
        startAt: start.toISOString(),
        endAt: new Date(start.getTime() + 4 * 3600_000).toISOString(),
        ticketTypes: [{ name: 'Regular', priceMinor, capacity: 10, maxPerOrder: 10 }],
      })
      .expect(201);
    return res.body.data.id as string;
  }

  it('blocks publishing paid events until a bank account is linked; free events publish without one', async () => {
    const host = await createHost(ctx, 'nobank-host@example.com', '08030000011', { bank: false });
    const paid = await draftEvent(host, 500_000);
    const blocked = await ctx.http.post(`/api/v1/host/events/${paid}/publish`).set(...bearer(host)).expect(422);
    expect(blocked.body.error.code).toBe('PAYOUT_ACCOUNT_REQUIRED');

    const free = await draftEvent(host, 0);
    await ctx.http.post(`/api/v1/host/events/${free}/publish`).set(...bearer(host)).expect(200);
    // A live free event cannot gain a paid tier without a bank account either.
    const added = await ctx.http
      .post(`/api/v1/host/events/${free}/ticket-types`)
      .set(...bearer(host))
      .send({ name: 'VIP', priceMinor: 100_000, capacity: 5 })
      .expect(422);
    expect(added.body.error.code).toBe('PAYOUT_ACCOUNT_REQUIRED');

    await linkBankAccount(ctx, host);
    await ctx.http.post(`/api/v1/host/events/${paid}/publish`).set(...bearer(host)).expect(200);
  });

  it('links the first bank account immediately with a subaccount; changes need approval', async () => {
    const host = await createHost(ctx, 'link-host@example.com', '08030000012', { bank: false });

    ctx.payments.accountName = 'SOMEONE ELSE ENTIRELY';
    const mismatch = await ctx.http.post('/api/v1/hosts/me/bank-account').set(...bearer(host)).send({ bankCode: '058', accountNumber: '0123456789' }).expect(422);
    expect(mismatch.body.error.code).toBe('BANK_NAME_MISMATCH');
    ctx.payments.accountName = 'OBI ADAEZE CHIOMA';

    await ctx.http.post('/api/v1/hosts/me/verification').set(...bearer(host)).send({ legalName: 'Adaeze Chioma Obi' }).expect(201);
    const linked = await ctx.http.post('/api/v1/hosts/me/bank-account').set(...bearer(host)).send({ bankCode: '058', accountNumber: '0123456789' }).expect(201);
    expect(linked.body.data).toMatchObject({ status: 'LINKED', approvalId: null, accountName: 'OBI ADAEZE CHIOMA', nameMatches: true });
    expect(linked.body.data.subaccountCode).toMatch(/^ACCT_/);
    const created = ctx.payments.subaccounts.find((s) => s.code === linked.body.data.subaccountCode);
    expect(created).toMatchObject({ bankCode: '058', accountNumber: '0123456789' });

    const me = await ctx.http.get('/api/v1/hosts/me').set(...bearer(host)).expect(200);
    expect(me.body.data).toMatchObject({ subaccountCode: linked.body.data.subaccountCode, accountName: 'OBI ADAEZE CHIOMA' });

    const change = await ctx.http.post('/api/v1/hosts/me/bank-account').set(...bearer(host)).send({ bankCode: '058', accountNumber: '9876543210' }).expect(201);
    expect(change.body.data).toMatchObject({ status: 'PENDING', subaccountCode: null });
    expect(change.body.data.approvalId).toBeTruthy();
    // The existing subaccount stays in use until the change is approved.
    const after = await ctx.http.get('/api/v1/hosts/me').set(...bearer(host)).expect(200);
    expect(after.body.data.subaccountCode).toBe(linked.body.data.subaccountCode);
  });

  it('splits paid checkouts to the host subaccount and keeps them out of the payout pool', async () => {
    const host = await createHost(ctx, 'split-host@example.com', '08030000013');
    const me = await ctx.http.get('/api/v1/hosts/me').set(...bearer(host)).expect(200);
    const { eventId, ticketTypeIds } = await createPublishedEvent(ctx, host, [{ name: 'Regular', priceMinor: 500_000, capacity: 10 }]);

    const res = await ctx.http.post('/api/v1/checkout').send(checkoutBody(eventId, [{ ticketTypeId: ticketTypeIds[0], quantity: 1 }], 'split-buyer@example.com')).expect(201);
    const order = res.body.data.order;
    // ₦5,000 ticket: 2.5% (₦125) + ₦100 = ₦225 service fee; buyer pays ₦5,225.
    expect(order).toMatchObject({ subtotalMinor: 500_000, feeMinor: 22_500, totalMinor: 522_500 });

    const tx = ctx.payments.transactions.get(order.reference)!;
    expect(tx.split).toEqual({ subaccountCode: me.body.data.subaccountCode, transactionChargeMinor: 22_500 });

    // Buyer pays; webhook is late, so the return page's status poll verifies directly with Paystack.
    ctx.payments.markPaid(order.reference);
    const status = await ctx.http.get(`/api/v1/orders/${order.reference}/status`).expect(200);
    expect(status.body.data.status).toBe('PAID');

    const stored = await ctx.connection.collection('orders').findOne({ reference: order.reference });
    expect(stored).toMatchObject({ settlementMode: 'DIRECT_SPLIT_SETTLED', settlementSubaccountCode: me.body.data.subaccountCode });
    expect(await ctx.connection.collection('tickets').countDocuments({ orderId: stored!._id })).toBe(1);
    const payment = await ctx.connection.collection('payments').findOne({ reference: order.reference });
    expect(payment).toMatchObject({ status: 'SUCCEEDED', confirmedVia: 'VERIFY', subaccountCode: me.body.data.subaccountCode, transactionChargeMinor: 22_500 });

    const balance = await ctx.http.get('/api/v1/host/payouts/balance').set(...bearer(host)).expect(200);
    expect(balance.body.data).toMatchObject({ directSettledMinor: 500_000, totalEarnedMinor: 0, availableMinor: 0, pendingReleaseMinor: 0 });
  });

  it('settles to the platform balance for legacy hosts whose subaccount cannot be created', async () => {
    const host = await createHost(ctx, 'legacy-host@example.com', '08030000014');
    const { eventId, ticketTypeIds } = await createPublishedEvent(ctx, host, [{ name: 'Regular', priceMinor: 200_000, capacity: 10 }]);
    // Simulate an account linked before split settlement existed, with Paystack refusing the subaccount.
    await ctx.connection.collection('host_profiles').updateOne({ 'bankDetails.accountName': 'OBI ADAEZE CHIOMA', displayName: 'Host legacy-host@example.com' }, { $set: { 'bankDetails.subaccountCode': null } });
    const original = ctx.payments.createSubaccount.bind(ctx.payments);
    ctx.payments.createSubaccount = () => Promise.reject(new Error('Simulated provider outage'));
    try {
      const res = await ctx.http.post('/api/v1/checkout').send(checkoutBody(eventId, [{ ticketTypeId: ticketTypeIds[0], quantity: 1 }], 'legacy-buyer@example.com')).expect(201);
      const reference = res.body.data.order.reference as string;
      expect(ctx.payments.transactions.get(reference)!.split).toBeNull();
      ctx.payments.markPaid(reference);
      await ctx.http.get(`/api/v1/orders/${reference}/status`).expect(200);
      expect(await ctx.connection.collection('orders').findOne({ reference })).toMatchObject({ status: 'PAID', settlementMode: 'PLATFORM_BALANCE' });
      const balance = await ctx.http.get('/api/v1/host/payouts/balance').set(...bearer(host)).expect(200);
      expect(balance.body.data).toMatchObject({ directSettledMinor: 0, totalEarnedMinor: 200_000 });
    } finally {
      ctx.payments.createSubaccount = original;
    }
  });

  it('stores socials on users and hosts and shows host socials publicly', async () => {
    const user = await signIn(ctx, 'social-user@example.com');
    const bad = await ctx.http.patch('/api/v1/users/me').set(...bearer(user)).send({ socials: { instagram: 'not a handle!' } }).expect(400);
    expect(bad.body.error.code).toBe('VALIDATION_FAILED');
    const updated = await ctx.http
      .patch('/api/v1/users/me')
      .set(...bearer(user))
      .send({ socials: { instagram: '@ada.obi', twitter: 'https://x.com/ada_obi', website: 'https://ada.ng' } })
      .expect(200);
    expect(updated.body.data.socials).toEqual({ instagram: 'ada.obi', twitter: 'ada_obi', tiktok: null, website: 'https://ada.ng' });
    // Partial update: only the keys sent change; "" removes one.
    await ctx.http.patch('/api/v1/users/me').set(...bearer(user)).send({ socials: { twitter: '' } }).expect(200);
    const me = await ctx.http.get('/api/v1/users/me').set(...bearer(user)).expect(200);
    expect(me.body.data.socials).toEqual({ instagram: 'ada.obi', twitter: null, tiktok: null, website: 'https://ada.ng' });

    const host = await createHost(ctx, 'social-host@example.com', '08030000015');
    await ctx.http.patch('/api/v1/hosts/me').set(...bearer(host)).send({ socials: { tiktok: '@lagosjazz', website: 'https://lagosjazz.ng' } }).expect(200);
    await ctx.http.post('/api/v1/hosts/me/verification').set(...bearer(host)).send({ legalName: 'Adaeze Chioma Obi', socials: { instagram: 'https://instagram.com/lagosjazz/' } }).expect(201);
    const expected = { instagram: 'lagosjazz', twitter: null, tiktok: 'lagosjazz', website: 'https://lagosjazz.ng' };

    const hostMe = await ctx.http.get('/api/v1/hosts/me').set(...bearer(host)).expect(200);
    expect(hostMe.body.data.socials).toEqual(expected);
    const pub = await ctx.http.get(`/api/v1/hosts/${host.userId}/profile`).expect(200);
    expect(pub.body.data.socials).toEqual(expected);

    const { slug } = await createPublishedEvent(ctx, host, [{ name: 'Free', priceMinor: 0, capacity: 10 }]);
    const event = await ctx.http.get(`/api/v1/events/${slug}`).expect(200);
    expect(event.body.data.hostProfile).toMatchObject({ hostId: host.userId, isVerified: false, socials: expected });
  });

  it('accepts socials when onboarding as a host', async () => {
    const session = await signIn(ctx, 'onboard-social@example.com');
    await ctx.http.post('/api/v1/auth/contact/request').set(...bearer(session)).send({ kind: 'PHONE', value: '08030000016' }).expect(200);
    const sms = [...ctx.sms.outbox].reverse().find((m) => m.to === '+2348030000016')!;
    await ctx.http
      .post('/api/v1/auth/contact/confirm')
      .set(...bearer(session))
      .send({ kind: 'PHONE', value: '08030000016', code: /code is (\d{6})/.exec(sms.body)![1] })
      .expect(200);
    const res = await ctx.http
      .post('/api/v1/hosts/onboard')
      .set(...bearer(session))
      .send({ displayName: 'Onboard Social', socials: { twitter: '@onboard_social' } })
      .expect(201);
    expect(res.body.data.socials).toEqual({ instagram: null, twitter: 'onboard_social', tiktok: null, website: null });
  });
});
