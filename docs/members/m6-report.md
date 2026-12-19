# Member 6 report: Reviews & Loyalty

## 1. Overview

Two NestJS microservices that let customers rate their trips and earn rewards for them:

| Service | Folder | Port | Database | Through the gateway |
|---|---|---|---|---|
| reviews-service | `services/reviews-service` | 3012 | `reviews_db` | `/api/reviews` |
| loyalty-service | `services/loyalty-service` | 3013 | `loyalty_db` | `/api/loyalty` |

**Reviews** owns *what renters think*: one review per finished trip (car rating + branch rating + comment), averages per
car and per branch, and a "top rated" ranking. Fleet (Member 1) shows the car rating from it.
**Loyalty** owns *what a trip earns*: points (`floor(total / 10)`), the tier (bronze / silver / gold), alerts, and the
real-time feed that pushes points and tier upgrades to the customer's open dashboard.
My real-time feature is **Server-Sent Events (SSE)**.

## 2. Architecture

```
Browser / Next.js ──► API Gateway :8080 ──► reviews-service :3012 ──► MongoDB reviews_db
                         (JWT, roles)   │        │  ├─► Booking (Member 2): GET /internal/bookings/:id        (verified renter)
                                        │        │  └─► loyalty-service: POST /internal/notifications          (thank-you alert, fire-and-forget)
                                        │        ▲
                                        │        └── Fleet (Member 1): GET /internal/reviews/vehicles/:id/summary
                                        │
                                        └──────► loyalty-service :3013 ──► MongoDB loyalty_db
                                                     │  ├─► Booking (Member 2): GET /internal/bookings/:id     (completed? total?)
                                                     │  └─► Payments (Member 3): GET /internal/payments?bookingId=   (captured?)
                                                     ▲
                                                     └── Booking (Member 2): POST /internal/loyalty/trip-completed
```

Each service has its own database; neither reads the other's collections, they only talk over HTTP with the internal secret.

## 3. Database schemas

**reviews_db.reviews**

| Field | Type | Rules |
|---|---|---|
| bookingId | string | required, **unique** (one review per trip) |
| customerId | string | required, indexed (the reviewer, from the token) |
| vehicleId, branchId | string | required, **copied from the booking**, never from the request |
| carRating, branchRating | number | whole numbers 1-5 |
| comment | string | optional, trimmed, up to 1000 characters |
| createdAt | date | automatic |

Indexes `{ vehicleId, createdAt }` and `{ branchId, createdAt }` (the public lists, newest first, and the averages).

**loyalty_db.accounts**

| Field | Type | Rules |
|---|---|---|
| customerId | string | required, **unique** (one account per customer, created by the first award) |
| points | number | at least 0 |
| tier | string | `bronze`, `silver`, `gold` (default `bronze`) |
| history | `[{ type: 'trip', points, bookingId, at }]` | one line per booking: this is what makes an award happen only once |
| createdAt, updatedAt | date | automatic |

**loyalty_db.alerts**

| Field | Type | Rules |
|---|---|---|
| userId | string | required; index `{ userId, createdAt }` |
| type, title, message | string | required (`points.earned`, `tier.upgraded`, `review.thanks`, ...) |
| read | boolean | default `false` |
| createdAt | date | automatic |

Ids of other services' records (booking, car, branch, customer) are plain strings, not Mongo references, because they live in other databases.

## 4. Endpoints

**Public** (no login; Next.js builds pages from them)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/reviews/vehicles/:vehicleId?page=&limit=` | `{ vehicleId, average, count, reviews[], page, limit, totalPages }`, newest first |
| GET | `/api/reviews/branches/:branchId?page=&limit=` | same shape with `branchId` and the branch rating |
| GET | `/api/reviews/top?limit=5&minReviews=1` | `{ vehicles: [{ vehicleId, average, count }], branches: [{ branchId, average, count }] }`, best average first, more reviews win a tie |

**Customer** (admin and staff get 403, guests 401)

| Method | Path | Rule |
|---|---|---|
| POST | `/api/reviews` `{ bookingId, carRating, branchRating, comment? }` | the booking must be the caller's (403 `NOT_YOUR_BOOKING`), `completed` (409 `BOOKING_NOT_COMPLETED`), and not reviewed yet (409 `ALREADY_REVIEWED`) |
| GET | `/api/reviews/mine?page=&limit=` | my reviews, paginated |
| GET | `/api/loyalty/me` | `{ customerId, points, tier, nextTier: { tier, pointsNeeded } \| null, history[], unreadAlerts }`; no account yet = 0 points (a read creates nothing) |
| GET | `/api/loyalty/me/alerts?unread=&page=&limit=` | my alerts, newest first, paginated |
| PATCH | `/api/loyalty/me/alerts/:id/read` | only my own alert; someone else's is 404 (its existence is not revealed) |
| GET | `/api/loyalty/feed` | the SSE stream (section 5) |

**Admin**

| Method | Path | Rule |
|---|---|---|
| DELETE | `/api/reviews/:id` | moderation; 404 if missing |

**Internal** (service to service, needs `x-internal-secret`; the gateway never forwards `/internal`)

| Method | Path | Contract |
|---|---|---|
| GET | `/internal/reviews/vehicles/:vehicleId/summary` | `{ vehicleId, average, count }` (a car with no reviews is `{ 0, 0 }`, not an error) |
| POST | `/internal/loyalty/trip-completed` `{ bookingId, customerId }` | `{ pointsAwarded, tier }`, idempotent per booking |
| POST | `/internal/notifications` `{ userId, type, title, message }` | saves the alert and pushes it live (optional, fire-and-forget) |

**Points and tiers** (agreed by the team): points = `floor(trip total / 10)`; bronze 0+, silver 500+, gold 1500+.

Example:

```http
POST /internal/loyalty/trip-completed
x-internal-secret: <INTERNAL_SECRET>
{ "bookingId": "6750f0c2a1b2c3d4e5f61388", "customerId": "6750f0c2a1b2c3d4e5f6000a" }

200 { "success": true, "data": { "pointsAwarded": 500, "tier": "silver" } }
409 { "success": false, "error": { "code": "PAYMENT_NOT_CAPTURED", "message": "No captured payment for this booking: points are awarded after the payment" } }
```

## 5. Real-time feature: Server-Sent Events (live points and alerts)

**Problem:** right after checkout the customer should *see* the points arrive and the tier change, without refreshing.

**Flow**

1. The dashboard opens `new EventSource(GATEWAY + '/api/loyalty/feed?token=' + accessToken)` (browsers cannot set headers on
   EventSource, so the gateway accepts `?token=` for SSE). The gateway verifies the token and forwards `x-user-id`.
2. loyalty-service answers with `Content-Type: text/event-stream` and first sends `connected`.
3. Booking (Member 2) calls `POST /internal/loyalty/trip-completed` when a booking becomes `completed`. I check that the
   booking is the customer's and completed, that one of its payments is `captured`, then add `floor(total / 10)` points.
4. The service pushes events into an RxJS `Subject`. Every open stream is an Observable that filters for **its own user**, so
   one customer never sees another's events.
5. The page shows a banner per event and refreshes its numbers.

| Event | Data | When |
|---|---|---|
| `connected` | `{ userId }` | the stream opened |
| `points.earned` | `{ points, total, bookingId }` | points were added |
| `tier.upgraded` | `{ from, to }` | a threshold was crossed (can jump two tiers) |
| `alert` | `{ id, type, title, message }` | any alert was saved (also from `POST /internal/notifications`) |
| `heartbeat` | `{ at }` | **every 10 s**, so the gateway never sees 60 s of silence (the work order asks for at most 15 s) |

**Correctness details**

- **Idempotent:** the award is *one atomic MongoDB update* `findOneAndUpdate({ customerId, 'history.bookingId': { $ne: bookingId } }, { $inc, $push }, { upsert })`. If the booking is already in the history the filter does not match, so nothing is added; the repeat call is answered with the original `pointsAwarded`. Two simultaneous calls: the loser hits the unique `customerId` index (11000) and returns the winner's result. Tested.
- **Tier upgrade is computed from the points** (`tierFor(points - awarded)` vs `tierFor(points)`), not from the stored tier, so a race cannot produce a wrong or duplicate upgrade event.
- A failure while saving or pushing an alert is logged but never undoes the points.
- The browser reconnects by itself after 3 s **with a fresh token** (the automatic EventSource retry would reuse an expired URL).

**Why SSE and not WebSockets:** the data only flows server → browser, EventSource reconnects and works through the gateway
with plain HTTP, and there is no extra library. (If the TA asks for WebSockets, the same `FeedService` would feed a Socket.IO gateway on `/loyalty/socket.io`.)

**Limit:** the Subject lives inside one process, so this needs a single loyalty-service instance (true on Render free). With several instances the events would go through Redis pub/sub or MongoDB change streams.

**Test steps:** (1) log in as a customer and open `/dashboard/loyalty` (the dot says *Live*); (2) call `trip-completed`
(Postman folder 2, or Booking completes a trip): a **points banner** appears instantly; (3) cross 500 points: a
**tier-upgrade banner** appears and the tier changes.

## 6. Next.js pages

| Route | Rendering | Why |
|---|---|---|
| `/loyalty/how-it-works` | **SSG** | a fixed explanation (tiers, points rules, rewards); built once at build time, the same HTML for everyone |
| `/reviews/cars/[vehicleId]` | **ISR**, `revalidate = 60` | a car's reviews change slowly; served from cache and rebuilt in the background at most every 60 s. `generateStaticParams` returns `[]`, so pages are generated on their first visit and the build needs no backend |
| `/reviews/top` | **SSR**, `dynamic = 'force-dynamic'` | "top rated right now": fetched on every request (`cache: 'no-store'`) |
| `/dashboard/loyalty` | **CSR** | private, per customer and live: points, tier, progress bar, alerts, history, the SSE banners, and a form to review a finished trip |

The SSE hook is `app/dashboard/loyalty/live-feed.ts`. Reviews are written from the dashboard page (`my-reviews.tsx`) and read on the public pages.
`npm run build -w apps/web` lists the four routes as static (SSG, CSR shell), `●` (ISR) and `ƒ` (SSR).

## 7. NestJS building blocks

| Block | reviews-service | loyalty-service |
|---|---|---|
| Controller | `reviews/reviews.controller.ts` (`ReviewsController`, `InternalReviewsController`) | `loyalty/loyalty.controller.ts` (`LoyaltyController` with the `@Sse` route, `InternalLoyaltyController`) |
| Service | `reviews/reviews.service.ts` | `loyalty/loyalty.service.ts`, `loyalty/feed.service.ts` |
| Module | `reviews/reviews.module.ts`, `app.module.ts` | `loyalty/loyalty.module.ts`, `app.module.ts` |
| Pipe | **my own** `common/parse-limit.pipe.ts` (`?limit=`, `?minReviews=`), `ParseObjectIdPipe` on every id, global `ValidationPipe` | `ParseObjectIdPipe` on the alert id, global `ValidationPipe` |
| Interceptor | `common/logging.interceptor.ts` (method, path, status, time) | `common/logging.interceptor.ts` (same, and SSE-aware: logs when a stream opens and closes) |
| DTO | `reviews/dto.ts` (`CreateReviewDto`, `ReviewListQuery`) | `loyalty/dto.ts` (`TripCompletedDto`, `NotificationDto`, `AlertsQuery`) |
| Guard | `common/roles.guard.ts` (`RolesGuard` + `@Roles(...)`): customer-only writes, admin-only delete | `common/roles.guard.ts`: the whole `/loyalty` controller is customer-only |

Also shared and used: `InternalSecretGuard` (global guard), `ResponseInterceptor`, `AllExceptionsFilter`, `PaginationQueryDto` / `Paginated`.

## 8. Integration with teammates

| Direction | Call | Purpose |
|---|---|---|
| Reviews → **Booking (Member 2)** | `GET /internal/bookings/:id` | verified renter: the booking is the caller's and `completed`; car and branch come from it |
| Loyalty → **Booking (Member 2)** | `GET /internal/bookings/:id` | the booking is completed; its `total` gives the points |
| Loyalty → **Payments (Member 3)** | `GET /internal/payments?bookingId=` | points only if at least one payment is `captured` |
| **Booking (Member 2)** → Loyalty | `POST /internal/loyalty/trip-completed` | after checkout (booking `completed`) |
| **Fleet (Member 1)** → Reviews | `GET /internal/reviews/vehicles/:id/summary` | rating on the car page |
| Reviews → Loyalty (mine) | `POST /internal/notifications` | a thank-you alert after a review; if loyalty is down the review is still saved |

**Stubs.** Each teammate call lives in one small client class (`clients.ts`). While `BOOKING_SERVICE_URL` / `PAYMENTS_SERVICE_URL`
are **not set**, the client answers with sample data in exactly the contract shape (a completed, paid trip), so the whole flow can be
tried before Member 2 and 3 are ready, and the switch to the real service changes nothing else: set the variable on Render.
The stub is automatic only when the URL is missing (`BOOKING_STUB=true|false` / `PAYMENTS_STUB=true|false` force it either way) and logs a warning at startup.
Stub rule for loyalty: the trip total is the **last 4 hex digits of the booking id** (`…0064` = 100 EGP = 10 points, `…1388` = 5000 EGP = 500 points, `…3a98` = 15000 EGP = 1500 points).
**Never leave a production deployment without these URLs**, or any booking would look completed and paid.

## 9. Environment variables

| Name | Service | Value |
|---|---|---|
| `MONGODB_URI` | both | the team Atlas cluster |
| `MONGODB_DB` | both | `reviews_db` / `loyalty_db` |
| `INTERNAL_SECRET` | both | shared team secret |
| `PORT` | both | set by Render (local 3012 / 3013) |
| `BOOKING_SERVICE_URL` | both | URL of Member 2's booking-service (unset = sample stub) |
| `PAYMENTS_SERVICE_URL` | loyalty | URL of Member 3's payments-service (unset = sample stub) |
| `LOYALTY_SERVICE_URL` | reviews | URL of loyalty-service for the thank-you alert (default `http://localhost:3013`) |
| `BOOKING_STUB`, `PAYMENTS_STUB` | optional | `true` / `false` to force the stub on or off |
| `REVIEWS_SERVICE_URL`, `LOYALTY_SERVICE_URL` | gateway | my two Render URLs |
| `REVIEWS_SERVICE_URL` | fleet (Member 1) | URL of reviews-service for the rating on the car page |
| `NEXT_PUBLIC_GATEWAY_URL` | website | the gateway URL (SSE connects to it) |

## 10. Testing, deployment, screenshots

- **Unit tests** (`npm test -w services/reviews-service -w services/loyalty-service`): **71 tests**.
  - Reviews: ownership (403), booking status (409 for each of pending / confirmed / ready / active / cancelled), one review per trip (including the unique-index race), averages and rounding, top ranking pipeline, moderation, role guard, limit pipe, fire-and-forget notification, booking stub shape.
  - Loyalty: points and tier boundaries (499 / 500 / 1499 / 1500), award in one atomic update, idempotency, simultaneous-call race, tier upgrade (also bronze to gold), no points for an unpaid / refunded / failed payment or a non-completed booking, other customer's booking, alert ownership, feed isolation between users, heartbeat, stub shapes.
- **HTTP-level tests** (`src/http.spec.ts` in each service): the real Nest app on a random port with the real validation pipe, guards, error filter and response wrapper (only MongoDB is mocked): status codes 400 / 401 / 403 / 404 / 409, the exact internal contracts, and a **real SSE connection**: `points.earned`, `tier.upgraded` and `alert` arrive in under a second for the right user only.
- **Web:** `next build` compiles and type-checks all four pages; `eslint` is clean on my folders.
- **Postman:** `docs/postman/m6.postman_collection.json`, 34 requests with expected status checks (setup, reviews, loyalty including the internal calls and the 401 / 403 / 404 / 409 cases).
- **Not yet done (needs the team's Atlas cluster and Render):** the end-to-end run through the gateway against MongoDB, the Postman run, deployment, and the SSE test on the deployed gateway.
- **Deployed URLs:** _to add after deployment (reviews-service, loyalty-service on Render)._
- **Screenshots:** _to add: /loyalty/how-it-works, /reviews/cars/[id], /reviews/top, /dashboard/loyalty before and after the points banner and the tier banner._
