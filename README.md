# Bhorosa

Multi-tenant COD (cash-on-delivery) operations SaaS for ecommerce merchants in Bangladesh/South Asia.
Order verification, courier dispatch/tracking, and cross-merchant fraud/return risk scoring.

## Stack

- Next.js 16 (App Router) + Tailwind — dashboard + API routes in one app
- Prisma + Postgres — multi-tenant schema
- Custom auth (bcrypt + JWT session cookie), no external auth provider
- Courier integration behind an interface (`src/lib/couriers`) — Steadfast implemented, Pathao/RedX stubbed
- Verification (IVR/WhatsApp/SMS) behind an interface (`src/lib/verification`) — mocked for MVP

## Getting started

```bash
npm install
docker compose up -d          # starts Postgres on localhost:5433
cp .env.example .env          # already done if you're reading this after scaffold; edit AUTH_SECRET for anything beyond local dev
npx prisma migrate dev --name init
npm run seed                  # 3 demo merchants, ~100 orders, shared phone numbers across merchants
npm run dev
```

Then visit http://localhost:3000 and log in with one of the seeded accounts
(printed at the end of `npm run seed`), e.g. `owner@dhakafashion.example` / `password123`.

## Architecture notes

### Multi-tenancy

Every operational table (`Order`, `Customer`, `VerificationCall`, `CourierShipment`,
`CourierRemittance`, `User`) carries `merchantId` and every query in the app filters
by the session's `merchantId`. There's no row-level security at the Postgres level yet
(single shared DB role) — that's the natural next hardening step before this holds
real customer data across many tenants.

### The cross-merchant risk pool (the moat)

This is the part that has to work across tenants without leaking tenant data, so it's
split into two models (`prisma/schema.prisma`):

- **`PhoneOrderEvent`** — an append-only ledger. Each row is just `phone`, `merchantId`
  (provenance only), `orderId`, an outcome (`DISPATCHED`/`DELIVERED`/`REJECTED`/`RETURNED`/`CANCELED`),
  and an amount. No product, address, or customer name ever lands here.
- **`GlobalPhoneProfile`** — the aggregate rebuilt from the ledger: counts, reject/return
  rates, a risk tier, and how many distinct merchants have seen the number (as a count,
  never identities). This is the only thing the app exposes cross-tenant.

The application layer enforces the actual isolation: a merchant can list their own
`PhoneOrderEvent` rows, but the only cross-tenant read anywhere in the codebase is
`GlobalPhoneProfile` lookups in `src/lib/risk.ts`. If you add a new cross-tenant query,
it should only ever touch `GlobalPhoneProfile`, never `PhoneOrderEvent` for another
merchant's rows.

### Risk scoring (`src/lib/risk.ts`)

Rule-based v1, deliberately explainable: combines the requesting merchant's own history
with a phone number and the network-wide aggregate (reject/return rate, gated behind a
minimum order count so a single bad data point can't flag someone). Produces a tier
(`LOW`/`MEDIUM`/`HIGH`), a 0–100 score, and a list of human-readable reasons — stored on
the `Order` at intake time so the dashboard can filter/sort and so there's an audit trail
of what the merchant was told when they decided to dispatch or cancel.

Swap in a learned model later without touching callers — `assessPhoneRisk()` is the only
entry point.

### Courier integration (`src/lib/couriers`)

`CourierProvider` interface: `createConsignment`, `getStatus`, `parseWebhookStatus`.
Steadfast (`steadfast.ts`) is implemented against their public REST API; without
`STEADFAST_API_KEY`/`STEADFAST_SECRET_KEY` set it runs in demo mode (fabricates a
consignment id locally) so the rest of the app works end-to-end without live credentials.
Pathao and RedX are stubs (`pathao.ts`, `stub.ts`) — same interface, throw until implemented.

Inbound courier webhooks land at `POST /api/webhooks/courier/[courier]` and must present
`COURIER_WEBHOOK_SECRET` (header `X-Webhook-Secret` or `?secret=`) — replace with each
courier's real signature scheme before going live.

### Verification (`src/lib/verification`)

Same pattern: `VerificationProvider.send()`. `MockVerificationProvider` simulates an
IVR/WhatsApp/SMS confirmation with a weighted random outcome so demo data looks
plausible. Swap in Twilio Verify/Voice, WhatsApp Business API, or an SMS gateway later —
`VerificationCall` already models channel/status/provider ref/raw payload.

### Billing (stubbed)

`Subscription` model (one per merchant: plan, status, `billingProviderRef`) exists so a
real billing provider (Stripe, etc.) can be wired in without a schema migration touching
every other table. Currently every signup gets a 14-day `TRIAL` subscription and nothing
enforces it.

### Reconciliation (v2, scaffolded)

`CourierRemittance` / `CourierRemittanceLine` model matching a courier's remittance
report against `CourierShipment` rows is in the schema but has no UI or import flow yet —
next thing to build after the MVP order list ships.

## What's NOT done yet (by design, per MVP scope)

- Reconciliation UI/import flow
- Real courier integrations beyond Steadfast
- Real verification provider (Twilio etc.) instead of the mock
- Billing enforcement (trial expiry, plan limits)
- Postgres row-level security for tenant isolation
