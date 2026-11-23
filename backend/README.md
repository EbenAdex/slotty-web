# Slotty Backend API

Backend for **Slotty**, the event ticketing platform by SlottyAfrica Limited: event hosting, ticket sales via Paystack, QR check-in, host dashboards and an admin panel with financial controls.

- **Stack:** NestJS 11, TypeScript (strict), MongoDB 7 via Mongoose 8 (replica set required), BullMQ 5 on Redis, Paystack, Resend, Termii, Cloudinary.
- **API:** REST under `/api/v1`. Swagger UI is at `/api/docs`, raw OpenAPI at `/api/docs-json`, and a generated copy lives in [`docs/openapi.json`](docs/openapi.json).
- **Status:** see [`docs/IMPLEMENTATION_STATUS.md`](docs/IMPLEMENTATION_STATUS.md) for what is done, what is tested and what is outstanding.

---

## Contents

1. [Quick start](#quick-start)
2. [Architecture](#architecture)
3. [Folder structure](#folder-structure)
4. [Ticket inventory and concurrency control](#ticket-inventory-and-concurrency-control)
5. [Payments (Paystack)](#payments-paystack)
6. [Security model](#security-model)
7. [Environment variables](#environment-variables)
8. [MongoDB replica set](#mongodb-replica-set)
9. [Redis and background jobs](#redis-and-background-jobs)
10. [Running tests](#running-tests)
11. [API conventions](#api-conventions)
12. [Deployment](#deployment)
13. [Data protection (NDPA)](#data-protection-ndpa)
14. [Known limitations](#known-limitations)
15. [Outstanding business decisions](#outstanding-business-decisions)

---

## Quick start

Requirements: Node.js 20.11+ (22 recommended), MongoDB 7 **running as a replica set**, Redis 7.

```bash
cd backend
npm ci
cp .env.example .env            # then replace every secret (see "Environment variables")

# Option A: everything in Docker (MongoDB replica set + Redis + API)
docker compose up --build

# Option B: dependencies in Docker, API on your machine with hot reload
docker compose up -d mongo mongo-init redis
npm run start:dev

# Create the first super admin (idempotent)
npm run seed -- --super-admin-email=you@slotty.africa --name="Your Name"
```

Then open `http://localhost:4000/api/docs`.

The super admin signs in with a one-time code (`POST /api/v1/auth/otp/request`, then `/otp/verify`). Before any admin route works they must enrol TOTP with `POST /auth/mfa/setup` followed by `POST /auth/mfa/enable`.

In development, `EMAIL_PROVIDER=log` and `SMS_PROVIDER=log` print messages, including one-time codes, to the console instead of sending them. Production refuses `EMAIL_PROVIDER=log`.

| Command | Purpose |
| --- | --- |
| `npm run start:dev` | API with watch mode |
| `npm run build` / `npm run start:prod` | Compile to `dist/`, run compiled app |
| `npm run typecheck` / `npm run lint` | Strict TS check / ESLint (`no-explicit-any` is an error) |
| `npm test` | All unit + integration tests |
| `npm run test:unit` / `npm run test:integration` | One project only |
| `npm run docs:generate` | Regenerate `docs/openapi.json` (no DB needed) |
| `npm run seed -- --super-admin-email=...` | Bootstrap the first super admin |

---

## Architecture

A **modular monolith**: one deployable NestJS application, organised by business domain. Each domain owns its schemas, DTOs, services and controllers.

```
HTTP ─▶ CorrelationId middleware ─▶ ThrottlerGuard (Redis) ─▶ JwtAuthGuard (global)
     ─▶ Roles/AdminPermissions guards ─▶ ValidationPipe (whitelist) ─▶ Controller
     ─▶ Service (business rules) ─▶ TransactionRunner / Mongoose ─▶ MongoDB replica set
     ─▶ ResponseEnvelopeInterceptor  |  AllExceptionsFilter (errors)
Side effects (email, SMS, refunds, payouts, expiry) ─▶ JobScheduler ─▶ BullMQ/Redis ─▶ workers
```

Key design decisions:

| Decision | Why |
| --- | --- |
| **Money as integer kobo** (`*Minor` fields + `currency`) | No floating point anywhere money is calculated. |
| **Server-side pricing only** | Checkout DTOs have no price, fee or total fields, and unknown fields are rejected. |
| **Ports and adapters for providers** | `PaymentProvider` (Paystack today; Flutterwave can be added), `EmailProvider` (Resend), `SmsProvider` (Termii), `WhatsAppProvider` (not configured), uploads via signed Cloudinary uploads. |
| **`JobScheduler` abstraction** | Domain code never imports BullMQ. Tests use a deterministic in-process driver (refused in production). |
| **Central model registry** (`database/models.module.ts`) | Schemas live in their domain folder, but are registered once to avoid circular module imports between orders, payments, tickets and refunds. Business logic stays in each domain's services. |
| **Configurable open decisions** | Fees, payout timing, host caps, moderation and the refund threshold are platform settings: defaults come from env, changes go through the admin API, and every change is audited. |
| **Fail closed** | The app will not start without a valid environment or MongoDB transactions. Webhooks without a valid signature are rejected. |

---

## Folder structure

```
backend/
  src/
    main.ts                  bootstrap (JSON logs in production, raw body for webhooks)
    load-env.ts              loads .env in development (real env vars win)
    app.module.ts            module wiring, global guards and interceptors
    bootstrap/setup-app.ts   HTTP pipeline shared by main, tests and the OpenAPI generator
    config/                  env validation (class-validator) and typed configuration
    database/                Mongo connection, model registry, TransactionRunner,
                             replica-set check, ticket inventory DB validator
    jobs/                    JobScheduler port, BullMQ driver, inline test driver, Redis
    health/                  /health/live and /health/ready (outside /api/v1)
    common/                  enums, permissions, guards, decorators, filters,
                             interceptors, pipes, utils (money, crypto, TOTP, CSV...)
    modules/
      auth/                  OTP, password, Google, JWT + rotating refresh, admin TOTP MFA
      users/                 identity resolution, live user counter
      hosts/                 onboarding, verification, bank details (+ name match)
      categories/ site-content/  categories, cities, banners (public + admin)
      events/                events, state machine, public discovery, admin review
      ticket-types/          InventoryService (the ONLY writer of stock counters)
      reservations/          10-minute holds
      orders/                checkout, fulfilment, expiry, order history
      payments/              Paystack adapter, webhooks, admin transactions
      tickets/               issuance, signed QR, PDF, calendar
      check-in/              atomic scanning, offline manifest + sync
      gate-staff/            scan-only access per host
      capacity-requests/     request / approve / approve-different / reject
      refunds/ payouts/      policy-based refunds, ledger-derived payouts
      approvals/             four-eyes second approval
      event-lifecycle/       cancel / suspend with automatic refunds
      host-dashboard/        sales, attendees, CSV export, attendee messaging
      notifications/         queued email/SMS, templates, unsubscribe
      admin/                 dashboard, users, hosts, roles, approvals, audit, settings
      audit-logs/            append-only, signed, sequence-numbered
      consents/              consent history, NDPA data subject requests
      analytics/             anonymous visitor totals (consent-gated uniques)
      platform-settings/     admin-configurable business rules
      maintenance/           recurring jobs (sweeps, reminders, reconciliation)
      reports/ uploads/
  test/                      integration tests (real MongoDB replica set in memory)
  scripts/                   OpenAPI generator, super admin seed
  docs/                      openapi.json, implementation status, operations runbook
```

---

## Ticket inventory and concurrency control

**The promise:** a host's ticket limit is a hard limit. MongoDB has no row locks like PostgreSQL, so the guarantee comes from four layers.

1. **Conditional atomic updates.** Every stock change is one `updateOne` whose filter encodes the rule. Reserving `q` tickets:

   ```js
   updateOne(
     { _id, isActive: true, $expr: { $lte: [{ $add: ['$soldCount', '$reservedCount', q] }, '$capacity'] } },
     { $inc: { reservedCount: q } })
   ```

   MongoDB evaluates the filter and applies the update atomically per document, so two buyers can never both pass the check for the last ticket. `matchedCount === 0` means "not enough stock". The code never reads first and writes later.
2. **Multi-document transactions.** The order, the reservation and every ticket-type update for a checkout commit together or not at all (all-or-nothing for multi-ticket-type orders). Two concurrent transactions touching the same ticket type get a `WriteConflict`. The driver's `withTransaction` then retries the whole unit against fresh data, so the rule is re-checked.
3. **Exactly-once state transitions.** Reservations move `ACTIVE→CONVERTED` or `ACTIVE→RELEASED`, orders move `AWAITING_PAYMENT→PAID`, and tickets move `VALID→USED`. Each move is a compare-and-set on the current status. If an expiry job, a late webhook and a cancellation race, only one of them changes the stock.
4. **A database-level validator.** The `ticket_types` collection has a query-expression validator (`validationAction: error`): `soldCount + reservedCount <= capacity`, and counters are never negative. Even a future bug cannot persist an oversold state. An integration test proves a direct write is rejected.

There are also **startup refusal** and **unique indexes**:

- `DatabaseBootstrapService` checks for a replica set or `mongos` at boot. Against a standalone `mongod` the app **refuses to start**, so it never silently runs without transactions.
- Unique indexes back up every idempotency guarantee: `(orderId, seq)` on tickets, `(userId, idempotencyKey)` on orders, `(provider, dedupeKey)` on webhooks, and one pending capacity request per ticket type.

**Reservation lifecycle.** Checkout reserves stock for `RESERVATION_TTL_SECONDS` (default 600) and schedules a delayed expiry job. Before releasing, the expiry job asks Paystack whether the buyer actually paid. A sweep every minute catches any lost jobs.

**Payment after expiry.** Fulfilment tries to take stock again under the same hard-limit rule. If stock is gone, or the event was cancelled or suspended, the order fails and the received amount is **refunded automatically**.

**Tests.** `test/capacity.e2e-spec.ts` covers:
- 15 simultaneous checkouts racing for 1 ticket: exactly 1 succeeds.
- Concurrent multi-line free registrations: all-or-nothing.
- Expiry, idempotency keys, capacity locking after the first sale, and the database validator.

---

## Payments (Paystack)

Flow: `POST /checkout` reserves stock and initialises a Paystack transaction. It returns `authorizationUrl` and `accessCode` (for Paystack Inline). The buyer pays on Paystack, and Slotty never sees card data.

**Payment confirmation never trusts the browser.** An order becomes `PAID` only after the server calls `GET /transaction/verify/:reference` and checks the status, the amount (exact, in kobo) and the currency. That check is triggered by any of:

- the `charge.success` webhook;
- `GET /orders/:reference/status`, which the payment return page polls;
- the reconciliation job, every 10 minutes for stuck payments.

**Webhooks** (`POST /api/v1/webhooks/paystack`):
1. The HMAC-SHA512 of the **raw body** is compared in constant time with `x-paystack-signature`. Anything else gets 401.
2. Deliveries are deduplicated by `(provider, eventType:objectId:status)`. Redeliveries are acknowledged without re-running; deliveries whose processing previously failed are retried.
3. If processing fails, the endpoint returns 500 so Paystack redelivers.

Handled events: `charge.success`, `refund.processed|failed|pending`, `transfer.success|failed|reversed`.

| Scenario | Behaviour (all covered by `test/payments.e2e-spec.ts`) |
| --- | --- |
| Duplicate webhooks (even concurrent) | One payment, tickets issued once |
| Invalid signature | 401, nothing processed |
| Signed webhook but provider says unpaid | Nothing issued |
| Amount or currency mismatch | No tickets; order `FAILED`; automatic refund of the amount received; audited |
| Paid after reservation expired | Fulfilled if stock remains, otherwise automatically refunded and the buyer emailed |
| Failed payment | Order stays payable until expiry (Paystack allows retries); stock is then released |

**Setup**
1. In Paystack → Settings → API Keys & Webhooks, set the webhook URL to `https://<api-host>/api/v1/webhooks/paystack`.
2. Put the keys in `PAYSTACK_SECRET_KEY` and `PAYSTACK_PUBLIC_KEY`. The callback URL is `${FRONTEND_URL}/checkout/complete?reference=...`.
3. Automated payouts use Transfers: **disable transfer OTP** on the Paystack account, or transfers stay in `otp` status (this is logged).
4. Before going live, Paystack requires the CAC certificate, TIN and director details. Production refuses `sk_test_` keys unless `ALLOW_PAYSTACK_TEST_IN_PRODUCTION=true` (for a pilot).

**Fee model.** `fee = round(paidSubtotal × percentBps / 10000) + flat × paidTickets (+ optional flat per free ticket)`. The host chooses per event who pays (`feeBearer`). Defaults are 0.5% + ₦50, matching the current frontend constants. This is an **open decision** and can be changed in the admin panel.

**Money flow.** Slotty collects payments and pays hosts by Paystack Transfer after the holding period. Paystack split/subaccounts are **not** used, because instant settlement to hosts would remove the post-event holding period and refund cover. See the outstanding decisions below.

---

## Security model

| Area | Implementation |
| --- | --- |
| **Sign-in** | Email or phone one-time codes (6 digits; peppered SHA-256 stored; 10 min expiry; 5 attempts claimed atomically before comparing; 5 codes per 15 min per identifier), optional Argon2id passwords, and Google ID tokens verified with Google's library. |
| **Account enumeration** | OTP requests, registration and forgot-password give the same response whether or not an account exists. |
| **Registration** | Account and password are created only **after** the code is verified, so nobody can pre-register someone else's email. |
| **Tokens** | 15-minute HS256 access JWT with a session id. 30-day opaque refresh tokens, single-use and rotated. Reusing a rotated token revokes the session. Every request re-checks the session and the account, so logout and suspension apply immediately. |
| **Roles** | One account can be attendee + host + gate staff + admin at once (`roles[]`). |
| **Admin** | Granular permissions in roles (built-in: SUPER_ADMIN, SUPPORT, FINANCE, MODERATOR; custom roles supported). Permissions are loaded per request, never cached. **TOTP 2FA is mandatory**, re-verified every 12h per session, with replay protection. Support cannot see transactions, payouts or bank details. Bulk user export is super-admin only and audited. |
| **Four-eyes** | Refunds at or above the threshold and every payout bank-detail change need approval from a **different** admin. Self-approval is blocked. |
| **Gate staff** | Scan-only access granted by a host for all or selected events. Checked on every scan; revocation is immediate. |
| **Tickets** | QR = `SLT1.<random id>.<HMAC-SHA256(secret, id\|nonce)>`. It contains no personal data, cannot be guessed or altered, and a database leak alone cannot mint valid QR codes. Check-in is one atomic `VALID→USED` update, so a screenshot works once. |
| **Audit log** | Append-only (update/delete hooks throw). Each entry has an atomic sequence number and an HMAC signature; `GET /admin/audit-logs/verify` detects edits and gaps. Covers profile views, suspensions, capacity, refunds, payouts, permissions, bank details and settings. Secrets are redacted. |
| **Data at rest** | Bank account numbers and TOTP secrets use AES-256-GCM (`DATA_ENCRYPTION_KEY`). Only the last 4 digits of account numbers are ever returned. |
| **HTTP** | Helmet headers, strict CORS allow-list, 1 MB JSON limit, a whitelist ValidationPipe (unknown fields → 400), ObjectId validation, safe error bodies (no stack traces or queries) with a correlation id, `X-Request-Id` tracing. |
| **Rate limiting** | Redis-backed, per IP. 120/min by default; tighter on OTP, login, checkout, payouts, reports and uploads. Unpaid checkouts are also capped per buyer per event (anti-hoarding). |
| **Uploads** | Direct-to-Cloudinary signed uploads. Image URLs on events must come from Slotty's Cloudinary account. |
| **CSV exports** | Formula-injection safe (`=`, `+`, `-`, `@` prefixed). |

---

## Environment variables

Every variable is documented in [`.env.example`](.env.example) and validated at startup (`src/config/env.validation.ts`). Startup fails fast on missing or weak secrets.

In production the app additionally **refuses**:
- `EMAIL_PROVIDER=log`
- `QUEUE_DRIVER=inline`
- `RATE_LIMIT_ENABLED=false`
- Paystack test keys (unless explicitly allowed for a pilot)

Generate secrets with:

```bash
openssl rand -base64 48   # JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, QR_SIGNING_SECRET, OTP_PEPPER
openssl rand -base64 32   # DATA_ENCRYPTION_KEY (must decode to exactly 32 bytes)
```

> Rotating `QR_SIGNING_SECRET` invalidates every issued QR code. Rotating `DATA_ENCRYPTION_KEY` requires re-encrypting stored bank details and TOTP secrets (no rotation tool is included yet). Keep both in a secret manager.

---

## MongoDB replica set

Transactions need a replica set. A single node is fine for development.

- **Docker:** `docker compose up mongo mongo-init` starts `mongod --replSet rs0` and initiates it.
- **Manually:** `mongod --replSet rs0 --dbpath ./data`, then once `mongosh --eval "rs.initiate()"`. Connect with `mongodb://localhost:27017/slotty?replicaSet=rs0`.
- **Production:** use MongoDB Atlas (M10+ recommended for backups and performance) or a self-managed **3-member** replica set. Use `w: majority` (the app sets it for transactions) and TLS. Create a dedicated DB user with `readWrite` on the Slotty database. For stronger audit guarantees, use a separate role with only `find` + `insert` on `audit_logs` (see [`docs/OPERATIONS.md`](docs/OPERATIONS.md)).

Indexes are created at startup (`autoIndex: true`). For very large collections, build them out of band before deploying schema changes.

---

## Redis and background jobs

Redis backs the BullMQ queues and the shared rate-limit counters. Queues:

| Queue | Jobs |
| --- | --- |
| `reservations` | Delayed per-order expiry (`jobId` deduplicated) |
| `notifications` | Email, SMS and WhatsApp sends, 5 attempts with exponential backoff. Resend calls carry an idempotency key. |
| `refunds` | Provider refund calls |
| `payouts` | Paystack transfers (the payout reference makes them idempotent) |
| `maintenance` | Every minute: reservation sweep. Every 15 min: mark ended events, queue reminders. Every 10 min: payment reconciliation. |

All handlers re-read state from MongoDB and are idempotent. `JOBS_ENABLED=false` runs an API-only instance (it still enqueues). Run at least one worker instance with `JOBS_ENABLED=true`. In production use Redis with persistence (AOF) and authentication.

---

## Running tests

```bash
npm test                    # 81 tests: unit + integration
npm run test:unit           # pure logic: fees, TOTP (RFC 6238 vectors), crypto, CSV, QR, env rules
npm run test:integration    # full app against a REAL in-memory MongoDB replica set
```

Integration tests boot the real `AppModule` with `mongodb-memory-server` as a **replica set**, so transactions, write conflicts and unique indexes behave as in production. Each file uses its own database.

Only two things are substituted:
- Paystack's **network calls** (`test/utils/fake-payment-provider.ts`). Signature verification and webhook parsing are the real code, and tests explicitly decide whether the provider reports a payment as paid.
- The inline job driver, so tests can run jobs deterministically.

The first run downloads a MongoDB binary (about 100 MB).

| Suite | Covers |
| --- | --- |
| `auth.e2e-spec.ts` | Registration via OTP, password login, OTP attempt limits and expiry, refresh rotation with reuse detection, logout, suspension, mass-assignment rejection, user counter |
| `capacity.e2e-spec.ts` | Reservation, capacity exceeded, **concurrent last-ticket race**, all-or-nothing multi-line orders, expiry release, idempotency, capacity lock after first sale, admin capacity approval + audit, database validator |
| `payments.e2e-spec.ts` | Webhook success, invalid signature, duplicate (concurrent) webhooks, amount mismatch, late payment (fulfilled or refunded), failed payment, server-side status verification, guest-to-account linking |
| `tickets.e2e-spec.ts` | Ticket generation, QR format, PDF/ICS, owner-only access, duplicate scans, **concurrent scans**, tampered/wrong-event QR, gate staff scope and revocation, offline manifest + sync conflicts |
| `events.e2e-spec.ts` | Host onboarding rules, draft → publish, validation, cross-host isolation, public filters, custom questions, change notifications, cancellation, moderation review |
| `admin.e2e-spec.ts` | Mandatory MFA + replay protection, role permissions (support has no finance access), audited profile views, tamper detection, suspension, **four-eyes large refund** (self-approval blocked), refund policy, payout balance |

---

## API conventions

- **Base path:** `/api/v1` (health probes are at `/health/live` and `/health/ready`).
- **Success:** `{ "success": true, "message": "...", "data": { }, "meta": { "page", "limit", "total", "totalPages" } }`.
- **Error:** `{ "success": false, "message": "...", "error": { "code": "CAPACITY_EXCEEDED", "details": { } }, "correlationId": "..." }`. Codes are stable (`src/common/exceptions/app.exception.ts`); switch on `error.code`, not on messages.
- **Auth:** `Authorization: Bearer <accessToken>`. Admin routes need a session verified via `POST /auth/mfa/verify`.
- **Pagination:** `?page=1&limit=20&order=desc` (limit ≤ 100).
- **Idempotency:** send `Idempotency-Key` on `POST /checkout`.
- **Money:** integer kobo in `*Minor` fields. **Times:** ISO 8601 UTC; events carry a `timezone` (default `Africa/Lagos`).

**Frontend integration note.** The existing Next.js app (`../src/app/api/v1/*`) uses its own mock routes with different shapes: naira amounts, `/orders/reserve`, `/tickets/verify` and so on. Point `NEXT_PUBLIC_API_BASE_URL` at this API and adapt the client to the documented contracts in `docs/openapi.json`. The payment return page should poll `GET /orders/:reference/status`.

---

## Deployment

See [`docs/OPERATIONS.md`](docs/OPERATIONS.md) for the full runbook: deployment topology, backups and tested restore, secret rotation, incident steps and the breach plan checklist.

In short:
1. Build the image: `docker build -t slotty-api ./backend`. It is multi-stage, runs as non-root and includes a health check.
2. Provision MongoDB (Atlas replica set) and Redis (managed, with persistence and auth).
3. Set production env vars from a secret manager, including `TRUST_PROXY=true` behind a load balancer.
4. Run 2+ API instances (`JOBS_ENABLED=false`) and 1+ worker instance (`JOBS_ENABLED=true`). Probe `/health/ready` and route `/api/*` to the API.
5. Seed the super admin, enrol TOTP, configure the Paystack webhook URL, and disable transfer OTP.
6. Pilot with Paystack test keys (`ALLOW_PAYSTACK_TEST_IN_PRODUCTION=true`), then switch to live keys once CAC documents are approved.

The spec suggests Vercel for hosting. That suits the Next.js frontend, but **not** this API: it needs long-running queue workers and persistent connections. Use a container platform such as Render, Railway, Fly.io, AWS ECS or GCP Cloud Run (with a separate worker service).

---

## Data protection (NDPA)

The backend implements the mechanics required by spec section 10:

- **Consent history:** append-only, for account holders and anonymous visitors.
- **Consent-gated analytics:** unique visitors are counted only with analytics consent, using daily-rotating hashes; no personal data is stored.
- **Data subject rights:**
  - self-service access export (`GET /privacy/export`);
  - correction and deletion requests handled in the admin panel;
  - deletion anonymises the account and scrubs personal data from orders and tickets, while keeping financial records that accounting law requires.
- **Retention:** notifications are deleted after 180 days, OTPs about 1 hour after expiry, and expired sessions 7 days after expiry.
- **Encryption and access control:** sensitive fields are encrypted, admin access is restricted, and audit logs are kept.

> **This is not a claim of legal compliance.** A qualified Nigerian data protection professional must review the privacy policy, the lawful bases, retention periods (including how long financial records are kept), the breach notification plan, cross-border transfers (Paystack, Resend, Cloudinary, MongoDB Atlas regions), and whether Slotty must register with the NDPC as a data controller of major importance and appoint a DPO.

---

## Known limitations

- **Docker and BullMQ not run here.** The Dockerfile, `docker-compose.yml` and BullMQ/Redis driver were written, but Docker and Redis were not available in the build environment. Tests use the inline job driver, so the BullMQ driver code has not been run.
- **No live third-party calls.** Paystack, Resend, Termii, Google and Cloudinary adapters follow their public APIs but were not called with real credentials. Validate them in Paystack test mode before launch.
- **Offline scanning can admit a ticket twice.** Two offline devices can each admit the same ticket. Sync detects and reports this, but cannot undo an entry. Prefer online scanning; when offline, assign one gate per ticket type.
- **Possible double refund on a crash.** If the process crashes after Paystack accepts a refund but before the refund id is saved, a retry could submit a second refund (Paystack caps refunds at the transaction amount). Review failed refunds before retrying.
- **Audit log tail truncation.** Deleting the most recent audit entries is not detectable by the verifier. Ship logs to write-once storage, and use the insert-only DB role.
- **Host verification is manual.** Admins check the legal name and bank account name match (resolved via Paystack). There is no ID document upload or automated KYC.
- **No admin 2FA recovery codes.** A super admin can reset another admin's 2FA (audited).
- **No CAPTCHA.** Bot protection relies on rate limits and pending-checkout caps. Add a CAPTCHA at the edge for high-demand on-sales.
- **Error monitoring not wired.** `ERROR_MONITORING_DSN` is an integration point; errors are logged as structured JSON with correlation ids.
- **Integration tests use `--forceExit`.** A test-only open handle (mongodb-memory-server/driver) keeps Jest alive.

## Outstanding business decisions

From spec section 17. Each is configurable rather than hard-coded:

| # | Decision | Current default | Where to change |
| --- | --- | --- | --- |
| 1 | Fee % + flat, who pays | 0.5% + ₦50 per paid ticket, buyer pays, free tickets free (the frontend comment says 3.5% + ₦100; its constants say 0.5% + ₦50) | `PATCH /admin/settings/fees` |
| 2 | Payout timing, early payouts | Released 24h after the event ends; verified hosts with early payout enabled can draw up to 50% of unreleased earnings; minimum ₦1,000 | `PATCH /admin/settings/payouts`, per host `PATCH /admin/hosts/:id/limits` |
| 3 | Capacity cap for unverified hosts | 200 per ticket type; verified hosts uncapped | `PATCH /admin/settings/host-limits` |
| 4 | Pre-approval vs post-moderation | Post-moderation (publish instantly; reports + suspension) | `PATCH /admin/settings/moderation` |
| 5 | WhatsApp delivery | Channel built, provider not configured (sends are marked SKIPPED) | Implement `WhatsAppProvider` |
| 6 | Launch cities and categories | 7 cities, 10 categories seeded | Admin site content endpoints |
| 7 | Payment provider | Paystack; collect-and-transfer (no split/subaccounts) | `PaymentProvider` adapter |
| 8 | Data protection lead | Not set | Business decision |

Also flagged:
- **Large refund threshold:** ₦50,000 by default.
- **Refunds on cancellation or suspension:** rule-based and auto-approved.
- **Voluntary refunds** return the buyer-paid fee share pro rata.
- **Refunded tickets** go back on sale while the event is still selling.
