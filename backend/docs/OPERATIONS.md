# Slotty Backend: Operations Runbook

## 1. Production topology

```
            ┌──────────────┐        ┌──────────────────────────┐
 Browser ──▶│ Load balancer│──/api─▶│ API instances (2+)        │──┐
 Paystack ─▶│  TLS, WAF    │        │ JOBS_ENABLED=false        │  │
            └──────────────┘        └──────────────────────────┘  │
                                    ┌──────────────────────────┐  ├─▶ MongoDB replica set (3 members, TLS)
                                    │ Worker instance(s) (1+)   │──┤
                                    │ JOBS_ENABLED=true         │  └─▶ Redis (AOF persistence, auth, TLS)
                                    └──────────────────────────┘
```

- Same image for both roles; only `JOBS_ENABLED` differs.
- Health: liveness `GET /health/live`; readiness `GET /health/ready` (checks MongoDB and Redis).
- Set `TRUST_PROXY=true` behind the load balancer so rate limits and audit logs see real client IPs.
- Protect or disable Swagger in production (`SWAGGER_ENABLED=false`, or allow-list `/api/docs` at the proxy).
- Logs are JSON lines on stdout in production. Ship them to your log platform and alert on:
  - `"Webhook processing failed"`
  - `"Refund failed and needs attention"`
  - `"Paystack transfer requires OTP"`
  - `"Inventory integrity violation"` (indicates a bug; investigate immediately)
  - Any 5xx error (look it up by `correlationId`)

## 2. Deployment checklist

1. Provision a MongoDB replica set (Atlas M10+ recommended) and managed Redis.
2. Create the database user:
   ```js
   // Least privilege: no dropDatabase, no admin.
   db.createRole({ role: 'slottyApp', privileges: [
     { resource: { db: 'slotty', collection: '' }, actions: ['find','insert','update','remove','createIndex','createCollection','collMod'] },
     // Audit log: insert + read only, so even a compromised app cannot rewrite history.
     { resource: { db: 'slotty', collection: 'audit_logs' }, actions: ['find','insert','createIndex'] },
   ], roles: [] })
   ```
   MongoDB privileges are additive. To make `audit_logs` truly insert-only, grant the collection-wide privilege on an explicit list of collections rather than `collection: ''`, and leave `audit_logs` out of that list.
3. Store secrets in a secret manager. Generate them with `openssl rand -base64 48` (or `32` for `DATA_ENCRYPTION_KEY`).
4. Deploy the image. Confirm `/health/ready` returns 200 and the logs show `MongoDB transactions available`.
5. `npm run seed -- --super-admin-email=...` (from a one-off container with the same env). The admin then signs in and enrols TOTP.
6. Paystack dashboard:
   - set the webhook URL to `https://<host>/api/v1/webhooks/paystack`;
   - disable OTP for transfers;
   - complete business verification (CAC, TIN, directors).
7. Run a pilot event (test keys allowed via `ALLOW_PAYSTACK_TEST_IN_PRODUCTION=true`). Switch to live keys after approval and remove that flag.

## 3. Backups and restore

**Policy (spec 14):** daily backups with a **tested** restore.

- **Atlas:** enable Cloud Backup with continuous backup (point-in-time restore). Keep daily snapshots for 30 days and monthly snapshots for 12 months, or as the data protection review decides.
- **Self-managed:** run nightly from a secondary member:
  ```bash
  mongodump --uri="$MONGODB_URI" --readPreference=secondary --gzip --archive=slotty-$(date +%F).archive.gz
  ```
  Encrypt the archive and copy it to object storage in another region with lifecycle rules.
- **Redis** holds only transient data (queues, rate limits). Losing it is recoverable: the reservation sweep and payment reconciliation jobs rebuild state from MongoDB. AOF persistence is still recommended so queued emails are not lost.

**Restore drill (monthly):**
1. Restore the latest backup into a separate cluster:
   ```bash
   mongorestore --uri="$RESTORE_URI" --gzip --archive=slotty-YYYY-MM-DD.archive.gz --drop
   ```
2. Point a staging API at it with `JOBS_ENABLED=false`. Check `/health/ready` and `GET /admin/dashboard` totals.
3. Run `GET /admin/audit-logs/verify` on the restored data. Expect `intact: true`.
4. Record the time taken (your measured RTO) and the snapshot age (RPO).

## 4. Routine operations

| Task | How |
| --- | --- |
| Stuck refunds | `GET /admin/refunds?status=FAILED`. Check the Paystack dashboard for an existing refund **before** `POST /admin/refunds/:id/retry` (see Known limitations). |
| Stuck payments | The reconciliation job verifies payments started 15 min to 48 h ago. Webhook delivery history is in the `webhook_events` collection. |
| Lost admin authenticator | A super admin calls `POST /admin/admins/:adminId/reset-2fa` (audited); the admin enrols again. |
| Change fees, payout timing, caps or moderation | `PATCH /admin/settings/*` (audited). Values are cached for up to 30 s per instance. |
| Suspend a fraudulent host | `POST /admin/hosts/:hostId/suspend` suspends the account, live events and refunds, and freezes payouts. |
| Audit integrity check | `GET /admin/audit-logs/verify?fromSeq=1`. Schedule it and alert on `intact: false`. |

## 5. Secret rotation

| Secret | Effect of rotation | Procedure |
| --- | --- | --- |
| `JWT_ACCESS_SECRET` | All access tokens invalid; clients refresh | Rotate any time |
| `JWT_REFRESH_SECRET` | Not used to sign refresh tokens (they are opaque); safe | Rotate any time |
| `PAYSTACK_SECRET_KEY` | Webhook signatures change with it | Rotate in Paystack, then deploy |
| `OTP_PEPPER` | Outstanding codes become invalid (≤10 min) | Rotate any time |
| `QR_SIGNING_SECRET` | **Every issued QR code becomes invalid** | Only between events, or after implementing dual-key verification |
| `DATA_ENCRYPTION_KEY` | Stored bank numbers and TOTP secrets become unreadable | Needs a re-encryption migration (not yet provided) |

## 6. Incident and breach plan (checklist, to be finalised with counsel)

1. **Contain.** Revoke credentials, rotate the affected secrets, and suspend compromised admin accounts (`PATCH /admin/admins/:id` with `isActive: false`, which ends their sessions).
2. **Assess.** Use audit logs (actor, IP, correlation id) to establish scope: which records and which data subjects.
3. **Notify.** Under the NDPA, notify the NDPC within the statutory window (72 hours under the NDPA 2023; confirm with counsel), and notify affected users without undue delay where there is high risk.
4. **Record.** Keep a written incident record: timeline, data affected, actions taken.
5. **Review.** Run a post-incident review and file follow-up tickets.

## 7. Scaling notes

- Checkout contention for one hot ticket type is serialised by MongoDB write conflicts and resolved by transaction retries. For very large on-sales, put a queue or waiting room in front of `POST /checkout`, and keep the per-buyer pending limit low.
- Public event pages are good candidates for CDN caching (short TTL). Inventory counts on them are informational; the hard limit is enforced at checkout.
- Scale workers horizontally; all jobs are idempotent.
