# Member 2 report: Booking & Pricing

## 1. Overview

Two NestJS microservices that manage vehicle reservations, booking lifecycles, and dynamic rental pricing:

| Service | Folder | Port | Database | Through the gateway |
|---|---|---|---|---|
| booking-service | `services/booking-service` | 3004 | `booking_db` | `/api/bookings` |
| pricing-service | `services/pricing-service` | 3005 | `pricing_db` | `/api/pricing` |

- `pricing-service` computes quotes in whole EGP using daily base rates, Friday/Saturday weekend multipliers, active seasonal multipliers, and promo coupons.
- `booking-service` coordinates reservations with Fleet (Member 1), Pricing (Member 2), Payments (Member 3), and Loyalty (Member 6), and streams live status updates using **Server-Sent Events (SSE)**.

## 2. Architecture

```
Browser / Next.js ──► API Gateway :8080 ──► booking-service :3004 ──► pricing-service :3005
                         (JWT, roles, SSE)       │   │   │             └─► MongoDB pricing_db
                                                 │   │   └─► fleet-service :3002 (reserve/rent/free)
                                                 │   └─► payments-service :3006 (deposit/refund)
                                                 ├─► loyalty-service :3013 (trip-completed)
                                                 └─► MongoDB booking_db
```

Each service owns its own MongoDB database (`booking_db` and `pricing_db`) and communicates over HTTP using `internalRequest()` with `x-internal-secret`.

## 3. Database schemas

**booking_db.bookings**

| Field | Type | Rules |
|---|---|---|
| customerId, vehicleId, branchId | string | required, indexed |
| startDate, endDate | Date | required |
| status | string | `pending`, `confirmed`, `ready`, `active`, `completed`, `cancelled` |
| quote | `{ days, subtotal, discount, total }` | whole EGP |
| extras | `{ code, name, total }[]` | default `[]` |
| total | number | `quote.total + sum(extras.total)` |
| couponCode | string | optional |
| statusHistory | `{ status, at, message? }[]` | appended on every transition |

**pricing_db.seasons / pricing_settings / coupons**

| Collection | Fields | Rules |
|---|---|---|
| `seasons` | `name`, `from`, `to`, `multiplier` | unique `name`, `multiplier >= 0.1` |
| `pricing_settings` | `key`, `value` | `weekend_multiplier` defaults to `1.2` |
| `coupons` | `code`, `percentOff` / `amountOff`, `validFrom`, `validTo`, `maxUses`, `used`, `active` | unique upper-case `code` |

## 4. Endpoints

**Pricing (Public & Admin)**

| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/api/pricing/quote?vehicleId=&from=&to=&coupon=` | Public | Fetches vehicle rate from Fleet and returns breakdown |
| GET | `/api/pricing/promos` | Public | Active seasons, coupons, and weekend multiplier |
| POST / PATCH | `/api/pricing/seasons` / `/api/pricing/seasons/:id` | Admin | Manage seasonal multipliers |
| POST / PATCH | `/api/pricing/coupons` / `/api/pricing/coupons/:id` | Admin | Manage discount coupons |

**Bookings (Customer & Staff)**

| Method | Path | Access | Notes |
|---|---|---|---|
| POST | `/api/bookings` | Customer | Checks availability, quotes, reserves car, creates deposit |
| GET | `/api/bookings` | Customer / Staff | Own bookings for customers; all bookings for staff/admin |
| GET | `/api/bookings/:id` | Owner / Staff | Booking details |
| PATCH | `/api/bookings/:id/cancel` | Owner / Staff | Allowed for `pending`, `confirmed`, `ready`; frees car and refunds if paid |
| PATCH | `/api/bookings/:id/status` | Staff / Admin | `ready` -> `active` (car `rented`) -> `completed` (car `available` + Loyalty) |
| GET | `/api/bookings/:id/events` | Owner / Staff | SSE live status tracker |

**Internal (service-to-service)**

| Method | Path | Caller / Purpose |
|---|---|---|
| POST | `/internal/pricing/quote` | `booking-service`: `{ dailyRate, category, startDate, endDate, couponCode? }` |
| GET | `/internal/bookings/:id` | Insurance (5), Reviews (6), Loyalty (6) |
| PATCH | `/internal/bookings/:id/status` | Payments (3): `{ status: 'confirmed' }` (`pending -> confirmed` only) |
| POST | `/internal/bookings/:id/extras` | Insurance (5): `{ code, name, total }` |

## 5. Real-time feature: Server-Sent Events (SSE)

- **Endpoint:** `GET /bookings/:id/events` decorated with `@Sse()` in `BookingsController`.
- **Flow:**
  1. Browser connects via `new EventSource(GATEWAY + '/api/bookings/' + id + '/events?token=' + accessToken)`.
  2. Server verifies ownership or `staff`/`admin` role, then emits the current status immediately.
  3. Every transition (`confirmed`, `ready`, `active`, `completed`, `cancelled`) pushes `{ status, at, message }` through an RxJS `Subject` in `BookingEventsService`.
  4. A heartbeat event (`type: 'heartbeat'`) is emitted every **15 s** so the gateway does not close idle connections (60 s limit).
  5. The stream completes automatically once the booking reaches `completed` or `cancelled`.
- **Test steps:** (1) Create a booking and open `/dashboard/bookings/[id]`, (2) confirm via internal route (`PATCH /internal/bookings/:id/status`), (3) advance `ready` -> `active` -> `completed` as staff and watch each step update live.

## 6. Next.js pages

| Route | Mode | File | Purpose |
|---|---|---|---|
| `/bookings/cancellation-policy` | **SSG** | `apps/web/app/bookings/cancellation-policy/page.tsx` | Static rental rules and cancellation policy |
| `/deals` | **ISR** | `apps/web/app/deals/page.tsx` | Active seasons and coupons (`revalidate = 300`) |
| `/search` | **SSR** | `apps/web/app/search/page.tsx` | Available cars with live per-request quotes (`dynamic = 'force-dynamic'`) |
| `/dashboard/bookings` & `/dashboard/bookings/[id]` | **CSR** | `apps/web/app/dashboard/bookings/page.tsx`, `[id]/page.tsx` | Bookings list, actions, and live SSE status tracker |

## 7. NestJS building blocks

| Block | `booking-service` | `pricing-service` |
|---|---|---|
| Controller | `src/bookings/bookings.controller.ts` | `src/pricing/pricing.controller.ts` |
| Service | `src/bookings/bookings.service.ts`, `booking-events.service.ts` | `src/pricing/pricing.service.ts` |
| Module | `src/bookings/bookings.module.ts`, `src/app.module.ts` | `src/pricing/pricing.module.ts`, `src/app.module.ts` |
| Pipe | `src/common/parse-object-id.pipe.ts` | `src/common/parse-object-id.pipe.ts` |
| Interceptor | `src/common/logging.interceptor.ts` | `src/common/logging.interceptor.ts` |
| DTO | `src/bookings/dto.ts` | `src/pricing/dto.ts` |
| Guard | `src/common/roles.guard.ts` | `src/common/roles.guard.ts` |

## 8. Integration

| Direction | Endpoint | Purpose |
|---|---|---|
| Pricing → Fleet (M1) | `GET /internal/vehicles/:id` | Daily rate and category for public quotes |
| Booking → Fleet (M1) | `GET /internal/vehicles/:id`, `PATCH /internal/vehicles/:id/status` | Availability check and `reserved` / `rented` / `available` locks |
| Booking → Pricing (M2) | `POST /internal/pricing/quote` | Authoritative quote during booking creation |
| Booking → Payments (M3) | `POST /internal/payments/deposits`, `POST /internal/payments/refunds` | Deposit request and refund (stubbed fallback until M3 is live) |
| Booking → Loyalty (M6) | `POST /internal/loyalty/trip-completed` | Award points on completion (stubbed fallback until M6 is live) |
| M3 / M5 / M6 → Booking | `GET /internal/bookings/:id`, `PATCH /status`, `POST /extras` | Payment confirmation, insurance add-ons, verified review/loyalty checks |

## 9. Environment variables

| Name | Service | Value |
|---|---|---|
| `MONGODB_URI` | both | Team MongoDB Atlas URI or local MongoDB |
| `MONGODB_DB` | both | `booking_db` / `pricing_db` |
| `INTERNAL_SECRET` | both | Shared team secret |
| `PORT` | both | Set by Render (local `3004` / `3005`) |
| `FLEET_SERVICE_URL` | both | Fleet service URL (default `http://localhost:3002`) |
| `PRICING_SERVICE_URL` | booking | Pricing service URL (default `http://localhost:3005`) |
| `PAYMENTS_SERVICE_URL` | booking | Payments service URL (default `http://localhost:3006`) |
| `LOYALTY_SERVICE_URL` | booking | Loyalty service URL (default `http://localhost:3013`) |
| `BOOKING_SERVICE_URL`, `PRICING_SERVICE_URL` | gateway | Render URLs after deployment |

## 10. Testing, deployment, screenshots

- **Unit tests:** `npm test -w services/pricing-service -w services/booking-service`
- **Seed pricing data:** `npm run seed -w services/pricing-service`
- **Postman:** `docs/postman/m2.postman_collection.json`
- **Deployed URLs:** _to add after Render deployment._
- **Screenshots:** _to add: `/search`, `/deals`, `/bookings/cancellation-policy`, `/dashboard/bookings/[id]` live SSE tracker._
