# Contracts (agreed day 1)

Everything here is what the services rely on from each other. Changing a line needs the whole team.

## Roles and tokens

| Item | Value |
|---|---|
| Roles | `customer` (signs up publicly), `staff` (branch / fleet operator, claims adjuster), `admin` |
| Access token | JWT, HS256, secret `JWT_ACCESS_SECRET`, payload `{ sub: <userId>, role }`, 15 min |
| Refresh token | random string, stored hashed in `auth_db`, 7 days, replaced on every refresh |
| Browser → gateway | `Authorization: Bearer <access token>` |
| SSE / WebSocket | browsers can't set headers there: `?token=<access token>` (accepted only for those two) |
| Gateway → service | `x-user-id`, `x-user-role`, `x-internal-secret` headers (anything the client sent is removed) |
| Service → service | `x-internal-secret` (use `internalRequest()` from `@app/common`) |

## Response format

```json
{ "success": true, "data": { }, "meta": { "page": 1, "limit": 20, "total": 42, "totalPages": 3 } }
{ "success": false, "error": { "code": "NOT_FOUND", "message": "Vehicle not found" }, "path": "/vehicles/1", "timestamp": "..." }
```

`meta` only on paginated lists (`?page=&limit=`). Validation errors: `code: "VALIDATION_ERROR"` with `details`.

## Routes, folders, ports, databases

The gateway sends `/api/<prefix>/...` to the service as `/<prefix>/...`. Every service also answers `GET /health`
(through the gateway: `/api/<prefix>/health`).

| Gateway prefix | Service folder | Owner | Local port | Database | Render env var on the gateway |
|---|---|---|---|---|---|
| (gateway itself) | `services/api-gateway` | shared | 8080 | none | |
| `/api/auth`, `/api/users` | `services/auth-service` | shared | 3001 | `auth_db` | `AUTH_SERVICE_URL` |
| `/api/vehicles` | `services/fleet-service` | Member 1 | 3002 | `fleet_db` | `FLEET_SERVICE_URL` |
| `/api/branches` | `services/branches-service` | Member 1 | 3003 | `branches_db` | `BRANCHES_SERVICE_URL` |
| `/api/bookings` | `services/booking-service` | Member 2 | 3004 | `booking_db` | `BOOKING_SERVICE_URL` |
| `/api/pricing` | `services/pricing-service` | Member 2 | 3005 | `pricing_db` | `PRICING_SERVICE_URL` |
| `/api/payments`, `/api/webhooks` | `services/payments-service` | Member 3 | 3006 | `payments_db` | `PAYMENTS_SERVICE_URL` |
| `/api/invoices` | `services/invoices-service` | Member 3 | 3007 | `invoices_db` | `INVOICES_SERVICE_URL` |
| `/api/maintenance` | `services/maintenance-service` | Member 4 | 3008 | `maintenance_db` | `MAINTENANCE_SERVICE_URL` |
| `/api/telemetry` | `services/telemetry-service` | Member 4 | 3009 | `telemetry_db` | `TELEMETRY_SERVICE_URL` |
| `/api/insurance` | `services/insurance-service` | Member 5 | 3010 | `insurance_db` | `INSURANCE_SERVICE_URL` |
| `/api/claims` | `services/claims-service` | Member 5 | 3011 | `claims_db` | `CLAIMS_SERVICE_URL` |
| `/api/reviews` | `services/reviews-service` | Member 6 | 3012 | `reviews_db` | `REVIEWS_SERVICE_URL` |
| `/api/loyalty` | `services/loyalty-service` | Member 6 | 3013 | `loyalty_db` | `LOYALTY_SERVICE_URL` |
| Next.js website | `apps/web` | everyone | 3000 | none | `CORS_ORIGIN` = its URL |

## Who may call what (gateway rules, `services/api-gateway/src/routes.ts`)

- **Public** (no token): `POST /api/auth/signup|login|refresh|logout`, `GET /api/*/health`, `POST /api/webhooks/*`,
  and `GET` on `/api/vehicles`, `/api/branches`, `/api/pricing`, `/api/insurance`, `/api/reviews`, plus `GET /api/invoices/tax-rates` and
  `GET /api/maintenance/public/*`, so Next.js can build SSG / ISR pages without a user. A logged-in user on a public route is still identified.
- **Admin only**: `/api/users/*`.
- **Everything else**: any logged-in user; each service checks finer rules itself (e.g. "only the booking's owner").
- Need a new rule (e.g. maintenance is staff-only)? Add a line to `ROLE_RULES` or `PUBLIC_ROUTES` in a pull request.

## Real-time through the gateway

| Method | Owner | What your service must do | Client side |
|---|---|---|---|
| WebSockets | Member 4 (and maybe 6) | Listen on a path under your prefix, e.g. socket.io `path: '/telemetry/socket.io'` | `io(GATEWAY, { path: '/api/telemetry/socket.io', query: { token } })`, or `new WebSocket('wss://GATEWAY/api/telemetry/live?token=...')` |
| Server-Sent Events | Member 2 (and maybe 6) | `@Sse()` route; send a heartbeat at least every 20 s | `new EventSource(GATEWAY + '/api/bookings/<id>/status?token=' + token)` |
| Long polling | Member 1 | Hold the request at most 25 s, then answer (empty if nothing changed) | Re-send the request after each answer |
| Short polling | Member 5 | Normal GET route (never rate limited) | `setInterval(fetch, 10_000)` |
| Webhooks | Member 3 | `POST /webhooks/payments`; verify the provider's signature over the **raw** body: start with `createApp(AppModule, title, { rawBody: true })`, then read `req.rawBody` | Provider posts to `GATEWAY/api/webhooks/payments` (no token) |

The gateway closes a request after 60 s of silence; that is why long polls stop at 25 s and SSE sends heartbeats.
