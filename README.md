# Car Rental Services Platform (CS425)

12 NestJS microservices (2 per member), each with its own MongoDB database, behind one **API Gateway** with a shared
**Auth Service**, and a Next.js website. The shared layer (work item 0), Member 1 (`fleet`, `branches`), and Member 2 (`booking`, `pricing`) are implemented; the remaining member service folders are scaffolded from `_template`:

| Part | Folder | What it does |
|---|---|---|
| API Gateway | `services/api-gateway` | The only entry point. Routing, JWT + role checks, rate limit on login/signup, CORS, logging, WebSocket / SSE / long-poll / webhook passthrough, `/docs` for every service |
| Auth Service | `services/auth-service` | Users (MongoDB `auth_db`), signup / login, JWT, refresh tokens, change password, admin user management |
| Shared package | `packages/common` | Roles, JWT payload, response format, error filter, `@CurrentUser()`, internal-secret guard, `internalRequest()`, pagination |
| Website shell | `apps/web` | Next.js: layout, nav, login / signup, login-protected `/dashboard`, `lib/api.ts` (gateway calls + token refresh). Every member adds pages here |
| Service template | `services/_template` | What every service folder started from; the 12 member services in `services/` are already copies of it |

Contracts every service follows (roles, tokens, routes, ports, real-time rules): [docs/contracts.md](docs/contracts.md).
How to build your services: [CONTRIBUTING.md](CONTRIBUTING.md).

## Requirements

- Node.js 22+
- MongoDB (choose one):
  - **Docker Desktop** (recommended for local development via `docker-compose.yml`)
  - **MongoDB Community** installed locally on port `27017`
  - **MongoDB Atlas** cluster (for shared/cloud development and production deployment)

## First-time setup

```powershell
npm run setup                     # install dependencies + build all workspaces
Copy-Item .env.example .env       # defaults to local MongoDB (mongodb://127.0.0.1:27017)
docker compose up -d              # start persistent local MongoDB (skip if using Atlas or local mongod)
```

> **Using MongoDB Atlas?** Replace `MONGODB_URI` in `.env` with your Atlas connection string and allow only your IP address (or Render outbound IPs in production) under Atlas Network Access. Never commit `.env`.

## Run

```powershell
npm run dev                          # gateway, auth and every service folder that exists
npm run dev -- gateway auth fleet    # only some
npm run dev -- gateway auth web      # with the website on http://localhost:3000 (WEB_PORT in .env)
```

Gateway: http://localhost:8080 · API docs for every service: http://localhost:8080/docs ·
status of everything: http://localhost:8080/api/health

The first admin (`ADMIN_EMAIL` / `ADMIN_PASSWORD` from `.env`) is created automatically when auth-service starts.

## Test

```powershell
npm test                             # unit tests
npm run smoke                        # signup -> login -> tokens -> admin, through the gateway (run with npm run dev first)
npm run dev-token -- staff           # a test token for Postman/curl, any role
```

Postman: import `docs/postman/car-rental.postman_collection.json`. Add your own folder for your services.

## Deploy (Render + MongoDB Atlas)

One Render **Web Service** per service, all from this repo (Root Directory empty):

| Setting | Value |
|---|---|
| Build command | `npm ci && npm run build -w packages/common -w services/<folder>` |
| Start command | `npm run start -w services/<folder>` |
| Environment | `INTERNAL_SECRET`, `MONGODB_URI`, `MONGODB_DB=<name>_db` (see docs/contracts.md), plus `JWT_*` / `ADMIN_*` for auth |
| Gateway environment | `JWT_ACCESS_SECRET`, `INTERNAL_SECRET`, `CORS_ORIGIN=<Vercel URL>`, and one `<NAME>_SERVICE_URL` per deployed service |

Website on **Vercel**: import the repo, Root Directory `apps/web`, env `NEXT_PUBLIC_GATEWAY_URL=<gateway URL>`.

Render sets `PORT` itself. Free services sleep: open `https://<gateway>/api/health` 10 minutes before the
discussion to wake them all.
