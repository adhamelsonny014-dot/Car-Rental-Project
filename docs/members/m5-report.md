# Member 5 report: Insurance & Claims

## 1. Overview

Two NestJS microservices that sell rental cover and handle what goes wrong during a rental:

| Service | Folder | Port | Database | Through the gateway |
|---|---|---|---|---|
| insurance-service | `services/insurance-service` | 3010 | `insurance_db` | `/api/insurance` |
| claims-service | `services/claims-service` | 3011 | `claims_db` | `/api/claims` |

**Insurance** owns the add-on catalog (CDW, SCDW, child seat, GPS, extra driver), quotes their price and attaches them to a
booking: each add-on is recorded on the booking (Member 2) and charged (Member 3).
**Claims** owns accident reports and traffic fines: a customer reports damage, staff review and decide, and an approved claim is
charged through Payments. My real-time feature is **HTTP short polling**: the claim page asks for the status every 10 s until it is final.

## 2. Architecture

```
Browser / Next.js ──► API Gateway :8080 ──► insurance-service :3010 ──► MongoDB insurance_db
                         (JWT, roles)          ├─► Booking  (Member 2): GET /internal/bookings/:id, POST /internal/bookings/:id/extras
                                               └─► Payments (Member 3): POST /internal/payments/charges   (reason addon:CODE)
                                      ──► claims-service :3011 ──► MongoDB claims_db
                                               ├─► Booking  (Member 2): GET /internal/bookings/:id   (owner, vehicle, status, cover)
                                               └─► Payments (Member 3): POST /internal/payments/charges   (fine:<reason>, deductible:damage)
```

The two services never read each other's database. Claims learns which cover a customer bought from the booking's `extras`
(which Insurance wrote there), so the services stay independent.

## 3. Database schemas

**insurance_db.addons** (the 5 standard add-ons are inserted on first start; existing prices are never overwritten)

| Field | Type | Rules |
|---|---|---|
| code | string | **unique**: `CDW`, `SCDW`, `CHILD_SEAT`, `GPS`, `EXTRA_DRIVER` |
| name, description | string | |
| type | string | `insurance` or `extra` |
| pricePerDay | number | whole EGP, ≥ 0 |

**insurance_db.attachments**

| Field | Type | Rules |
|---|---|---|
| bookingId, customerId | string | ids from other services (no Mongo reference across databases) |
| code | string | one of the add-on codes; **unique together with bookingId** (an add-on can't be bought twice) |
| days | number | rental days of the booking (every started 24 h, at least 1) |
| total | number | pricePerDay × days, whole EGP, price fixed at purchase |
| chargeId | string | the payment id returned by Payments |

**claims_db.claims**

| Field | Type | Rules |
|---|---|---|
| bookingId, customerId, vehicleId | string | copied from the booking (Member 2) |
| type | string | `damage` or `traffic_fine` |
| description, photoUrls[] | string | photos are http(s) URLs, max 10 |
| amount | number | assessed damage or the fine, whole EGP |
| deductible | number | most the customer pays for damage: 10,000 (no cover), 3,000 (CDW), 0 (SCDW); 0 for fines |
| fineReason | string | fines only, e.g. `speeding` → payment reason `fine:speeding` |
| status | string | `submitted`, `under_review`, `approved`, `rejected`, `charged` |
| adjusterId, decisionNote | string | the reviewing staff member and their note |
| chargedAmount, chargeId | number, string | what Payments was asked for, and its id |
| charging | boolean | only while a charge is running (double-charge lock) |
| history[] | { status, at, by, note } | one entry per status change |
| createdAt, updatedAt | date | `updatedAt` is what the poller compares |

## 4. Endpoints

Paths as the browser calls them (the gateway drops `/api`).

| Who | Method and path | What it does |
|---|---|---|
| Public | `GET /api/insurance/addons` | the catalog with prices per day |
| Public | `GET /api/insurance/quote?codes=CDW,GPS&days=3` | `{ days, items[], total, currency: 'EGP' }` (CDW+SCDW together: 400) |
| Customer | `POST /api/insurance/attach { bookingId, codes[] }` | own booking, status pending / confirmed / ready; adds extras and charges them |
| Customer | `GET /api/insurance/bookings/:bookingId` | add-ons bought for a booking |
| Staff/admin | `PATCH /api/insurance/addons/:code { pricePerDay?, name?, description? }` | change the catalog |
| Customer | `POST /api/claims { bookingId, description, photoUrls? }` | report damage (booking ready / active / completed) |
| Customer | `GET /api/claims?status=&type=&bookingId=&page=&limit=` | my claims (staff/admin: all) |
| Customer | `GET /api/claims/:id` | one claim with history (someone else's: 404) |
| Customer | `GET /api/claims/:id/status` | **the poll**: `{ status, updatedAt }` |
| Staff/admin | `POST /api/claims/fines { bookingId, reason, amount, description }` | file a traffic ticket |
| Staff/admin | `PATCH /api/claims/:id/review` | submitted → under_review |
| Staff/admin | `PATCH /api/claims/:id/decision { decision: approved \| rejected, amount?, note? }` | approved → charged through Payments |
| Staff/admin | `PATCH /api/claims/:id/charge` | retry the charge if Payments was down at approval |

Example:

```
GET /api/insurance/quote?codes=CDW,GPS&days=3
→ { "success": true, "data": { "days": 3, "total": 600, "currency": "EGP",
     "items": [ { "code": "CDW", "pricePerDay": 150, "days": 3, "total": 450, ... }, { "code": "GPS", ..., "total": 150 } ] } }

PATCH /api/claims/66f.../decision { "decision": "approved", "amount": 4500, "note": "Photos match" }   (booking had CDW)
→ { "success": true, "data": { "status": "charged", "amount": 4500, "deductible": 3000, "chargedAmount": 3000, ... } }
```

Errors use the shared format, e.g. `409 INVALID_STATUS_CHANGE "A submitted claim cannot become approved"`,
`409 ADDON_ALREADY_ATTACHED`, `409 BOOKING_LOCKED`, `403 NOT_YOUR_BOOKING`, `400 AMOUNT_REQUIRED`.

No internal endpoints: the work order lists none that teammates need from me.

## 5. Real-time feature: HTTP short polling (claim and fine status)

**Why short polling here:** a claim changes status a few times over hours or days, decided by a person. Holding a connection open
(long poll, SSE, WebSocket) for that is wasteful; a cheap request every 10 s is simple, works through every proxy and is
stateless on the server.

**Flow**

1. `/dashboard/claims` opens a claim and loads it once (`GET /api/claims/:id`).
2. While the status is `submitted` or `under_review`, `setInterval` calls `GET /api/claims/:id/status` every 10 s.
3. The endpoint is kept tiny: one lookup by primary key, 3 fields projected, `lean()` (no document object), response
   `{ status, updatedAt }`. The gateway never rate-limits it.
4. When `status` or `updatedAt` differs from what the page shows, the page reloads the full claim once.
5. At `approved`, `rejected` or `charged` the effect no longer arms the timer: polling stops. The page says
   "Live: checking every 10 s (last check …)" or "Final status: no more checks".

**On approval:** claims-service charges Payments (Member 3) and moves the claim to `charged` in the same request, so the customer
normally sees `charged` directly. Damage is charged `min(amount, deductible)` with reason `deductible:damage`; a fine is charged in
full with reason `fine:<reason>`; a 0 EGP charge (SCDW) needs no payment.

**Safety:** every status change is one atomic `findOneAndUpdate` that only matches a claim in a status allowed to move
(two adjusters can't both decide). A `charging` lock stops a double click or a retry from charging twice. If Payments fails,
the claim stays `approved` and staff get `CHARGE_FAILED` with a "Retry charge" button.

**Test steps**

1. Submit a claim on `/dashboard/claims` and open it: status shows Submitted.
2. As staff (Postman or another browser), `PATCH /review`, then `PATCH /decision { approved, amount }`: within 10 s the page
   updates without a reload.
3. Browser DevTools → Network: one `status` request every 10 s, and none after the final status.

## 6. Next.js pages

| Route | Rendering | Why |
|---|---|---|
| `/insurance/coverage-guide` | **SSG** | fixed text (what each cover pays, what is never covered): built once, same HTML for everyone |
| `/insurance/plans` | **ISR**, `revalidate = 300` | prices change rarely: served from cache, rebuilt in the background at most every 5 min. If the backend is down at build time it shows a notice instead of failing the build. It also hosts a small client form to add add-ons to a booking |
| `/insurance/quote?codes=&days=` | **SSR**, `dynamic = 'force-dynamic'` | the answer depends on the query string and today's prices: computed per request; a plain GET form keeps the choice in the URL |
| `/dashboard/claims` | **CSR** | private and live: report damage, follow the claim by short polling; staff file fines, review, approve / reject, retry a charge |

## 7. NestJS building blocks

| Block | Where |
|---|---|
| Controller | `insurance/insurance.controller.ts` (`InsuranceController`), `claims/claims.controller.ts` (`ClaimsController`) |
| Service | `insurance/insurance.service.ts`, `claims/claims.service.ts` |
| Module | `insurance/insurance.module.ts`, `claims/claims.module.ts`, both `app.module.ts` |
| Pipe | `ParseObjectIdPipe` on every id param (bad id → 400), plus the global `ValidationPipe`; `@Transform` in `QuoteQuery` parses `?codes=` |
| Interceptor | `common/logging.interceptor.ts` (method, path, status, time of every request) in both services |
| DTO | `insurance/dto.ts` (`QuoteQuery`, `AttachDto`, `UpdateAddonDto`), `claims/dto.ts` (`CreateClaimDto`, `CreateFineDto`, `DecisionDto`, `ListClaimsQuery`) |
| Guard | `common/roles.guard.ts` (`RolesGuard` + `@Roles(...)`): staff/admin only for fines, review, decision and catalog changes |

Business rules are in plain functions (`insurance/rules.ts`, `claims/rules.ts`) so they are unit-tested without a database.

## 8. Integration with teammates

| Direction | Call | Purpose |
|---|---|---|
| Insurance → **Booking (Member 2)** | `GET /internal/bookings/:id` | owner, status (pending / confirmed / ready) and dates (days) |
| Insurance → **Booking (Member 2)** | `POST /internal/bookings/:id/extras { code, name, total }` | record each add-on on the booking |
| Insurance → **Payments (Member 3)** | `POST /internal/payments/charges { bookingId, customerId, amount, reason: 'addon:CDW' }` | charge the add-on |
| Claims → **Booking (Member 2)** | `GET /internal/bookings/:id` | owner, vehicle, status, and the cover in `extras` (deductible) |
| Claims → **Payments (Member 3)** | `POST /internal/payments/charges { ..., reason: 'fine:speeding' \| 'deductible:damage' }` | charge an approved claim |

Each call lives in one client class (`insurance/clients.ts`, `claims/clients.ts`). Until Members 2 and 3 are deployed, start my
services with `STUB_TEAMMATES=true`: the clients then return sample data in exactly the contract's shape (a booking owned by the
caller, a `pending` charge). Removing the variable switches to the real calls; nothing else changes.

If Booking refuses an extra, the attachment is removed so the customer can retry. If Payments fails after the extra was added,
the error is logged and returned (shortcut: a production system would retry from a queue).

## 9. Environment variables

| Name | Service | Value |
|---|---|---|
| `MONGODB_URI` | both | the team Atlas cluster |
| `MONGODB_DB` | both | `insurance_db` / `claims_db` |
| `INTERNAL_SECRET` | both | shared team secret |
| `PORT` | both | set by Render (local 3010 / 3011) |
| `BOOKING_SERVICE_URL` | both | Member 2's booking-service (default `http://localhost:3004`) |
| `PAYMENTS_SERVICE_URL` | both | Member 3's payments-service (default `http://localhost:3006`) |
| `STUB_TEAMMATES` | both | `true` only until Members 2 and 3 are deployed |
| `INSURANCE_SERVICE_URL`, `CLAIMS_SERVICE_URL` | gateway | my two Render URLs |

## 10. Testing, deployment, screenshots

- **Unit tests** (`npm test -w services/insurance-service -w services/claims-service`): rental days, code parsing, quote maths,
  CDW/SCDW conflict, attach (owner, staff, locked booking, duplicate, undo when Booking refuses); claim transitions, deductible by
  cover, charge amounts, approve-before-review 409, approve → charge → charged, amount required, Payments down → CHARGE_FAILED,
  no double charge, poller hides other customers' claims and returns only `{ status, updatedAt }`.
  **23 tests, all passing.**
- **Postman:** `docs/postman/m5.postman_collection.json`, 31 requests with status / code checks (customer and staff flows,
  401/403/400/409 cases, the poll, fine flow, direct call without the internal secret). Run with newman through the gateway
  against MongoDB Atlas: **31 requests, 53 assertions, 0 failures** (average response 136 ms).
- **Short-polling test steps (in a real browser, against Atlas):** (1) a submitted claim showed *Submitted* and started polling;
  (2) staff set under_review, then approved 4,500 EGP of damage: the page changed to *Under review* and then *Charged*
  (3,000 EGP, the CDW deductible) by itself, without a reload; (3) the browser's resource timings showed `/status` requests
  exactly 10.0 s apart, and no new request in the 22 s after the final status.
- **Website build:** `next build` passes; the route table confirms the modes (coverage guide static, plans revalidate 5 min,
  quote dynamic, dashboard client).
- **Run locally:** `npm run dev -- gateway auth insurance claims web` (add `STUB_TEAMMATES=true` to `.env` while Members 2 and 3 are not ready).
- **Deployed URLs:** _to add after deployment (insurance-service, claims-service on Render)._

### Screenshots (local, against Atlas, `STUB_TEAMMATES=true`)

| Page | Screenshot |
|---|---|
| SSG `/insurance/coverage-guide` | ![coverage guide](m5-screenshots/1-coverage-guide-ssg.png) |
| ISR `/insurance/plans` | ![plans](m5-screenshots/2-plans-isr.png) |
| SSR `/insurance/quote?codes=CDW&codes=GPS&days=3` | ![quote](m5-screenshots/3-quote-ssr.png) |
| CSR `/dashboard/claims`, customer: claim submitted, polling every 10 s | ![polling](m5-screenshots/4-claim-customer-polling.png) |
| CSR `/dashboard/claims`, staff: decision form | ![staff decision](m5-screenshots/5-staff-decision.png) |
| CSR `/dashboard/claims`, staff: approved and charged (min(4,500, 3,000 deductible)) | ![staff charged](m5-screenshots/6-staff-charged.png) |
| CSR `/dashboard/claims`, customer: final status, polling stopped | ![customer charged](m5-screenshots/7-claim-customer-charged.png) |
