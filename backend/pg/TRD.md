# FindMyPG — PG Service TRD (V1 sub-doc)

| Field | Value |
|---|---|
| **Service** | pg |
| **Port** | 8084 |
| **Parent TRD** | ../FindMyPG - Technical Requirements Document (V1).md |
| **Parent version** | 1.33 |
| **Last updated** | 2026-06-30 |

> Sub-document scoped to this service only. Cross-cutting rules (identity headers,
> error envelope, S2S key, media link/unlink §4.7, idempotency §4.8, sort §4.5.1,
> search §11) remain in the parent TRD.

## 1. Responsibilities & boundaries

- Admin CRUD for PG listings, rooms, amenities, and image mappings
- Customer browse (`GET /v1/pgs`), search (`GET /v1/pgs/search`), and detail (`GET /v1/pgs/:pgId`)
- Reference data: `GET /v1/cities`, `GET /v1/amenities` (seeded, active rows by `sort_order`)
- Resolve image URLs via **one** Media batch call per list page or detail read
- Link/unlink PG images per §4.7 (link before commit; unlink after commit)
- Admin create idempotency via `pg_idempotency_keys` (§4.8)
- Redis search cache with fail-open bypass (§4.9, §11.5)
- **Must NOT** validate JWTs — reads `X-User-Id` / `X-User-Role` from Auth-injected headers
- **Must NOT** be publicly accessible
- **Must NOT** write `admin_audit_log` (Auth proxy, Phase 5)

## 2. Database schema

Tables: `cities`, `amenities` (seeded in migration), `pg`, `pg_rooms`, `pg_media`, `pg_amenities`, `pg_idempotency_keys` (see parent TRD §8.2).

Enums: `room_type` (SINGLE, DOUBLE, TRIPLE); `pg_idempotency_status` (PROCESSING, COMPLETED, FAILED).

**V1 seed**: 6 cities + 10 amenities (migration `20260630160000_init_pg`).

**Limits** (service layer): max 20 images, max 10 amenities per PG.

**Phone**: `contact_phone` stored as E.164 `+91[6-9]…`; 10-digit Indian mobile accepted on write and normalized.

## 3. API endpoints

### Reference (any authenticated)

| Method | Path | Behavior |
|---|---|---|
| `GET` | `/v1/cities` | Active cities ordered by `sort_order` |
| `GET` | `/v1/amenities` | Active amenities ordered by `sort_order` |

### Customer (CUSTOMER or ADMIN)

| Method | Path | Notes |
|---|---|---|
| `GET` | `/v1/pgs` | Browse; `size` max 20; Redis cache |
| `GET` | `/v1/pgs/search` | Filters + same pagination envelope; Redis cache |
| `GET` | `/v1/pgs/:pgId` | Full detail; omit images missing from batch (`200`); increment `pg_detail_media_missing_total` |

**Search query params**: `cityId`, `roomType`, `minRent`, `maxRent`, `amenityIds` (comma-separated), `availability` (AVAILABLE \| FULL), `page`, `size`, `sort`.

**Sort whitelist** (`PG_LIST_SORT`): `createdAt,asc|desc`, `startingRent,asc|desc`. Default: `createdAt,desc`.

**List item**: `pgId`, `pgName`, `cityId`, `cityName`, `address`, `thumbnailUrl?`, `startingRent`, `amenities[]`, `hasAvailability`.

**Detail**: full PG + `images[]` (resolved URLs), `rooms[]`, `amenities[]`, contact fields.

**List thumbnail rule**: first image per PG (`min sort_order`); one Media batch per page (≤20 IDs). Missing thumbnail in batch → omit `thumbnailUrl`, log WARN, increment `pg_list_thumbnail_missing_total` (list still `200`).

**Detail image rule**: one Media batch per detail; missing linked IDs → omit from `images[]`, log WARN, increment `pg_detail_media_missing_total` (detail still `200`).

### Admin (ADMIN only)

| Method | Path | Notes |
|---|---|---|
| `POST` | `/v1/admin/pg` | `X-Idempotency-Key` required; link media before TX |
| `PUT` | `/v1/admin/pg/:pgId` | Partial update; `images.add` / `images.remove` per §4.7 |
| `DELETE` | `/v1/admin/pg/:pgId` | Soft delete (`is_active=false`) → `204` |
| `PATCH` | `/v1/admin/pg/:pgId/rooms` | Update `availableRooms` only |

**Create idempotency fingerprint**: `SHA-256(canonical_json(body))` — keys sorted lexicographically, arrays preserve order.

## 4. Search engine (§11.1)

CTE pipeline: `pg_agg` → `filtered_pgs` → `COUNT(*)` + paginated page.

- `startingRent` = `MIN(monthly_rent)` over **all** room types (not filter-matched rows only)
- `availability=FULL` → PG-level `has_availability = FALSE` (every room type at 0)
- `totalElements` = count of `filtered_pgs` rows, never joined room rows
- `minRent > maxRent` → `400 VALIDATION_ERROR`

## 5. Inbound / outbound S2S calls

**Inbound**: Auth proxy (Phase 5) or direct tests with `X-Internal-Service-Key` + identity headers.

**Outbound** (`src/media/media.client.ts` → Media Service):

| Call | Path |
|---|---|
| Batch lookup | `GET {MEDIA_SERVICE_URL}/internal/v1/media/batch?ids=` |
| Link | `POST .../internal/v1/media/{mediaId}/link` |
| Unlink | `POST .../internal/v1/media/{mediaId}/unlink` |

PG validates media **existence** only (no ownership check). Media failures on link/batch → `503 SERVICE_UNAVAILABLE`; unlink failures are logged (best-effort).

## 6. Environment variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `PORT` | No | `8084` | HTTP listen port |
| `DATABASE_URL` | Yes | — | PostgreSQL `pg` DB |
| `INTERNAL_SERVICE_KEY` | Yes | — | S2S shared secret |
| `MEDIA_SERVICE_URL` | No | `http://localhost:8083` | Media Service base URL |
| `REDIS_URL` | No | `redis://localhost:6379` | Search cache |
| `SEARCH_CACHE_TTL_SEC` | No | `300` | Cache TTL (seconds) |
| `LOG_LEVEL` | No | `info` | Pino level |
| `NODE_ENV` | No | `development` | Environment |

## 7. Source layout (`src/`)

```
src/
├── main.ts / app.module.ts
├── common/
│   ├── auth/              # InternalRequestGuard, RolesGuard, decorators
│   ├── config/env.schema.ts
│   ├── constants.ts       # PG_LIST_SIZE, headers, availability filter
│   ├── error-codes.ts, http-exception.filter.ts
│   ├── metrics.interceptor.ts  # + pg_list_thumbnail_missing_total, redis_cache_bypass_total
│   ├── canonical-json.ts, phone.util.ts, uuid.pipe.ts
│   └── pagination/
│       ├── pagination.util.ts
│       └── sort-whitelist.ts   # PG_LIST_SORT (§4.5.1)
├── redis/redis.module.ts       # ioredis; fail-open cache GET/SET
├── media/media.client.ts
├── reference/                  # GET /v1/cities, /v1/amenities
├── pg/
│   ├── pg.controller.ts        # PgController + AdminPgController
│   ├── pg.service.ts
│   ├── pg-search.service.ts    # §11.1 CTE SQL + Redis cache
│   ├── pg-idempotency.service.ts
│   ├── pg-cleanup.service.ts
│   └── dto/
├── prisma/prisma.module.ts
└── health/health.controller.ts   # Postgres required; Redis optional on /health/ready
```

## 8. Health, metrics, logging

| Endpoint | Auth | Check |
|---|---|---|
| `GET /health` | Public | `{ status: 'ok' }` |
| `GET /health/live` | Public | Liveness |
| `GET /health/ready` | Public | PostgreSQL required; Redis optional (§4.9) |
| `GET /metrics` | Public | Prometheus |

Metrics: `http_request_duration_seconds`, `pg_list_thumbnail_missing_total`, `pg_detail_media_missing_total`, `redis_cache_bypass_total{service="pg"}`.

## 9. Background jobs

`PgCleanupService` — cron `0 2 * * *` (02:00 UTC): purge `pg_idempotency_keys` older than 24h.

## 10. Tests (§16.2 subset)

`test/pg.e2e.spec.ts` — 19 cases against real Postgres (`:5435`) and Redis (`:6379`); Media mocked via **nock**:

- Reference endpoints (seeded cities/amenities)
- Admin create, idempotency (retry + fingerprint mismatch)
- City validation, media link-before-commit
- Authz (CUSTOMER denied admin routes)
- Pagination/sort bounds, `minRent > maxRent`
- Availability FULL at PG level
- List thumbnail via one Media batch
- Detail `200` with missing batch images omitted (not `503`)
- Soft delete, image add/remove update, PATCH rooms
- Idempotency row purge

## 11. OpenAPI

Internal JSON spec at `GET /docs-json` (OpenAPI 3.1, no Swagger UI). Auth aggregates into public `/docs` on :8080.

## 12. Run locally

```bash
cd backend && pnpm infra:up
cd pg && cp .env.example .env
pnpm install && pnpm exec prisma migrate deploy
pnpm dev    # :8084

curl http://localhost:8084/v1/cities \
  -H "X-Internal-Service-Key: local-dev-secret" \
  -H "X-User-Id: 550e8400-e29b-41d4-a716-446655440000" \
  -H "X-User-Role: CUSTOMER"

pnpm test
```

## 13. Owner dashboard (`src/owner/`)

Multi-tenant scoping: each owner is a tenant. Every `/v1/owner/*` handler takes the ownerId from `X-User-Id` (set by the gateway from the owner JWT, never from the body) and filters through `pg_owners`. A PG the owner isn't assigned to returns **404**, exactly like a missing PG.

**Schema** (migration `20261213190000_owner_dashboard`):
- `pg.is_paused`: paused PGs are excluded from browse, search and customer detail (404). Search cache is cleared on owner edits and approvals.
- `pg_rooms.deposit` (nullable), also returned on room objects.
- `pg_owners (pg_id, owner_id, assigned_by, assigned_at)`: many-to-many.
- `pg_change_requests`: `UPDATE_DETAILS` / `NEW_PG`, status `PENDING → APPROVED | REJECTED | CANCELLED`, JSON payload. Partial unique index allows one pending details change per PG.
- `pg_audit_log`: field-level history `{ fields: [{field, old, new}], meta }` for owner edits, requests, approvals and assignments.

**Owner endpoints** (role `OWNER`):

| Method | Path | Applies |
|---|---|---|
| GET | `/v1/owner/reference` | Cities + amenities |
| GET | `/v1/owner/pgs` · `/v1/owner/pgs/:pgId` | Summaries / detail incl. paused + pending change |
| PATCH | `/v1/owner/pgs/:pgId/rooms` | **Live**: rent, deposit, total/available per room type (new room types allowed) |
| PUT | `/v1/owner/pgs/:pgId/amenities` | **Live** |
| PUT | `/v1/owner/pgs/:pgId/pause` | **Live** `{ paused }` |
| POST | `/v1/owner/pgs/:pgId/change-requests` | **Needs approval**: name, description, address, city, lat/long, contact, `images {add, remove}` (409 if one is pending) |
| POST | `/v1/owner/change-requests` | **Needs approval**: new PG |
| GET / DELETE | `/v1/owner/change-requests[/:id]` | My requests / cancel pending |
| GET | `/v1/owner/pgs/:pgId/audit` | History |

**Admin endpoints** (role `ADMIN`): `GET /v1/admin/pg?q=` (PG picker, includes paused), `GET /v1/admin/pg/:pgId/audit`, `GET /v1/admin/pg-owners/summary?ownerIds=`, `GET /v1/admin/pg-owners/:ownerId/pgs`, `PUT|DELETE /v1/admin/pg-owners/:ownerId/pgs/:pgId`, `GET /v1/admin/pg-change-requests[?status=]`, `GET /v1/admin/pg-change-requests/:id` (with photo URLs), `POST .../:id/approve` (applies via `updatePg` / creates the PG and assigns the requester), `POST .../:id/reject { note? }`. Approve/reject claim the row atomically, so a request can't be applied twice.

## Change Log

| Version | Date | Notes |
|---|---|---|
| 1.1 | 2026-12-13 | Owner dashboard: pause, deposit, owner assignments, change requests, audit log (§13). `UpdatePgDto` lat/long accept decimals |
| 1.0 | 2026-06-30 | Initial sub-doc — Phase 4 PG Service |
