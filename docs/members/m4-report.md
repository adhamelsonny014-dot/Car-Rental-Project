# Member 4 Individual Report — Maintenance & Telemetry

## 1. Overview of Microservices
Member 4 owns two independent NestJS microservices, each backed by its own MongoDB database:
- **`services/maintenance-service`** (Port `3008`, DB `maintenance_db`, Gateway prefix `/api/maintenance`): Manages scheduled, in-progress, and completed maintenance/inspection tasks (`oil`, `tires`, `inspection`, `repair`), checklists, and public fleet health/service history endpoints. Integrates with Member 1's `fleet-service` to set vehicles to `maintenance` when a task starts and back to `available` when completed.
- **`services/telemetry-service`** (Port `3009`, DB `telemetry_db`, Gateway prefix `/api/telemetry`): Ingests GPS coordinates, speed, fuel percentage, and odometer readings; maintains both latest-per-vehicle state and historical readings; streams live coordinates over bidirectional Socket.IO WebSockets; and automatically triggers an inspection task in `maintenance-service` whenever a vehicle's odometer passes 10,000 km since its last `done` maintenance task.

## 2. Architecture Diagram
```mermaid
flowchart LR
  Web["Next.js Web (apps/web)"] -->|HTTP + WS ?token=| GW["API Gateway (:8080)"]
  GW -->|/api/maintenance/*| MS["Maintenance Service (:3008)"]
  GW -->|/api/telemetry/* + Socket.IO| TS["Telemetry Service (:3009)"]
  Sim["Cairo GPS Simulator (simulate.js)"] -->|POST /internal/telemetry/readings| TS
  MS --> MDB[("MongoDB: maintenance_db")]
  TS --> TDB[("MongoDB: telemetry_db")]
  MS -->|PATCH /internal/vehicles/:id/status| FS["Member 1: Fleet Service (:3002)"]
  TS -->|GET /internal/vehicles/:id| FS
  TS -->|GET last-done / POST auto-inspection| MS
```

## 3. API Endpoints Table

### Maintenance Service (`/api/maintenance`)
| Method | Path | Access | Purpose |
|---|---|---|---|
| `GET` | `/maintenance/health` | Public | Service & MongoDB health check |
| `GET` | `/maintenance/public/stats` | Public | Aggregate fleet service statistics (ISR) |
| `GET` | `/maintenance/public/vehicles/:vehicleId/history` | Public | Service history for a vehicle (SSR) |
| `POST` | `/maintenance/tasks` | Staff/Admin | Schedule a new maintenance task |
| `GET` | `/maintenance/tasks?vehicleId=&status=` | Staff/Admin | Paginated task list |
| `PATCH` | `/maintenance/tasks/:id` | Staff/Admin | Update task fields (unless `done`) |
| `PATCH` | `/maintenance/tasks/:id/start` | Staff/Admin | Transition `scheduled -> in_progress` and set Fleet status `maintenance` |
| `PATCH` | `/maintenance/tasks/:id/complete` | Staff/Admin | Transition `in_progress -> done` and set Fleet status `available` |
| `GET` | `/internal/maintenance/vehicles/:vehicleId/last-done` | Internal | Last completed odometer reading |
| `POST` | `/internal/maintenance/auto-inspection` | Internal | Idempotently create 10,000 km inspection task |

Example (`POST /api/maintenance/tasks`):
```json
// Request
{ "vehicleId": "65f000000000000000000001", "type": "oil", "scheduledFor": "2026-12-20T10:00:00.000Z", "odometerKm": 20000 }
// Response
{ "success": true, "data": { "id": "...", "vehicleId": "65f000000000000000000001", "type": "oil", "status": "scheduled" } }
```

### Telemetry Service (`/api/telemetry`)
| Method | Path | Access | Purpose |
|---|---|---|---|
| `GET` | `/telemetry/health` | Public | Service & MongoDB health check |
| `GET` | `/telemetry/vehicles` | Staff/Admin | Latest telemetry reading for every vehicle (enriched with Fleet details) |
| `GET` | `/telemetry/vehicles/:id/history` | Staff/Admin | Paginated telemetry history for a vehicle |
| `POST` | `/internal/telemetry/readings` | Internal | Ingest reading, broadcast via WebSocket, check 10,000 km rule |

## 4. Database Schemas
- **`maintenance_db.maintenancetasks`**: `vehicleId` (string, indexed), `type` (`oil | tires | inspection | repair`), `status` (`scheduled | in_progress | done`), `scheduledFor` (Date), `checklist` (`[{ item, ok }]`), `notes` (string), `odometerKm` (number), `completedAt` (Date), `createdAt`, `updatedAt`.
- **`telemetry_db.telemetryreadings`**: `vehicleId` (string, indexed), `lat` (number), `lng` (number), `speedKmh` (number), `fuelPct` (number), `odometerKm` (number), `at` (Date, indexed).
- **`telemetry_db.vehiclelatesttelemetries`**: `vehicleId` (string, unique), `lat`, `lng`, `speedKmh`, `fuelPct`, `odometerKm`, `at`.

## 5. Real-Time Feature (WebSockets)
- **Method:** Bidirectional WebSockets via Socket.IO (`path: '/telemetry/socket.io'`, proxied at `/api/telemetry/socket.io`).
- **Why chosen:** Vehicle GPS coordinates update every 2 seconds for multiple cars simultaneously, and operators need to send `track` / `untrack` commands back to follow a specific car without opening new HTTP requests.
- **Event flow:**
  1. Browser connects over WebSocket with `?token=<accessToken>`. Gateway validates JWT and forwards `x-user-role` on handshake.
  2. `TelemetryGateway.handleConnection` allows `staff` and `admin` only.
  3. Simulator (`scripts/simulate.js`) posts readings to `POST /internal/telemetry/readings`.
  4. `TelemetryService` saves reading, checks 10,000 km threshold, and calls `TelemetryGateway.broadcastPosition`, emitting `vehicle:position { vehicleId, lat, lng, speedKmh, fuelPct, odometerKm, at }`.
  5. Client sends `track { vehicleId }` or `untrack` to follow a specific vehicle.
- **Test steps:** (1) Run `node services/telemetry-service/scripts/simulate.js`, (2) open `/dashboard/fleet-map` as staff to see live markers move across Cairo, (3) run with `--threshold` to push a car past 10,000 km and verify an inspection task appears and Fleet status becomes `maintenance`.

## 6. Next.js Pages (All 4 Rendering Modes)
| Mode | Route | File | Reason |
|---|---|---|---|
| **SSG** | `/maintenance/inspection-checklist` | `apps/web/app/maintenance/inspection-checklist/page.tsx` | Static 16-point checklist; zero runtime data needed |
| **ISR** | `/fleet-health` | `apps/web/app/fleet-health/page.tsx` | Public fleet statistics revalidated every `120` seconds (`revalidate = 120`) |
| **SSR** | `/service-history/[vehicleId]` | `apps/web/app/service-history/[vehicleId]/page.tsx` | Always fetches fresh vehicle service history per request (`dynamic = 'force-dynamic'`) |
| **CSR** | `/dashboard/fleet-map`, `/dashboard/maintenance` | `apps/web/app/dashboard/fleet-map/page.tsx`, `apps/web/app/dashboard/maintenance/page.tsx` | Authenticated staff tools requiring live WebSockets and interactive mutations (`'use client'`) |

## 7. NestJS Building Blocks (By File Name)
- **Controller:** `services/maintenance-service/src/tasks/tasks.controller.ts`, `services/telemetry-service/src/telemetry/telemetry.controller.ts`, `health/health.controller.ts`
- **Service:** `services/maintenance-service/src/tasks/tasks.service.ts`, `services/telemetry-service/src/telemetry/telemetry.service.ts`
- **Module:** `services/maintenance-service/src/tasks/tasks.module.ts`, `services/telemetry-service/src/telemetry/telemetry.module.ts`, `app.module.ts`
- **Pipe:** `ParseObjectIdPipe` (in `tasks.controller.ts` & `telemetry.controller.ts`) + global `ValidationPipe` (`@app/common`)
- **Interceptor:** `services/maintenance-service/src/common/logging.interceptor.ts`, `services/telemetry-service/src/common/logging.interceptor.ts` + global `ResponseInterceptor` (`@app/common`)
- **DTO:** `services/maintenance-service/src/tasks/dto.ts`, `services/telemetry-service/src/telemetry/dto.ts`
- **Guard:** `services/maintenance-service/src/common/roles.guard.ts`, `services/telemetry-service/src/common/roles.guard.ts` + global `InternalSecretGuard` (`@app/common`)

## 8. Integration with Teammates
- **Member 1 (`fleet-service`):**
  - `maintenance-service` calls `PATCH /internal/vehicles/:id/status` (`maintenance` on task start / auto-inspection, `available` on task complete).
  - `telemetry-service` calls `GET /internal/vehicles/:id` to enrich live map markers with vehicle make, model, category, and status.

## 9. Environment Variable Names
- `PORT`
- `MONGODB_URI`
- `MONGODB_DB` (`maintenance_db` / `telemetry_db`)
- `INTERNAL_SECRET`
- `FLEET_SERVICE_URL`
- `MAINTENANCE_SERVICE_URL`
- `TELEMETRY_SERVICE_URL` (used by `simulate.js`)

## 10. Deployment & Local Verification
- **Online URLs (Vercel):**
  - `maintenance-service`: `https://car-rental-maintenance.vercel.app` (health: `https://car-rental-maintenance.vercel.app/health`)
  - `telemetry-service`: `https://car-rental-telemetry.vercel.app` (health: `https://car-rental-telemetry.vercel.app/health`)
  - Gateway env vars to set: `MAINTENANCE_SERVICE_URL=https://car-rental-maintenance.vercel.app`, `TELEMETRY_SERVICE_URL=https://car-rental-telemetry.vercel.app`
- **Local run:**
  ```bash
  npm run dev -- gateway auth fleet maintenance telemetry web
  node services/telemetry-service/scripts/simulate.js
  ```
- **Unit tests:** `npm --workspace=@app/maintenance-service test` (`6/6` passed) and `npm --workspace=@app/telemetry-service test` (`2/2` passed)
- **Screenshots:**
  - Fleet Health (ISR 120s): ![Fleet Health](screenshots/m4-fleet-health.png)
  - Live Fleet GPS Map (WebSockets + CSR): ![Live Fleet Map](screenshots/m4-fleet-map.jpg)
  - Maintenance & Inspection Control (CSR): ![Maintenance Dashboard](screenshots/m4-maintenance.png)
