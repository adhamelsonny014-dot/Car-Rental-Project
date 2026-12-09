# Member 1 report: Fleet & Branches

## 1. Overview

Two NestJS microservices that own the cars and the branches of the platform:

| Service | Folder | Port | Database | Through the gateway |
|---|---|---|---|---|
| fleet-service | `services/fleet-service` | 3002 | `fleet_db` | `/api/vehicles` |
| branches-service | `services/branches-service` | 3003 | `branches_db` | `/api/branches` |

Fleet is the source of truth for **which car exists, where it is, what it costs per day and whether it is free**.
Booking (Member 2) reserves and rents cars through it, and Maintenance (Member 4) takes cars out of service and back.
My real-time feature is **HTTP long polling**: a waitlist that tells a customer the moment a sold-out car category frees up.

## 2. Architecture

```
Browser / Next.js ──► API Gateway :8080 ──► fleet-service :3002 ──► branches-service :3003  (capacity check)
                         (JWT, roles)          │      ▲               └─► MongoDB branches_db
                                               │      │
                                               │      ├── Booking (Member 2): GET /internal/vehicles/:id, PATCH status
                                               │      └── Maintenance (Member 4): PATCH status
                                               ├─► Reviews (Member 6): GET /internal/reviews/vehicles/:id/summary
                                               └─► MongoDB fleet_db
```

Each service has its own database on the shared Atlas cluster: neither reads the other's collections, they only talk over HTTP.

## 3. Database schemas

**fleet_db.vehicles**

| Field | Type | Rules |
|---|---|---|
| make, model | string | required |
| year | number | 1990 to next year |
| category | string | `economy`, `compact`, `suv`, `luxury`, `van` |
| plate | string | required, **unique**, stored upper-case |
| seats | number | 1-20 |
| transmission | string | `automatic`, `manual` |
| fuel | string | `petrol`, `diesel`, `hybrid`, `electric` |
| dailyRate | number | whole EGP, at least 1 |
| branchId | string | id of a branch in branches-service |
| status | string | `available`, `reserved`, `rented`, `maintenance`, `out_of_service` (default `available`) |
| statusReason | string | optional, who/why the status changed |
| imageUrls | string[] | up to 10 URLs |
| createdAt, updatedAt | date | automatic |

Index `{ branchId, category, status }`: the catalog and the waitlist always filter by these three.

**branches_db.branches**

| Field | Type | Rules |
|---|---|---|
| name | string | required, **unique** |
| city | string | required, indexed |
| address | string | required |
| location | `{ lat, lng }` | valid coordinates |
| capacity | number | max cars, at least 1 |
| openingHours | string | e.g. "Daily 08:00-22:00" |

`branchId` is a plain string and not a Mongo reference because the branch lives in **another database**. Fleet checks it
exists by calling branches-service.

## 4. Endpoints

**Public** (no login; Next.js builds pages from them)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/vehicles?category=&branchId=&status=&page=&limit=` | paginated, `meta` with totals |
| GET | `/api/vehicles/:id` | the car plus `rating: { average, count }` from Reviews |
| GET | `/api/vehicles/waitlist?category=&branchId=` | the long poll (section 5) |
| GET | `/api/branches?city=&page=&limit=` | paginated |
| GET | `/api/branches/:id` | |

**Staff / admin** (customers get 403, guests 401)

| Method | Path | Rule |
|---|---|---|
| POST | `/api/vehicles` | branch must exist and have room, else 409 `BRANCH_FULL` |
| PATCH | `/api/vehicles/:id` | any field except the branch; `status` must follow the status rules |
| PATCH | `/api/vehicles/:id/branch` `{ branchId }` | capacity check; a reserved or rented car can't move |
| DELETE | `/api/vehicles/:id` | a reserved or rented car can't be deleted (409 `VEHICLE_IN_USE`) |
| POST | `/api/branches` | unique name |
| PATCH | `/api/branches/:id` | |

**Internal** (service to service, needs `x-internal-secret`; the gateway never forwards `/internal`)

| Method | Path | Contract |
|---|---|---|
| GET | `/internal/vehicles/:id` | `{ id, make, model, category, branchId, dailyRate, status }` |
| PATCH | `/internal/vehicles/:id/status` `{ status, reason? }` | the car, or 409 if the change is not allowed |
| GET | `/internal/branches/:id` | `{ id, name, city, capacity }` |

**Status rules** (anything else is 409 `INVALID_STATUS_CHANGE`):

```
available      -> reserved | maintenance | out_of_service
reserved       -> rented | available
rented         -> available | maintenance
maintenance    -> available | out_of_service
out_of_service -> available
```

The change is **one atomic MongoDB update** that only matches if the car is currently in a status allowed to become the new
one. So if two bookings try to reserve the same car at the same moment, exactly one wins and the other gets 409 (tested).

Example:

```http
PATCH /internal/vehicles/6b18fb6d03553aef057f07cf/status
x-internal-secret: <INTERNAL_SECRET>
{ "status": "reserved", "reason": "booking 6b19..." }

200 { "success": true, "data": { "id": "6b18...", "status": "reserved", ... } }
409 { "success": false, "error": { "code": "INVALID_STATUS_CHANGE", "message": "A rented car cannot become reserved" } }
```

## 5. Real-time feature: HTTP long polling (sold-out car waitlist)

**Problem:** a customer wants an SUV at Cairo Downtown, but all are rented. Instead of refreshing, the page waits for one.

**Flow**

1. The page calls `GET /api/vehicles/waitlist?category=suv&branchId=X`.
2. fleet-service first subscribes to an RxJS `Subject` of "car became available" events, **then** checks the database.
   Subscribing first means a car freed during the check is never missed (unit-tested).
3. If a matching car is free: answer at once `{ available: true, vehicle }`.
4. Otherwise the request is held. Whenever any car becomes available (staff edit, Booking return, Maintenance done,
   new car, car moved to the branch) the service pushes it into the Subject; every waiting request whose filter matches
   is answered immediately.
5. After **25 s** with no match it answers `200 { available: false }` and the browser asks again. 25 s is safely under the
   gateway's 60 s timeout and typical proxy limits.

**Why long polling here:** the event is rare and one-way (server → one client), and it works through any proxy with plain
HTTP: no WebSocket server, no extra library. The cost is one open request per waiting customer, which is fine at this scale.

**Measured:** a waiting request was answered **93 ms** after the car became available; with no car it returned
`available: false` after **25.0 s**.

**Limit:** the Subject lives inside one process, so this needs a single fleet-service instance (true on Render free).
With several instances the event would go through Redis or MongoDB change streams.

**Test steps:** (1) open `/cars?category=luxury` while no luxury car is free: the page says "Waiting…";
(2) in Postman, set a luxury car to `available`; (3) the page shows the car within a second;
(4) with no change, the request ends after 25 s and restarts by itself.

## 6. Next.js pages

| Route | Rendering | Why |
|---|---|---|
| `/fleet/categories` | **SSG** | a fixed guide; built once at build time, the same HTML for everyone |
| `/cars/[id]`, `/branches/[id]` | **ISR**, `revalidate = 60` | car/branch details change rarely; served from cache and rebuilt in the background at most every 60 s. `generateStaticParams` returns `[]`, so pages are generated on their first visit and the build needs no backend |
| `/cars?branch=&category=` | **SSR**, `dynamic = 'force-dynamic'` | availability changes constantly, so it is fetched on every request; a plain GET form keeps filters in the URL |
| `/dashboard/fleet` | **CSR** | private, per-user, changes on every click: staff manage cars and branches; the waitlist widget is there too |

The waitlist widget (`app/cars/waitlist.tsx`) is a client component shown on `/cars` when nothing matches, and on the dashboard.

## 7. NestJS building blocks

| Block | Where |
|---|---|
| Controller | `vehicles/vehicles.controller.ts` (`VehiclesController`, `InternalVehiclesController`), `branches/branches.controller.ts` |
| Service | `vehicles/vehicles.service.ts`, `vehicles/waitlist.service.ts`, `branches/branches.service.ts` |
| Module | `vehicles/vehicles.module.ts`, `branches/branches.module.ts`, both `app.module.ts` |
| Pipe | `ParseObjectIdPipe` on every `:id` (bad id → 400), plus the global `ValidationPipe` |
| Interceptor | `common/logging.interceptor.ts` (method, path, status, time of every request) in both services |
| DTO | `vehicles/dto.ts` (`CreateVehicleDto`, `UpdateVehicleDto`, `MoveBranchDto`, `SetStatusDto`, `ListVehiclesQuery`, `WaitlistQuery`), `branches/dto.ts` |
| Guard | `common/roles.guard.ts` (`RolesGuard` + `@Roles(...)`): staff/admin only for writes, in both services |

## 8. Integration with teammates

| Direction | Call | Purpose |
|---|---|---|
| Fleet → Branches (mine) | `GET /internal/branches/:id` | the branch exists and has room before a car is added or moved |
| Fleet → **Reviews (Member 6)** | `GET /internal/reviews/vehicles/:id/summary` | rating on the car page. Until Member 6's endpoint exists (or if it is down) the client returns `{ average: 0, count: 0 }`, the same shape, so nothing else changes when it goes live |
| **Booking (Member 2)** → Fleet | `GET /internal/vehicles/:id` | availability and daily rate |
| **Booking (Member 2)** → Fleet | `PATCH /internal/vehicles/:id/status` | reserved on booking, rented on pickup, available on return/cancel |
| **Maintenance (Member 4)** → Fleet | `PATCH /internal/vehicles/:id/status` | maintenance while a task runs, available when done |

If branches-service is down, adding or moving a car fails with 503 instead of skipping the capacity check.

## 9. Environment variables

| Name | Service | Value |
|---|---|---|
| `MONGODB_URI` | both | the team Atlas cluster |
| `MONGODB_DB` | both | `fleet_db` / `branches_db` |
| `INTERNAL_SECRET` | both | shared team secret |
| `PORT` | both | set by Render (local 3002 / 3003) |
| `BRANCHES_SERVICE_URL` | fleet | URL of branches-service (default `http://localhost:3003`) |
| `REVIEWS_SERVICE_URL` | fleet | URL of Member 6's reviews-service (default `http://localhost:3012`) |
| `FLEET_SERVICE_URL`, `BRANCHES_SERVICE_URL` | gateway | my two Render URLs |

## 10. Testing, deployment, screenshots

- **Unit tests** (`npm test -w services/fleet-service -w services/branches-service`): 13 tests: status rules,
  atomic reserve, branch full, delete protection, waitlist (immediate, wakes on match, ignores others, 25 s timeout, no missed race),
  internal branch contract.
- **End-to-end on Atlas through the gateway:** 31 checks: roles (401/403), validation (400), capacity (409), duplicate plate,
  status rules, two simultaneous reservations (exactly one wins), internal contracts and secret, long poll (93 ms wake-up,
  25.0 s timeout).
- **Postman:** `docs/postman/m1.postman_collection.json`, 29 requests with expected status checks; all pass.
- **Demo data:** `npm run seed -w services/fleet-service` (3 branches, 8 cars; safe to run twice).
- **Deployed URLs:** _to add after deployment (fleet-service, branches-service on Render)._
- **Screenshots:** _to add: /cars, /cars/[id], waitlist before/after, /dashboard/fleet._
