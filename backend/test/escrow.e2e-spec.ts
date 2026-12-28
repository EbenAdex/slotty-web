import { Types } from 'mongoose';
import { grossUpPaystackFeeMinor } from '../src/common/utils/money.util';
import { QueueName } from '../src/jobs/job-scheduler';
import { bearer, checkoutBody, createAdmin, createHost, createPublishedEvent, createTestApp, linkBankAccount, Session, signIn, TestContext } from './utils/test-app';

describe('Escrow payments, fees, refunds, payouts and socials (integration)', () => {
  let ctx: TestContext;
  let finance: Session;
  let finance2: Session;

  beforeAll(async () => {
    ctx = await createTestApp();
    finance = await createAdmin(ctx, 'escrow-finance@slotty.test', ['FINANCE']);
    finance2 = await createAdmin(ctx, 'escrow-finance2@slotty.test', ['FINANCE']);
  });
  afterAll(async () => {
    await ctx.close();
  });

  async function draftEvent(host: Session, priceMinor: number, extra: Record<string, unknown> = {}): Promise<string> {
    const start = new Date(Date.now() + 7 * 86_400_000);
    const res = await ctx.http
      .post('/api/v1/host/events')
      .set(...bearer(host))
      .send({
        title: 'Escrow Night',
        description: 'An event created by the automated integration test suite.',
        category: 'music',
        isVirtual: false,
        venue: { name: 'Test Hall', address: '1 Test Street, Victoria Island', city: 'Lagos' },
        startAt: start.toISOString(),
        endAt: new Date(start.getTime() + 4 * 3600_000).toISOString(),
        ticketTypes: [{ name: 'Regular', priceMinor, capacity: 10, maxPerOrder: 10 }],
        ...extra,
      })
      .expect(201);
    return res.body.data.id as string;
  }

  async function buyAndPay(eventId: string, ticketTypeId: string, email: string, quantity = 1) {
    const buyer = await signIn(ctx, email);
    const res = await ctx.http.post('/api/v1/checkout').set(...bearer(buyer)).send(checkoutBody(eventId, [{ ticketTypeId, quantity }], email)).expect(201);
    const order = res.body.data.order as { reference: string; totalMinor: number; feeMinor: number; subtotalMinor: number };
    ctx.payments.markPaid(order.reference);
    await ctx.http.get(`/api/v1/orders/${order.reference}/status`).expect(200);
    return { buyer, order };
  }

  /** Moves an event into the past so its escrow is released (end + 24 h hold). */
  async function endEvent(eventId: string, hoursAgo = 25) {
    const endAt = new Date(Date.now() - hoursAgo * 3600_000);
    await ctx.connection.collection('events').updateOne({ _id: new Types.ObjectId(eventId) }, { $set: { startAt: new Date(endAt.getTime() - 4 * 3600_000), endAt, status: 'ENDED' } });
  }

  it('blocks publishing paid events until a payout bank account is linked; free events publish without one', async () => {
    const host = await createHost(ctx, 'nobank-host@example.com', '08030000011', { bank: false });
    const paid = await draftEvent(host, 500_000);
    const blocked = await ctx.http.post(`/api/v1/host/events/${paid}/publish`).set(...bearer(host)).expect(422);
    expect(blocked.body.error.code).toBe('PAYOUT_ACCOUNT_REQUIRED');

    const free = await draftEvent(host, 0);
    await ctx.http.post(`/api/v1/host/events/${free}/publish`).set(...bearer(host)).expect(200);
    const added = await ctx.http.post(`/api/v1/host/events/${free}/ticket-types`).set(...bearer(host)).send({ name: 'VIP', priceMinor: 100_000, capacity: 5 }).expect(422);
    expect(added.body.error.code).toBe('PAYOUT_ACCOUNT_REQUIRED');

    await linkBankAccount(ctx, host);
    await ctx.http.post(`/api/v1/host/events/${paid}/publish`).set(...bearer(host)).expect(200);
  });

  it('links one payout account per host as a Paystack transfer recipient; changes need approval', async () => {
    const host = await createHost(ctx, 'link-host@example.com', '08030000012', { bank: false });
    ctx.payments.accountName = 'SOMEONE ELSE ENTIRELY';
    const mismatch = await ctx.http.post('/api/v1/hosts/me/bank-account').set(...bearer(host)).send({ bankCode: '058', accountNumber: '0123456789' }).expect(422);
    expect(mismatch.body.error.code).toBe('BANK_NAME_MISMATCH');
    ctx.payments.accountName = 'OBI ADAEZE CHIOMA';

    await ctx.http.post('/api/v1/hosts/me/verification').set(...bearer(host)).send({ legalName: 'Adaeze Chioma Obi' }).expect(201);
    const linked = await ctx.http.post('/api/v1/hosts/me/bank-account').set(...bearer(host)).send({ bankCode: '058', accountNumber: '0123456789' }).expect(201);
    expect(linked.body.data).toMatchObject({ status: 'LINKED', approvalId: null, accountName: 'OBI ADAEZE CHIOMA', nameMatches: true });
    expect(linked.body.data.recipientCode).toMatch(/^RCP_/);
    expect(ctx.payments.recipients.find((r) => r.code === linked.body.data.recipientCode)).toMatchObject({ bankCode: '058', accountNumber: '0123456789', name: 'OBI ADAEZE CHIOMA' });

    const me = await ctx.http.get('/api/v1/hosts/me').set(...bearer(host)).expect(200);
    expect(me.body.data).toMatchObject({ recipientCode: linked.body.data.recipientCode, accountName: 'OBI ADAEZE CHIOMA' });

    const change = await ctx.http.post('/api/v1/hosts/me/bank-account').set(...bearer(host)).send({ bankCode: '058', accountNumber: '9876543210' }).expect(201);
    expect(change.body.data).toMatchObject({ status: 'PENDING', recipientCode: null });
  });

  it('takes 5% from the host, the buyer pays the Paystack fee on top, holds the rest per event and pays out after the event', async () => {
    const host = await createHost(ctx, 'escrow-host@example.com', '08030000013');
    const { eventId, ticketTypeIds } = await createPublishedEvent(ctx, host, [{ name: 'Regular', priceMinor: 500_000, capacity: 10 }]);
    const { order } = await buyAndPay(eventId, ticketTypeIds[0], 'escrow-buyer@example.com');
    // ₦5,000 ticket: buyer pays ₦5,177.66 (Paystack's 1.5% + ₦100 grossed up); Slotty 5% (₦250) from the host.
    expect(order).toMatchObject({ subtotalMinor: 500_000, feeMinor: 25_000, processingFeeMinor: 17_766, totalMinor: 517_766, feeBearer: 'HOST' });
    const paystackFee = 17_766; // Math.round(517_766 * 1.5%) + ₦100: fully covered by the buyer
    const hostNet = 475_000;

    const admin = await ctx.http.get('/api/v1/admin/orders').query({ search: order.reference }).set(...bearer(finance)).expect(200);
    expect(admin.body.data[0]).toMatchObject({
      ticketSubtotalMinor: 500_000,
      slottyFeeMinor: 25_000,
      processingFeeMinor: 17_766,
      paystackFeeMinor: paystackFee,
      grossChargedMinor: 517_766,
      hostNetAllocationMinor: hostNet,
      settlementMode: 'ESCROW',
      status: 'PAID',
    });

    // Held until the event is over.
    const held = await ctx.http.get('/api/v1/host/payouts/balance').set(...bearer(host)).expect(200);
    expect(held.body.data).toMatchObject({ availableMinor: 0, pendingReleaseMinor: hostNet });
    expect(held.body.data.events[0]).toMatchObject({ eventId, escrowBalanceMinor: hostNet, state: 'HELD' });
    await ctx.http.post('/api/v1/host/payouts').set(...bearer(host)).send({ amountMinor: hostNet }).expect(422);

    await endEvent(eventId);
    const released = await ctx.http.get('/api/v1/host/payouts/balance').set(...bearer(host)).expect(200);
    expect(released.body.data).toMatchObject({ availableMinor: hostNet });
    expect(released.body.data.events[0]).toMatchObject({ state: 'RELEASED' });

    const requested = await ctx.http.post('/api/v1/host/payouts').set(...bearer(host)).send({ amountMinor: hostNet }).expect(201);
    await ctx.http.post(`/api/v1/admin/payouts/${requested.body.data.id}/approve`).set(...bearer(finance)).send({ note: 'Event held' }).expect(200);
    await ctx.jobs.runPending(QueueName.Payouts);
    const recipient = (await ctx.http.get('/api/v1/hosts/me').set(...bearer(host)).expect(200)).body.data.recipientCode;
    expect(ctx.payments.transfers.find((t) => t.reference === requested.body.data.reference)).toMatchObject({ amountMinor: hostNet, recipientCode: recipient });
  });

  it('uses an estimate of the Paystack fee only when verification does not report it', async () => {
    const host = await createHost(ctx, 'estimate-host@example.com', '08030000014');
    const { eventId, ticketTypeIds } = await createPublishedEvent(ctx, host, [{ name: 'Cheap', priceMinor: 100_000, capacity: 10 }]);
    ctx.payments.reportFees = false;
    try {
      const { order } = await buyAndPay(eventId, ticketTypeIds[0], 'estimate-buyer@example.com');
      const stored = await ctx.connection.collection('orders').findOne({ reference: order.reference });
      // Under ₦2,500 so the ₦100 is waived; the estimate equals what the buyer paid on top, so the host gets 95%.
      expect(stored).toMatchObject({ paystackFeeMinor: grossUpPaystackFeeMinor(100_000), hostNetMinor: 95_000 });
    } finally {
      ctx.payments.reportFees = true;
    }
  });

  it('refunds the ticket price from the host (Slotty waives its 5%) only after the admin confirms with the host, and only inside the refund window', async () => {
    const host = await createHost(ctx, 'refund-host@example.com', '08030000025');
    const { eventId, ticketTypeIds } = await createPublishedEvent(ctx, host, [{ name: 'Regular', priceMinor: 500_000, capacity: 10 }], {
      refundPolicy: { type: 'REFUNDABLE', refundCutoffHours: 24 },
    });
    const detail = await ctx.http.get(`/api/v1/events/${eventId}`).expect(200);
    expect(detail.body.data.refundPolicy).toMatchObject({ type: 'FULL_REFUND', refundable: true, refundCutoffHours: 24 });
    expect(detail.body.data.refundPolicy.summary).toContain('non-refundable');

    await buyAndPay(eventId, ticketTypeIds[0], 'refund-other@example.com'); // other sales keep the host's escrow above the refund
    const { buyer, order } = await buyAndPay(eventId, ticketTypeIds[0], 'refund-buyer@example.com');
    const stored = await ctx.connection.collection('orders').findOne({ reference: order.reference });
    expect(stored!.hostNetMinor).toBe(475_000);
    const faceValue = 500_000;

    await ctx.http.post(`/api/v1/orders/${order.reference}/refund-requests`).set(...bearer(buyer)).send({}).expect(400); // reason required
    const requested = await ctx.http.post(`/api/v1/orders/${order.reference}/refund-requests`).set(...bearer(buyer)).send({ reason: 'I am travelling' }).expect(201);
    // The buyer gets the ticket price back; the host repays exactly its allocation (Slotty waives its 5%; Paystack's fee is kept).
    expect(requested.body.data).toMatchObject({ amountMinor: faceValue, hostDeductionMinor: 475_000 });

    const id = requested.body.data.id as string;
    await ctx.http.post(`/api/v1/admin/refunds/${id}/decision`).set(...bearer(finance)).send({ decision: 'APPROVE' }).expect(422);
    const approved = await ctx.http
      .post(`/api/v1/admin/refunds/${id}/decision`)
      .set(...bearer(finance))
      .send({ decision: 'APPROVE', hostVerified: true, hostVerificationNote: 'Host agreed by phone' })
      .expect(200);
    expect(approved.body.data).toMatchObject({ hostVerified: true, hostVerificationNote: 'Host agreed by phone' });
    await ctx.jobs.runPending(QueueName.Refunds);
    expect(ctx.payments.refunds.find((r) => r.transactionReference === order.reference)!.amountMinor).toBe(faceValue);

    const after = await ctx.connection.collection('orders').findOne({ reference: order.reference });
    expect(after).toMatchObject({ status: 'REFUNDED', refundedMinor: faceValue, hostRefundedMinor: 475_000 });
    expect(await ctx.connection.collection('tickets').countDocuments({ orderId: after!._id, status: 'VALID' })).toBe(0);
    const balance = await ctx.http.get('/api/v1/host/payouts/balance').set(...bearer(host)).expect(200);
    expect(balance.body.data.events.find((e: { eventId: string }) => e.eventId === eventId).escrowBalanceMinor).toBe(475_000);

    // Window: closes 24 h before the start.
    await ctx.connection.collection('events').updateOne({ _id: new Types.ObjectId(eventId) }, { $set: { startAt: new Date(Date.now() + 12 * 3600_000), endAt: new Date(Date.now() + 16 * 3600_000) } });
    const late = await buyAndPay(eventId, ticketTypeIds[0], 'late-buyer@example.com');
    const closed = await ctx.http.post(`/api/v1/orders/${late.order.reference}/refund-requests`).set(...bearer(late.buyer)).send({ reason: 'Changed plans' }).expect(422);
    expect(closed.body.error.code).toBe('REFUND_NOT_ALLOWED');
  });

  it('rejects refund requests on NON_REFUNDABLE events', async () => {
    const host = await createHost(ctx, 'strict-host@example.com', '08030000026');
    const { eventId, ticketTypeIds } = await createPublishedEvent(ctx, host, [{ name: 'Regular', priceMinor: 200_000, capacity: 10 }], { refundPolicy: { type: 'NON_REFUNDABLE' } });
    const { buyer, order } = await buyAndPay(eventId, ticketTypeIds[0], 'strict-buyer@example.com');
    const res = await ctx.http.post(`/api/v1/orders/${order.reference}/refund-requests`).set(...bearer(buyer)).send({ reason: 'Please' }).expect(422);
    expect(res.body.error.code).toBe('REFUND_NOT_ALLOWED');
  });

  it('refuses to approve a payout that refunds have since made uncovered', async () => {
    const host = await createHost(ctx, 'recheck-host@example.com', '08030000027');
    const { eventId, ticketTypeIds } = await createPublishedEvent(ctx, host, [{ name: 'Regular', priceMinor: 300_000, capacity: 10 }]);
    const { order } = await buyAndPay(eventId, ticketTypeIds[0], 'recheck-buyer@example.com');
    await endEvent(eventId);
    const available = (await ctx.http.get('/api/v1/host/payouts/balance').set(...bearer(host)).expect(200)).body.data.availableMinor as number;
    const payout = await ctx.http.post('/api/v1/host/payouts').set(...bearer(host)).send({ amountMinor: available }).expect(201);
    // A charge-back after the request takes the escrow away.
    await ctx.connection.collection('orders').updateOne({ reference: order.reference }, { $inc: { hostRefundedMinor: available } });
    const res = await ctx.http.post(`/api/v1/admin/payouts/${payout.body.data.id}/approve`).set(...bearer(finance2)).send({}).expect(409);
    expect(res.body.error.code).toBe('INSUFFICIENT_BALANCE');
  });

  it('lets the host confirm a refund in the app; covered refunds are then approved automatically', async () => {
    const host = await createHost(ctx, 'confirm-host@example.com', '08030000033');
    const other = await createHost(ctx, 'confirm-other@example.com', '08030000034');
    const { eventId, ticketTypeIds } = await createPublishedEvent(ctx, host, [{ name: 'Regular', priceMinor: 300_000, capacity: 10 }], {
      refundPolicy: { type: 'REFUNDABLE', refundCutoffHours: 24 },
    });
    const { buyer, order } = await buyAndPay(eventId, ticketTypeIds[0], 'confirm-buyer@example.com');
    const requested = await ctx.http.post(`/api/v1/orders/${order.reference}/refund-requests`).set(...bearer(buyer)).send({ reason: 'Sick' }).expect(201);
    const id = requested.body.data.id as string;

    const queue = await ctx.http.get('/api/v1/host/refunds').query({ status: 'REQUESTED' }).set(...bearer(host)).expect(200);
    expect(queue.body.data.map((r: { id: string }) => r.id)).toContain(id);
    await ctx.http.post(`/api/v1/host/refunds/${id}/confirm`).set(...bearer(other)).send({}).expect(404); // not their event
    const confirmed = await ctx.http.post(`/api/v1/host/refunds/${id}/confirm`).set(...bearer(host)).send({ note: 'Fine by me' }).expect(200);
    expect(confirmed.body.data).toMatchObject({ status: 'APPROVED', hostVerified: true });
    await ctx.jobs.runPending(QueueName.Refunds);
    expect(ctx.payments.refunds.find((r) => r.transactionReference === order.reference)!.amountMinor).toBe(300_000);
  });

  describe('instant settlement', () => {
    async function instantHost(email: string, phone: string): Promise<Session> {
      const host = await createHost(ctx, email, phone);
      const superAdmin = await createAdmin(ctx, `sa-${email}`, ['SUPER_ADMIN']);
      // Off by default (Mode 1 / escrow for everyone): the platform switch must be on.
      await ctx.http.patch('/api/v1/admin/settings/payouts').set(...bearer(superAdmin)).send({ instantSettlementEnabled: true }).expect(200);
      // Only verified hosts qualify.
      const refused = await ctx.http.patch(`/api/v1/admin/hosts/${host.userId}/limits`).set(...bearer(superAdmin)).send({ instantSettlement: true }).expect(403);
      expect(refused.body.error.code).toBe('HOST_NOT_VERIFIED');
      // Admin routes accept the profile record id (`id` in the admin list) as well as the user id.
      const listed = await ctx.http.get('/api/v1/admin/hosts').query({ q: `Host ${email}` }).set(...bearer(superAdmin)).expect(200);
      const row = listed.body.data.find((h: { userId: string }) => h.userId === host.userId);
      expect(row).toMatchObject({ hostId: host.userId });
      expect(row.id).not.toBe(host.userId);
      await ctx.http.post(`/api/v1/admin/hosts/${row.id}/verification`).set(...bearer(superAdmin)).send({ decision: 'APPROVE' }).expect(200);
      // ...with a track record: at least one completed event.
      const noRecord = await ctx.http.patch(`/api/v1/admin/hosts/${host.userId}/limits`).set(...bearer(superAdmin)).send({ instantSettlement: true }).expect(422);
      expect(noRecord.body.error).toMatchObject({ code: 'INSTANT_SETTLEMENT_NOT_ELIGIBLE' });
      const past = await createPublishedEvent(ctx, host, [{ name: 'Free', priceMinor: 0, capacity: 10 }]);
      await endEvent(past.eventId);
      const on = await ctx.http.patch(`/api/v1/admin/hosts/${host.userId}/limits`).set(...bearer(superAdmin)).send({ instantSettlement: true, note: 'Trusted organiser' }).expect(200);
      expect(on.body.data).toMatchObject({ instantSettlement: true });
      expect(on.body.data.bankDetails.subaccountCode).toMatch(/^ACCT_/);
      return host;
    }

    it('splits the payment at checkout: Slotty gets its fee, the host gets the rest straight to their bank', async () => {
      const host = await instantHost('instant-host@example.com', '08030000031');
      const { eventId, ticketTypeIds } = await createPublishedEvent(ctx, host, [{ name: 'Regular', priceMinor: 500_000, capacity: 10 }]);
      const { order } = await buyAndPay(eventId, ticketTypeIds[0], 'instant-buyer@example.com');
      const subaccount = (await ctx.http.get('/api/v1/hosts/me').set(...bearer(host)).expect(200)).body.data.bankDetails.subaccountCode;
      // Slotty's share = its 5% (₦250) + a 20% reserve of the host's ₦4,750 (₦950).
      expect(ctx.payments.transactions.get(order.reference)!.split).toEqual({ subaccountCode: subaccount, transactionChargeMinor: 25_000 + 95_000 });

      const stored = await ctx.connection.collection('orders').findOne({ reference: order.reference });
      expect(stored).toMatchObject({ status: 'PAID', settlementMode: 'INSTANT', hostNetMinor: 475_000, directSettledMinor: 380_000 });
      // 80% is already with the host; the 20% reserve is held until after the event.
      const balance = (await ctx.http.get('/api/v1/host/payouts/balance').set(...bearer(host)).expect(200)).body.data;
      expect(balance).toMatchObject({ totalEarnedMinor: 475_000, availableMinor: 0, pendingReleaseMinor: 95_000, directSettledMinor: 380_000, directDebtMinor: 0, owedMinor: 0 });
      await endEvent(eventId);
      expect((await ctx.http.get('/api/v1/host/payouts/balance').set(...bearer(host)).expect(200)).body.data.availableMinor).toBe(95_000);
    });

    it('never lets Slotty fund a refund silently; debts pause instant settlement until escrowed sales repay them', async () => {
      const host = await instantHost('instant-refund-host@example.com', '08030000032');
      const { eventId, ticketTypeIds } = await createPublishedEvent(ctx, host, [{ name: 'Regular', priceMinor: 500_000, capacity: 10 }], {
        refundPolicy: { type: 'REFUNDABLE', refundCutoffHours: 24 },
      });
      const { buyer, order } = await buyAndPay(eventId, ticketTypeIds[0], 'instant-refund-buyer@example.com');
      const requested = await ctx.http.post(`/api/v1/orders/${order.reference}/refund-requests`).set(...bearer(buyer)).send({ reason: 'Cannot make it' }).expect(201);
      const id = requested.body.data.id as string;
      // The reserve (₦950) does not cover the ₦4,750 the host owes back: approving would make Slotty pay.
      const blocked = await ctx.http
        .post(`/api/v1/admin/refunds/${id}/decision`)
        .set(...bearer(finance))
        .send({ decision: 'APPROVE', hostVerified: true, hostVerificationNote: 'Host agreed' })
        .expect(409);
      expect(blocked.body.error).toMatchObject({ code: 'HOST_FUNDS_REQUIRED', details: { shortfallMinor: 380_000 } });
      expect(ctx.payments.refunds.find((r) => r.transactionReference === order.reference)).toBeUndefined();

      // Explicit override: Slotty pays now, the host owes it.
      await ctx.http
        .post(`/api/v1/admin/refunds/${id}/decision`)
        .set(...bearer(finance))
        .send({ decision: 'APPROVE', hostVerified: true, hostVerificationNote: 'Host agreed', coverShortfall: true })
        .expect(200);
      await ctx.jobs.runPending(QueueName.Refunds);
      const owing = (await ctx.http.get('/api/v1/host/payouts/balance').set(...bearer(host)).expect(200)).body.data;
      expect(owing).toMatchObject({ directDebtMinor: 380_000, owedMinor: 380_000, availableMinor: 0 });

      // While the host owes Slotty, new sales are escrowed (no split) and repay the debt.
      const next = await buyAndPay(eventId, ticketTypeIds[0], 'instant-refund-buyer2@example.com', 2);
      expect(ctx.payments.transactions.get(next.order.reference)!.split).toBeNull();
      expect(await ctx.connection.collection('orders').findOne({ reference: next.order.reference })).toMatchObject({ settlementMode: 'ESCROW', directSettledMinor: 0 });
      await endEvent(eventId);
      const after = (await ctx.http.get('/api/v1/host/payouts/balance').set(...bearer(host)).expect(200)).body.data;
      const escrowed = 2 * 500_000 - 50_000; // two tickets less Slotty's 5%
      expect(after).toMatchObject({ owedMinor: 0, availableMinor: escrowed - 380_000 });
    });
  });

  it('flags a payout account shared with another host and holds payouts until an admin clears it', async () => {
    const first = await createHost(ctx, 'shared-first@example.com', '08030000051', { bank: false });
    const second = await createHost(ctx, 'shared-second@example.com', '08030000052', { bank: false });
    await linkBankAccount(ctx, first, '0555555555');
    await linkBankAccount(ctx, second, '0555555555');
    const superAdmin = await createAdmin(ctx, 'shared-sa@slotty.test', ['SUPER_ADMIN']);

    // Only the host that linked second is flagged; the admin list shows the pair either way.
    const listed = await ctx.http.get('/api/v1/admin/hosts').query({ bankFlagged: true }).set(...bearer(superAdmin)).expect(200);
    const row = listed.body.data.find((h: { userId: string }) => h.userId === second.userId);
    expect(row.bankReview).toMatchObject({ status: 'FLAGGED', reason: 'SHARED_BANK_ACCOUNT', sharedWithHostIds: [first.userId] });
    expect(listed.body.data.find((h: { userId: string }) => h.userId === first.userId)).toBeUndefined();
    const all = await ctx.http.get('/api/v1/admin/hosts').query({ q: 'shared-first' }).set(...bearer(superAdmin)).expect(200);
    expect(all.body.data[0].sharedBankAccountWith).toEqual([expect.objectContaining({ hostId: second.userId, suspended: false })]);
    expect(await ctx.connection.collection('audit_logs').countDocuments({ action: 'host.bank_account.flagged', targetId: row.id })).toBe(1);

    // Payouts are held while flagged.
    const { eventId, ticketTypeIds } = await createPublishedEvent(ctx, second, [{ name: 'Regular', priceMinor: 500_000, capacity: 10 }]);
    await buyAndPay(eventId, ticketTypeIds[0], 'shared-buyer@example.com');
    await endEvent(eventId);
    const held = await ctx.http.post('/api/v1/host/payouts').set(...bearer(second)).send({ amountMinor: 475_000 }).expect(422);
    expect(held.body.error.code).toBe('BANK_ACCOUNT_UNDER_REVIEW');

    // Finance-only reviewers cannot decide; a super admin clears it (same owner) and payouts resume.
    await ctx.http.post(`/api/v1/admin/hosts/${second.userId}/bank-review`).set(...bearer(finance)).send({ decision: 'CLEAR' }).expect(403);
    const cleared = await ctx.http.post(`/api/v1/admin/hosts/${row.id}/bank-review`).set(...bearer(superAdmin)).send({ decision: 'CLEAR', note: 'Same organiser, two brands' }).expect(200);
    expect(cleared.body.data.bankReview).toMatchObject({ status: 'CLEARED', note: 'Same organiser, two brands' });
    await ctx.http.post('/api/v1/host/payouts').set(...bearer(second)).send({ amountMinor: 475_000 }).expect(201);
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
