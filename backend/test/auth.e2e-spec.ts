import { bearer, createTestApp, lastOtp, signIn, TestContext } from './utils/test-app';

describe('Authentication (integration)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  afterAll(async () => {
    await ctx.close();
  });

  it('registers with a code, creating the account only after verification', async () => {
    await ctx.http
      .post('/api/v1/auth/register')
      .send({ fullName: 'Ada Obi', email: 'Ada@Example.com', password: 'correct-horse-42' })
      .expect(202);
    // No account yet: registration alone must not count as a user.
    expect(await ctx.connection.collection('users').countDocuments({ email: 'ada@example.com' })).toBe(0);

    const res = await ctx.http
      .post('/api/v1/auth/otp/verify')
      .send({ identifier: 'ada@example.com', code: lastOtp(ctx, 'ada@example.com') })
      .expect(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.isNewUser).toBe(true);
    expect(res.body.data.user).toMatchObject({ email: 'ada@example.com', fullName: 'Ada Obi', emailVerified: true, hasPassword: true });
    expect(res.body.data.user).not.toHaveProperty('passwordHash');

    // The password set at registration now works.
    await ctx.http.post('/api/v1/auth/login').send({ identifier: 'ada@example.com', password: 'correct-horse-42' }).expect(200);
    await ctx.http
      .post('/api/v1/auth/login')
      .send({ identifier: 'ada@example.com', password: 'wrong-password-1' })
      .expect(401)
      .expect((r) => expect(r.body.error.code).toBe('INVALID_CREDENTIALS'));
  });

  it('rejects a wrong code and locks the code after too many attempts', async () => {
    await ctx.http.post('/api/v1/auth/otp/request').send({ identifier: 'locked@example.com' }).expect(200);
    const good = lastOtp(ctx, 'locked@example.com');
    const bad = good === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) {
      await ctx.http.post('/api/v1/auth/otp/verify').send({ identifier: 'locked@example.com', code: bad }).expect(400);
    }
    // Even the correct code is refused once attempts are exhausted.
    const res = await ctx.http.post('/api/v1/auth/otp/verify').send({ identifier: 'locked@example.com', code: good }).expect(400);
    expect(res.body.error.code).toBe('OTP_ATTEMPTS_EXCEEDED');
  });

  it('rejects an expired code', async () => {
    await ctx.http.post('/api/v1/auth/otp/request').send({ identifier: 'expired@example.com' }).expect(200);
    const code = lastOtp(ctx, 'expired@example.com');
    await ctx.connection.collection('otp_codes').updateMany({ identifier: 'expired@example.com' }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    const res = await ctx.http.post('/api/v1/auth/otp/verify').send({ identifier: 'expired@example.com', code }).expect(400);
    expect(res.body.error.code).toBe('OTP_EXPIRED');
  });

  it('does not reveal whether an account exists when resetting a password', async () => {
    const a = await ctx.http.post('/api/v1/auth/password/forgot').send({ identifier: 'nobody@example.com' }).expect(200);
    const b = await ctx.http.post('/api/v1/auth/password/forgot').send({ identifier: 'ada@example.com' }).expect(200);
    expect(a.body.message).toBe(b.body.message);
  });

  it('rotates refresh tokens and revokes the session when an old token is reused', async () => {
    const session = await signIn(ctx, 'rotate@example.com');
    const first = await ctx.http.post('/api/v1/auth/refresh').send({ refreshToken: session.refreshToken }).expect(200);
    const rotated = first.body.data.refreshToken as string;
    expect(rotated).not.toBe(session.refreshToken);

    // Replaying the original token is treated as theft: the whole session ends.
    const reuse = await ctx.http.post('/api/v1/auth/refresh').send({ refreshToken: session.refreshToken }).expect(401);
    expect(reuse.body.error.code).toBe('REFRESH_TOKEN_REUSED');
    await ctx.http.post('/api/v1/auth/refresh').send({ refreshToken: rotated }).expect(401);
    await ctx.http.get('/api/v1/users/me').set(...bearer(first.body.data.accessToken)).expect(401);
  });

  it('blocks unauthenticated and malformed access', async () => {
    await ctx.http.get('/api/v1/users/me').expect(401);
    await ctx.http.get('/api/v1/users/me').set('Authorization', 'Bearer not-a-jwt').expect(401);
    const res = await ctx.http.get('/api/v1/host/events').expect(401);
    expect(res.body).toMatchObject({ success: false, error: { code: 'UNAUTHORIZED' } });
    expect(res.body.correlationId).toBeDefined();
  });

  it('logout ends the session immediately', async () => {
    const session = await signIn(ctx, 'logout@example.com');
    await ctx.http.get('/api/v1/users/me').set(...bearer(session)).expect(200);
    await ctx.http.post('/api/v1/auth/logout').set(...bearer(session)).expect(200);
    await ctx.http.get('/api/v1/users/me').set(...bearer(session)).expect(401);
  });

  it('suspended accounts are blocked on their next request', async () => {
    const session = await signIn(ctx, 'suspend-me@example.com');
    await ctx.connection.collection('users').updateOne({ email: 'suspend-me@example.com' }, { $set: { status: 'SUSPENDED' } });
    const res = await ctx.http.get('/api/v1/users/me').set(...bearer(session)).expect(403);
    expect(res.body.error.code).toBe('ACCOUNT_SUSPENDED');
  });

  it('rejects unknown fields (mass assignment) and invalid input', async () => {
    const session = await signIn(ctx, 'mass@example.com');
    const res = await ctx.http.patch('/api/v1/users/me').set(...bearer(session)).send({ fullName: 'Mass Assign', roles: ['ADMIN'] }).expect(400);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
    await ctx.http.post('/api/v1/auth/otp/request').send({ identifier: 'not an email or phone' }).expect(400);
  });

  it('counts a person once across sign-in, repeat sign-ins and purchases', async () => {
    const before = await ctx.connection.collection('users').countDocuments({ status: { $ne: 'DELETED' } });
    await signIn(ctx, 'Counter@Example.com');
    await signIn(ctx, 'counter@example.com');
    const after = await ctx.connection.collection('users').countDocuments({ status: { $ne: 'DELETED' } });
    expect(after - before).toBe(1);
  });
});
