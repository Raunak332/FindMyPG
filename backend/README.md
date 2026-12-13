# FindMyPG — Backend (V1)

Backend monorepo for FindMyPG. The authoritative specification is
[`FindMyPG - Technical Requirements Document (V1).md`](./FindMyPG%20-%20Technical%20Requirements%20Document%20(V1).md)
(the TRD). The TRD is kept up to date as the source of truth — read it instead of the code.

## Architecture at a glance

Four independent microservices. Only the Auth Service is public; it validates JWTs and
proxies all client traffic to the internal services over the private network.

| Service | Folder | Port | Public? | Owns |
|---|---|---|---|---|
| Auth    | `auth/`  | 8080 | Yes (single entry point + proxy/gateway) | credentials, roles, refresh sessions, JWT, `admin_audit_log` |
| User    | `users/` | 8082 | No (internal only) | user profiles |
| Media   | `media/` | 8083 | No (internal only) | media metadata, S3 objects, `link_count` |
| PG      | `pg/`    | 8084 | No (internal only) | PG listings, rooms, amenities, pg-media |

```
Client ──HTTPS──> Auth Service ──S2S (X-Internal-Service-Key + identity headers)──> User / Media / PG
                       │                                                                 │
                       └── auth DB                          user DB · media DB · pg DB ──┘
                  Shared: Redis (OTP, rate limits, blacklist, cache) · S3/MinIO (media)
```

### Self-contained services (important)

Each service is **fully self-contained** and **independently deployable**:

- Its own `package.json`, lockfile, standalone `tsconfig.json`, `Dockerfile`, `.env.example`,
  Jest suite, and `prisma/` (one database per service — no cross-service DB access).
- There is **no shared package**. Each service keeps its own helpers (guards, error codes,
  error filter, enums, constants, env schema, sort whitelist, client-ip) under `src/common/`.
- The monorepo root (this folder) is a **dev-only convenience** (pnpm workspace + Turborepo +
  `docker-compose.yml`). Nothing service-critical lives at the root, so any service can later be
  lifted into its own Git repo (with its own CI/CD) by copying its folder.

Wire-contract consistency across services (error envelope, error codes, identity headers) is
enforced by the TRD and the contract tests — not by a shared dependency.

## Status

| Phase | Status | Deliverable |
|---|---|---|
| 1 | Done | Monorepo root + `docker-compose.yml` (Postgres ×4, Redis, MinIO) |
| 2 | Done | **`users/`** — profile CRUD, admin list, Media S2S client, health/metrics, Jest suite ([`users/TRD.md`](./users/TRD.md)) |
| 3 | Done | **`media/`** — S3 uploads, idempotency, batch/link/unlink, orphan cleanup, health/metrics, Jest suite ([`media/TRD.md`](./media/TRD.md)) |
| 4 | Done | **`pg/`** — listings, search (CTE + Redis cache), admin CRUD, Media S2S, health/metrics, Jest suite ([`pg/TRD.md`](./pg/TRD.md)) |
| 5 | Done | **`auth/`** — OTP/JWT, refresh sessions, reverse proxy, admin audit, bootstrap CLI, Jest suite ([`auth/TRD.md`](./auth/TRD.md)) |
| 6 | Done | **OpenAPI aggregation** at `http://localhost:8080/docs` ([`auth/TRD.md` §9](./auth/TRD.md)) |
| 7 | Done | **Owner dashboard backend**: owner accounts + owner OTP/JWT ([`auth/TRD.md` §12](./auth/TRD.md)), owner-scoped PG endpoints, assignments, approvals, audit ([`pg/TRD.md` §13](./pg/TRD.md)); web app in [`../owner-dashboard`](../owner-dashboard/README.md) |

## Prerequisites

- Node.js 20 LTS (services target Node 20; see `.nvmrc`/Docker)
- pnpm 9 (`corepack enable && corepack prepare pnpm@9 --activate`)
- Docker + Docker Compose

## Local development

```bash
# 1. Configure local env (DB creds, ports, MinIO, internal key)
cp .env.example .env

# 2. Start infrastructure: Postgres x4, Redis, MinIO (+ media bucket)
pnpm infra:up          # == docker compose up -d

# 3. Install workspace dependencies
pnpm install

# 4. User Service (Phase 2)
cd users && cp .env.example .env
pnpm exec prisma migrate deploy   # or: prisma migrate dev
pnpm dev                          # listens on :8082 (internal only)

# 5. Media Service (Phase 3) — requires MinIO + postgres-media
cd media && cp .env.example .env
pnpm exec prisma migrate deploy
pnpm dev                          # listens on :8083 (internal only)

# 6. PG Service (Phase 4) — requires postgres-pg + Redis
cd pg && cp .env.example .env
pnpm exec prisma migrate deploy
pnpm dev                          # listens on :8084 (internal only)

# 7. Auth Service (Phase 5) — requires postgres-auth + Redis; proxy to :8082–8084
cd auth && cp .env.example .env   # set JWT_SECRET and OTP_HMAC_SECRET (≥32 chars)
pnpm exec prisma migrate deploy
pnpm dev                          # listens on :8080 (public — sole client entry point)

# From backend root (all implemented services):
pnpm prisma:migrate    # run migrations across services
pnpm dev               # turbo run dev
pnpm test              # turbo run test
pnpm build             # turbo run build

# Stop / reset infrastructure
pnpm infra:down        # stop containers
pnpm infra:reset       # stop + delete volumes (wipes local data)
```

### Local infrastructure endpoints

| Component | Endpoint | Notes |
|---|---|---|
| Postgres (auth)  | `localhost:5432` db `auth`   | |
| Postgres (users) | `localhost:5433` db `users`  | |
| Postgres (media) | `localhost:5434` db `media`  | |
| Postgres (pg)    | `localhost:5435` db `pg`     | |
| Redis            | `localhost:6379`             | OTP, rate limits, blacklist, search cache |
| MinIO API        | `http://localhost:9000`      | S3-compatible; bucket `findmypg-media` |
| MinIO Console    | `http://localhost:9001`      | login: `findmypg` / `local-dev-password` |
| Auth OpenAPI     | `http://localhost:8080/docs` | Swagger UI; JSON at `/docs-json` (aggregates users/media/pg specs) |

Default credentials are local-only; never reuse them outside development.

### Local networking note

In local dev, point the frontend at `http://localhost:8080` (Auth Service) only. Internal
services are reached by Auth over the Docker network as `users:8082`, `media:8083`, `pg:8084`.
In prod-like testing, do not expose ports 8082–8084 to the host (simulates a private VPC).

### User Service — direct test (simulates Auth proxy headers)

Auth is not built yet; hit User Service directly on `:8082` with internal + identity headers:

```bash
curl -X POST http://localhost:8082/v1/users \
  -H "Content-Type: application/json" \
  -H "X-Internal-Service-Key: local-dev-secret" \
  -H "X-User-Id: 550e8400-e29b-41d4-a716-446655440000" \
  -H "X-User-Role: CUSTOMER" \
  -d '{"fullName":"Test User","age":24}'
```

Run tests: `cd users && pnpm test` (requires Postgres on `localhost:5433`).

### Media Service — direct test (simulates Auth proxy headers)

Auth is not built yet; hit Media Service directly on `:8083` with internal + identity headers:

```bash
curl -X POST http://localhost:8083/v1/media/upload \
  -H "X-Internal-Service-Key: local-dev-secret" \
  -H "X-User-Id: 550e8400-e29b-41d4-a716-446655440000" \
  -H "X-User-Role: CUSTOMER" \
  -H "X-Idempotency-Key: $(uuidgen)" \
  -F "file=@photo.jpg" -F "mediaType=IMAGE"
```

Run tests: `cd media && pnpm test` (requires Postgres on `localhost:5434` and MinIO on `localhost:9000`).

### PG Service — direct test (simulates Auth proxy headers)

Auth is not built yet; hit PG Service directly on `:8084` with internal + identity headers:

```bash
curl http://localhost:8084/v1/pgs \
  -H "X-Internal-Service-Key: local-dev-secret" \
  -H "X-User-Id: 550e8400-e29b-41d4-a716-446655440000" \
  -H "X-User-Role: CUSTOMER"
```

Run tests: `cd pg && pnpm test` (requires Postgres on `localhost:5435` and Redis on `localhost:6379`).

### Auth Service — client entry point (Phase 5)

Point the frontend at **`http://localhost:8080` only**. Auth validates JWTs and proxies to internal services.

```bash
curl -X POST http://localhost:8080/v1/auth/otp/send \
  -H "Content-Type: application/json" \
  -d '{"phoneNumber":"9876543210","intent":"SIGNUP","captchaToken":"test-pass"}'
```

After OTP verify, use the returned `accessToken` as `Authorization: Bearer …` for all other routes (e.g. `GET /v1/pgs`, `POST /v1/users`).

Run tests: `cd auth && pnpm test` (requires Postgres on `localhost:5432` and Redis on `localhost:6379`).

Promote first admin (after user completes SIGNUP OTP):

```bash
cd auth && pnpm bootstrap-admin -- --phone 9876543210
```

### Service TRD sub-documents

| Service | Sub-doc | Parent TRD sections |
|---|---|---|
| Auth | [`auth/TRD.md`](./auth/TRD.md) | §5, §9, §5.7, §16.2 auth tests |
| User | [`users/TRD.md`](./users/TRD.md) | §6, §4.7, §16.2 users tests |
| Media | [`media/TRD.md`](./media/TRD.md) | §7, §4.8, §7.6, §16.2 media tests |
| PG | [`pg/TRD.md`](./pg/TRD.md) | §8, §11, §4.5/§4.7/§4.8, §16.2 PG tests |
