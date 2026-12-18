# Member 3 report: Payments & Invoices

Student: ______ · ID: ______ · GitHub: ______

## 1. Overview

| Service | Folder | Port | Database | Through the gateway |
|---|---|---|---|---|
| payments-service | `services/payments-service` | 3006 | `payments_db` | `/api/payments`, `/api/webhooks` |
| invoices-service | `services/invoices-service` | 3007 | `invoices_db` | `/api/invoices` |

**Payments** records every payment (the rental total of a booking, and extra charges such as add-ons, fines and deductibles),
asks the payment provider to take the money, and reacts when the provider reports the result by **webhook**.
It also contains the **simulated provider** (a module that stands in for an outside gateway, see section 5).

**Invoices** issues one itemized invoice per captured payment, with the VAT breakdown and a number like `INV-2026-0001`,
and publishes the tax rates.

All amounts are whole Egyptian pounds (EGP). Prices include 14% VAT: the invoice splits the amount paid into subtotal + VAT.

## 2. Architecture

```
Browser / Next.js ──► API Gateway :8080 ──► payments-service :3006 ──► MongoDB payments_db
                         (JWT, roles)          ▲   │      │
                                               │   │      └─► invoices-service :3007 ──► MongoDB invoices_db   (my 2nd service)
   Booking (Member 2) ── POST /internal/payments/deposits, /refunds ──┘   │
   Insurance, Claims (Member 5) ── POST /internal/payments/charges ───────┤
   Loyalty (Member 6) ── GET /internal/payments?bookingId= ───────────────┤
                                                                          └─► Booking (Member 2): PATCH /internal/bookings/:id/status
   Simulated provider (inside payments-service) ── signed webhook ──► Gateway /api/webhooks/payments ──► payments-service
```

Each service has its own database; neither reads the other's collections. Service-to-service calls use `internalRequest()` and the internal secret.

## 3. API endpoints

The browser calls these as `/api/<path>` through the gateway. Responses use the team format `{ "success": true, "data": ..., "meta"? }`.

### payments-service

| Method | Path | Who | Purpose |
|---|---|---|---|
| GET | `/payments?page=&limit=` | logged in (admin sees all) | My payments |
| GET | `/payments/:id` | owner or admin | One payment with its event history |
| POST | `/webhooks/payments` | provider, signed | Payment result callback |
| POST | `/internal/payments/deposits` | Booking | Request the rental payment |
| POST | `/internal/payments/charges` | Insurance, Claims | Request an extra charge |
| POST | `/internal/payments/refunds` | Booking | Refund a booking's rental payment |
| GET | `/internal/payments?bookingId=` | Loyalty | Payments of a booking |
| GET | `/health` | anyone | Status |

```text
POST /internal/payments/deposits   {"bookingId":"b1","customerId":"u1","amount":900}
201 {"success":true,"data":{"id":"66f1...","status":"pending"}}

POST /internal/payments/charges    {"bookingId":"b1","customerId":"u1","amount":250,"reason":"Child seat add-on"}
201 {"success":true,"data":{"id":"66f2...","status":"pending"}}

POST /internal/payments/refunds    {"bookingId":"b1"}
201 {"success":true,"data":{"id":"66f1...","status":"captured"}}      (becomes "refunded" when the provider confirms)

GET /internal/payments?bookingId=b1
200 {"success":true,"data":[{"id":"66f1...","type":"rental","amount":900,"status":"captured"}]}

GET /api/payments
200 {"success":true,"data":[{"id":"66f1...","bookingId":"b1","type":"rental","amount":900,"currency":"EGP","status":"captured",
     "providerRef":"sim_...","refundRequested":false,"events":[{"type":"payment.requested","at":"..."},{"type":"deposit.captured","at":"..."}]}],
     "meta":{"page":1,"limit":20,"total":1,"totalPages":1}}

POST /api/webhooks/payments        header x-signature: <hex HMAC-SHA256 of the raw body>
{"id":"66f1...:capture","type":"deposit.captured","paymentId":"66f1...","amount":900,"at":"2026-12-17T20:00:00.000Z"}
200 {"success":true,"data":{"received":true}}          wrong signature: 401 UNAUTHORIZED     repeated event id: {"received":true,"duplicate":true}
```

### invoices-service

| Method | Path | Who | Purpose |
|---|---|---|---|
| GET | `/invoices?page=&limit=` | logged in (admin sees all) | My invoices |
| GET | `/invoices/:id` | owner or admin | Itemized receipt |
| GET | `/invoices/tax-rates` | **public** | Tax rates (feeds the ISR page) |
| POST | `/internal/invoices` | payments-service | Create the invoice of a payment (safe to repeat) |
| POST | `/internal/invoices/refunds` | payments-service | Mark an invoice as refunded (safe to repeat) |
| GET | `/health` | anyone | Status |

```text
GET /api/invoices/tax-rates
200 {"success":true,"data":{"currency":"EGP","pricesIncludeVat":true,"rates":[{"code":"VAT","name":"Value added tax","percent":14,"appliesTo":"Car rental payments and additional charges"}]}}

GET /api/invoices/66f3...
200 {"success":true,"data":{"id":"66f3...","number":"INV-2026-0001","paymentId":"66f1...","bookingId":"b1","customerId":"u1",
     "items":[{"description":"Car rental, booking b1","amount":789}],"subtotal":789,"vat":111,"total":900,"currency":"EGP","issuedAt":"...","refundedAt":null}}

POST /internal/invoices   {"paymentId":"66f1...","bookingId":"b1","customerId":"u1","type":"rental","amount":900}
201 the invoice above (the same one if called again for that payment)
```

## 4. Database schemas

**payments_db**
- `payments`: `bookingId`, `customerId`, `type` (rental | charge), `reason?`, `amount` (whole EGP), `status` (pending | captured | failed | refunded), `providerRef`, `events[{type, at}]`, `idempotencyKey` (unique, sparse), `fulfilledAt?`, `refundRequestedAt?`, `refundedAt?`, `createdAt`, `updatedAt`
- `webhookevents`: `eventId` (unique), `type`, `paymentId`, `createdAt`, `updatedAt`

**invoices_db**
- `invoices`: `number` (unique), `paymentId` (unique), `bookingId`, `customerId`, `items[{description, amount}]`, `subtotal`, `vat`, `total`, `issuedAt`, `refundedAt?`
- `counters`: `key` (unique, one per year), `value`

Status changes: `pending → captured | failed`, `captured → refunded`.

## 5. Real-time feature: webhooks

**Why webhooks:** the result of a card payment comes from an outside system, at a moment we do not control. With a webhook the provider calls us when it has the result, so we neither hold a connection open (SSE, WebSockets, long polling) nor ask again and again (polling).

**Event flow**
1. Booking calls `POST /internal/payments/deposits`. Payments saves a `pending` payment (one per booking: asking twice returns the same payment) and answers at once.
2. The simulated provider waits about 3 seconds (`PROVIDER_DELAY_MS`), then POSTs the event to `GATEWAY_URL/api/webhooks/payments` with `x-signature` = HMAC-SHA256 of the **raw body** using `PAYMENT_WEBHOOK_SECRET`.
3. The gateway lets `/api/webhooks/*` through without a token. `WebhookSignatureGuard` recomputes the HMAC over `req.rawBody` and compares with `timingSafeEqual`. A wrong signature gets **401** and nothing else runs.
4. The body is validated (`ProviderEventDto`). If the event id was already processed, the answer is `duplicate: true` and nothing happens.
5. `deposit.captured` / `charge.captured`: the payment goes `pending → captured` (only from pending), then the **invoice is created** in invoices-service, and for a rental payment the **booking is confirmed** in booking-service. `payment.failed`: `pending → failed`, and the booking can be paid again. `refund.settled`: `captured → refunded` and the invoice is marked refunded.
6. Only after all steps succeed is the event id stored. If a step fails (for example Booking is asleep) the answer is a 5xx, the provider sends the event again, and the missing steps run then.

| Event | Sent when | Effect |
|---|---|---|
| `deposit.captured` | rental payment succeeded | captured, invoice, booking confirmed |
| `charge.captured` | extra charge succeeded | captured, invoice |
| `payment.failed` | charge declined | failed |
| `refund.settled` | refund done | refunded |

Body: `{ id, type, paymentId, amount, at }`. Event ids depend only on the payment (`<paymentId>:capture`), so re-sending after a restart is always safe. A sweeper re-sends anything that is still waiting, so a restart of the free Render service loses nothing.

**How to test** (start `npm run dev -- gateway auth payments invoices`; add `PAYMENT_WEBHOOK_SECRET` and `BOOKING_STUB=true` to `.env` first)
1. Create a deposit (Postman "Internal: create deposit"). After about 3 seconds `GET /api/payments/:id` shows `captured`, and `GET /api/invoices` shows an invoice. With Booking running (`BOOKING_STUB` off) the booking becomes `confirmed`.
2. Wrong signature: `node services/payments-service/scripts/send-webhook.js <paymentId> --amount 900 --bad-signature` gives **401**.
3. Same event twice: `node services/payments-service/scripts/send-webhook.js <paymentId> --amount 900 --twice` gives 200 twice, the second says `duplicate: true`, and only one invoice exists.
4. A declined charge: create a charge with the reason `Simulate fail`, the payment becomes `failed`.
5. Refund: `POST /internal/payments/refunds` with the booking id, a few seconds later the payment is `refunded` and the invoice shows `refundedAt`.

Automated: `npm test -w services/payments-service` runs `webhooks.http.spec.ts`, which sends real signed HTTP requests through the same pipeline (raw body, validation, guards) against fake models.

## 6. Next.js pages

| Route | Folder | Mode | Why |
|---|---|---|---|
| `/payments/faq` | `app/payments/faq` | SSG | Same text for everyone, changes only with a release |
| `/billing/tax-rates` | `app/billing/tax-rates` | ISR, 3600 s | Public data that rarely changes, refreshed in the background without a rebuild |
| `/billing/estimate?subtotal=` | `app/billing/estimate` | SSR | The result depends on what the visitor types, so it is computed on every request |
| `/dashboard/payments` | `app/dashboard/payments` | CSR | Private data that needs the user's token, loaded in the browser; refreshes by itself while a payment waits for the provider |

If the backend is asleep while the site is built, the ISR page shows a notice instead of failing the build, and it is rebuilt within the hour.

## 7. NestJS building blocks

| Block | payments-service | invoices-service |
|---|---|---|
| Controller | `payments/payments.controller.ts`, `payments/internal-payments.controller.ts`, `webhooks/webhooks.controller.ts`, `health/health.controller.ts` | `invoices/invoices.controller.ts`, `invoices/internal-invoices.controller.ts`, `health/health.controller.ts` |
| Service | `payments/payments.service.ts`, `webhooks/webhooks.service.ts`, `provider/provider.service.ts` | `invoices/invoices.service.ts` |
| Module | `app.module.ts`, `payments/payments.module.ts`, `webhooks/webhooks.module.ts`, `provider/provider.module.ts`, `clients/clients.module.ts` | `app.module.ts`, `invoices/invoices.module.ts` |
| Pipes | own: `common/parse-object-id.pipe.ts`; shared `ValidationPipe` (via `createApp`) | own: `common/parse-object-id.pipe.ts`; shared `ValidationPipe` |
| Interceptor | own: `common/logging.interceptor.ts`; shared `ResponseInterceptor` | own: `common/logging.interceptor.ts`; shared `ResponseInterceptor` |
| DTO | `payments/dto.ts`, `webhooks/dto.ts` | `invoices/dto.ts` |
| Guard | own: `webhooks/webhook-signature.guard.ts`; shared `InternalSecretGuard` | shared `InternalSecretGuard` |

## 8. Integration with teammates

| Direction | Contract | Where |
|---|---|---|
| I call Member 2 (Booking) | `PATCH /internal/bookings/:id/status { status: 'confirmed' }` after a rental payment is captured. A 409 (not pending any more) is treated as done. | `services/payments-service/src/clients/booking.client.ts` |
| Member 2 calls me | `POST /internal/payments/deposits`, `POST /internal/payments/refunds` | `payments/internal-payments.controller.ts` |
| Member 5 calls me | `POST /internal/payments/charges` | same |
| Member 6 calls me | `GET /internal/payments?bookingId=` | same |

Until Booking has its internal endpoint, `BOOKING_STUB=true` makes my call do nothing (and logs a warning). **Turn it off before the final test**, otherwise the integration is not real.

## 9. Deployment

| Component | Platform | URL |
|---|---|---|
| payments-service | Render | ______ |
| invoices-service | Render | ______ |
| Website | Vercel | ______ |

Environment variable names (names only):
- payments-service: `PORT`, `MONGODB_URI`, `MONGODB_DB`, `INTERNAL_SECRET`, `PAYMENT_WEBHOOK_SECRET`, `GATEWAY_URL` (the public gateway URL, where the simulated provider posts), `PAYMENT_WEBHOOK_URL` (optional, overrides the full webhook address), `PROVIDER_DELAY_MS` (optional), `BOOKING_SERVICE_URL`, `BOOKING_STUB`, `INVOICES_SERVICE_URL`, `SERVICE_NAME`
- invoices-service: `PORT`, `MONGODB_URI`, `MONGODB_DB`, `INTERNAL_SECRET`, `SERVICE_NAME`
- gateway (set by the team lead): `PAYMENTS_SERVICE_URL`, `INVOICES_SERVICE_URL`
- website: `NEXT_PUBLIC_GATEWAY_URL`

## 10. Run and test locally

```sh
npm run setup
# add to .env:  PAYMENT_WEBHOOK_SECRET=<any long random string>   and   BOOKING_STUB=true   (until Booking is ready)
npm run dev -- gateway auth payments invoices web
npm test -w services/payments-service -w services/invoices-service
```
Import `docs/postman/m3.postman_collection.json` into Postman, fill `internalSecret`, `webhookSecret` and `adminPassword`, and run it top to bottom. Open `http://localhost:3000/dashboard/payments` after logging in.

Money is whole EGP, so `amount` must be an integer. Invoice amounts are VAT-inclusive: `subtotal + vat = total = amount paid`. The estimate page can also add VAT on top of a subtotal.

Known limits: the provider is a simulator (no card data is ever handled); a refund covers a booking's rental payment, not extra charges; asking for the same extra charge twice creates two payments, because the contract gives no reference to tell them apart.

### Screenshots
- [ ] Postman run: deposit created, then captured after 3 seconds
- [ ] Provider and webhook log lines in the terminal
- [ ] Invoice (`/api/invoices/:id`) after capture
- [ ] Wrong signature: 401, and the duplicate event answer
- [ ] The four pages: `/payments/faq`, `/billing/tax-rates`, `/billing/estimate`, `/dashboard/payments`
- [ ] Refunded payment and the refunded invoice
