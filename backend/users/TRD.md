# FindMyPG — User Service TRD (V1 sub-doc)

| Field | Value |
|---|---|
| **Service** | users |
| **Port** | 8082 |
| **Parent TRD** | ../FindMyPG - Technical Requirements Document (V1).md |
| **Parent version** | 1.36 |
| **Last updated** | 2026-06-30 |

> Sub-document scoped to this service only. Cross-cutting rules (identity headers,
> error envelope, S2S key) remain in the parent TRD.

## 1. Responsibilities & boundaries

- Create and manage user profiles (`users` table) after Auth OTP signup
- Resolve `profilePhotoUrl` via Media Service batch lookup
- Link/unlink profile photos per §4.7 (link before commit; unlink after commit)
- Admin paginated user list (`GET /v1/admin/users`)
- **Must NOT** validate JWTs — reads `X-User-Id` / `X-User-Role` from Auth-injected headers
- **Must NOT** be publicly accessible

## 2. Database schema

Prisma model `User` maps to `users`:

| Column | Type | Notes |
|---|---|---|
| `user_id` | UUID PK | Matches Auth `user_auth.user_id` |
| `full_name` | VARCHAR(100) | Alphanumeric + spaces |
| `age` | INT nullable | CHECK 16–100 (migration `chk_age_range`) |
| `profile_photo_media_id` | UUID nullable | Logical FK to Media Service |
| `created_at` / `updated_at` | TIMESTAMPTZ | |

## 3. API endpoints

| Method | Path | Auth | Behavior |
|---|---|---|---|
| `POST` | `/v1/users` | Internal key + identity | Create profile; `201`; `409 PROFILE_ALREADY_EXISTS` if exists |
| `GET` | `/v1/users/me` | Internal key + identity | Own profile; `404 PROFILE_NOT_FOUND` before create |
| `GET` | `/v1/users/:userId` | Internal key + identity | Owner or ADMIN; `403` for other CUSTOMER |
| `PUT` | `/v1/users/:userId` | Internal key + identity | Owner or ADMIN; photo link/unlink per §4.7 |
| `GET` | `/v1/admin/users` | Internal key + ADMIN role | Paginated list; sort whitelist §4.5.1 |
| `DELETE` | `/internal/v1/users/me` | Internal key + identity | **Auth S2S only** (account deletion). Deletes own profile, then unlinks photo; `204`, idempotent |

**Response shape** (`UserResponseDto`): `userId`, `fullName`, `age`, `profilePhotoMediaId`, `profilePhotoUrl?`, `createdAt`, `updatedAt` (ISO 8601).

**Admin list**: `content[]` with `userId`, `fullName`, `age`, `createdAt`; pagination `page`, `size`, `totalElements`, `totalPages`. Paginated browse only — no phone search in V1.

## 4. Inbound / outbound S2S calls

**Inbound**: Auth Service proxy (Phase 5) with `X-Internal-Service-Key`, `X-User-Id`, `X-User-Role`.

**Outbound** (`src/media/media.client.ts` → Media Service):

| Call | Path |
|---|---|
| Batch lookup | `GET {MEDIA_SERVICE_URL}/internal/v1/media/batch?ids=` |
| Link | `POST .../internal/v1/media/{mediaId}/link` |
| Unlink | `POST .../internal/v1/media/{mediaId}/unlink` |

Headers: `X-Internal-Service-Key` (+ optional `X-Request-Id`). Media failures on link → `503 SERVICE_UNAVAILABLE`; unlink failures are logged (best-effort).

## 5. Environment variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `PORT` | No | `8082` | HTTP listen port |
| `DATABASE_URL` | Yes | — | PostgreSQL `users` DB |
| `INTERNAL_SERVICE_KEY` | Yes | — | S2S shared secret |
| `MEDIA_SERVICE_URL` | No | `http://localhost:8083` | Media Service base URL |
| `LOG_LEVEL` | No | `info` | Pino level |
| `NODE_ENV` | No | `development` | `development` \| `production` \| `test` |

## 6. Source layout (`src/`)

```
src/
├── main.ts / app.module.ts
├── common/
│   ├── auth/           # InternalRequestGuard, RolesGuard, decorators
│   ├── config/env.schema.ts
│   ├── pagination/     # sort whitelist, page helpers
│   ├── error-codes.ts, http-exception.filter.ts, metrics.interceptor.ts
│   └── uuid.pipe.ts
├── users/
│   ├── users.controller.ts
│   ├── admin-users.controller.ts
│   ├── users.service.ts
│   └── dto/
├── media/
│   └── media.client.ts
├── prisma/prisma.module.ts
└── health/health.controller.ts
```

## 7. Health, metrics, logging

| Endpoint | Auth | Check |
|---|---|---|
| `GET /health` | Public | `{ status: 'ok' }` |
| `GET /health/live` | Public | Liveness |
| `GET /health/ready` | Public | PostgreSQL ping |
| `GET /metrics` | Public | Prometheus (`http_request_duration_seconds`) |

Structured JSON logging via `nestjs-pino`.

## 8. Background jobs

None in V1.

## 9. Tests (§16.2 subset)

`test/users.e2e.spec.ts` — 17 cases:

- POST create `201`; duplicate `409`
- Photo link-before-insert with compensating unlink on failure
- GET `/me` `404` before profile; `200` after create
- GET `/:userId` owner `200`; other CUSTOMER `403`; ADMIN `200`; bad UUID `400`
- PUT other CUSTOMER `403`; replace photo (link new → commit → unlink old); clear photo
- Admin list: CUSTOMER `403`; ADMIN pagination; invalid sort `400`; `size=101` `400`; empty page

Requires Postgres on `localhost:5433`. Media calls mocked with nock.

## 10. OpenAPI

Internal JSON spec at `GET /docs-json` (OpenAPI 3.1, no Swagger UI). Auth Service aggregates this into public `GET /docs` on :8080.

## 11. Run locally

```bash
cd backend && pnpm infra:up
cd users && cp .env.example .env
pnpm install && pnpm exec prisma migrate deploy
pnpm dev    # :8082

curl -X POST http://localhost:8082/v1/users \
  -H "Content-Type: application/json" \
  -H "X-Internal-Service-Key: local-dev-secret" \
  -H "X-User-Id: 550e8400-e29b-41d4-a716-446655440000" \
  -H "X-User-Role: CUSTOMER" \
  -d '{"fullName":"Test User","age":24}'

pnpm test
```

## Change Log

| Version | Date | Notes |
|---|---|---|
| 1.2 | 2026-12-13 | Internal `DELETE /internal/v1/users/me` for account deletion |
| 1.1 | 2026-06-30 | Removed admin phone search; list is pagination/sort only |
| 1.0 | 2026-06-30 | Retroactive sub-doc for Phase 2 implementation |
