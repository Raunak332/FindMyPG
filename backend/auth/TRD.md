# FindMyPG — Auth Service TRD (V1 sub-doc)

| Field | Value |
|---|---|
| **Service** | auth |
| **Port** | 8080 |
| **Parent TRD** | ../FindMyPG - Technical Requirements Document (V1).md |
| **Parent version** | 1.36 |
| **Last updated** | 2026-06-30 |

> Sub-document scoped to this service only. Cross-cutting rules (identity headers,
> error envelope, Redis fail-closed policies §4.9) remain in the parent TRD.

## 1. Responsibilities & boundaries

- OTP signup/login via SMS (mock provider in dev; Gupshup/MSG91/Twilio stubs for prod)
- JWT access tokens (HS256, 15 min) + refresh token rotation (PostgreSQL `refresh_sessions`)
- Single JWT validation checkpoint for the platform
- Reverse proxy to User, Media, and PG services with identity header injection
- Strip spoofed `X-User-Id`, `X-User-Role`, `X-Internal-Service-Key` on ingress
- Redis: OTP store, rate limits, SMS budget, JWT `jti` blacklist (all fail-closed except N/A paths)
- Central `admin_audit_log` for successful admin write mutations
- First-admin bootstrap CLI (`scripts/bootstrap-admin.ts`)
- **Must NOT** store user profiles, media blobs, or PG listing data

## 2. Database schema

Tables: `user_auth`, `refresh_sessions`, `admin_audit_log` (see parent TRD §5.3).

Enum: `UserRole` (ADMIN, CUSTOMER).

**Phone**: stored E.164 `+91[6-9]…`; API accepts 10-digit Indian mobile only.

## 3. API endpoints (local)

| Method | Path | Auth | Notes |
|---|---|---|---|
| `POST` | `/v1/auth/otp/send` | No | CAPTCHA required; anti-enumeration |
| `POST` | `/v1/auth/otp/verify` | No | SIGNUP `201` + `profileComplete: false`; LOGIN `200` |
| `POST` | `/v1/auth/refresh` | No (refresh token body) | Rotation; reuse → `TOKEN_REUSE_DETECTED` |
| `POST` | `/v1/auth/logout` | Bearer JWT + phone | Blacklist `jti`; revoke all refresh rows |
| `GET` | `/v1/auth/sessions` | Bearer JWT | Active sessions |
| `DELETE` | `/v1/auth/sessions/:sessionId` | Bearer JWT | Per-device revoke |
| `DELETE` | `/v1/users/me` | Bearer JWT | **Account deletion, handled by Auth (not proxied).** Calls User `DELETE /internal/v1/users/me`, then deletes `user_auth` (sessions cascade), blacklists `jti`, sets `auth:deleted-user:{userId}` (TTL 900s) checked by the JWT guard. `204`; `403 ADMIN_ACCOUNT_DELETION_FORBIDDEN` for admins; `503` if User Service fails (nothing changed in Auth, safe to retry). |

**Proxied routes** (§5.6): all `/v1/users/*`, `/v1/media/*`, `/v1/pgs/*`, `/v1/cities`, `/v1/amenities`, `/v1/admin/*` — JWT required except the three auth-exempt routes above.

`GET /v1/admin/users?phoneNumber=` is **not supported** — returns `400 VALIDATION_ERROR` if sent.

**Mobile biometric unlock** (Frontend TRD §7.6): client-only; no Auth API changes. After OTP, the app may store the refresh token behind OS biometrics and call `POST /v1/auth/refresh` as today.

**Profile gate** (§5.6.1): before proxying gated routes, Auth calls User Service `GET /v1/users/me`. Missing profile → `403 PROFILE_INCOMPLETE`. Exempt: `POST /v1/users`, `GET /v1/users/me`, own `GET /v1/users/{userId}`, `/v1/media/*`.

## 4. Proxy flow

1. Strip spoofed headers (middleware)
2. Validate JWT + `jti` blacklist (Redis fail-closed)
3. API rate limit (100/min IP, 300/min user)
4. Role / ownership checks per route table
5. Forward with `X-Internal-Service-Key`, `X-User-Id`, `X-User-Role`
6. On admin write 2xx → insert `admin_audit_log` (audit failure does not roll back downstream)

## 5. Admin audit actions (§5.7.2)

| Route | action |
|---|---|
| `POST /v1/admin/pg` | `PG_CREATE` |
| `PUT /v1/admin/pg/:pgId` | `PG_UPDATE` |
| `DELETE /v1/admin/pg/:pgId` | `PG_SOFT_DELETE` |
| `PATCH /v1/admin/pg/:pgId/rooms` | `PG_ROOMS_UPDATE` |

## 6. Environment variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `PORT` | No | `8080` | HTTP listen port |
| `DATABASE_URL` | Yes | — | PostgreSQL `auth` DB |
| `DATABASE_URL_DIRECT` | No | — | Direct RDS for migrations/bootstrap |
| `REDIS_URL` | Yes | `redis://localhost:6379` | OTP, limits, blacklist |
| `INTERNAL_SERVICE_KEY` | Yes | — | S2S shared secret |
| `JWT_SECRET` | Yes | — | ≥ 32 bytes |
| `OTP_HMAC_SECRET` | Yes | — | ≥ 32 bytes |
| `USER_SERVICE_URL` | No | `http://localhost:8082` | User Service |
| `MEDIA_SERVICE_URL` | No | `http://localhost:8083` | Media Service |
| `PG_SERVICE_URL` | No | `http://localhost:8084` | PG Service |
| `SMS_PROVIDER` | No | `mock` | `mock` \| `gupshup` \| `msg91` \| `twilio` |
| `CAPTCHA_PROVIDER` | No | `mock` | `mock` \| `turnstile` |
| `SMS_HOURLY_CAP` / `SMS_DAILY_CAP` | No | 2000 / 20000 | Global SMS budget |
| `TRUST_PROXY_HOPS` | No | `0` | ALB trust in prod (`1`) |
| `LOG_LEVEL` | No | `info` | Pino level |

Dev: `SMS_PROVIDER=mock` logs OTP; `CAPTCHA_PROVIDER=mock` accepts token `test-pass`.

## 7. Source layout (`src/`)

```
src/
├── main.ts                 # Fastify trustProxy, CORS, multipart
├── app.module.ts
├── common/
│   ├── client-ip.ts
│   ├── config/env.schema.ts
│   ├── constants.ts, error-codes.ts
│   ├── http-exception.filter.ts, metrics.interceptor.ts
│   ├── phone.util.ts, public.decorator.ts
├── redis/redis.module.ts
├── auth/
│   ├── auth.controller.ts, auth.service.ts
│   ├── jwt.service.ts, otp (via auth.service)
│   ├── refresh-session.service.ts
│   ├── captcha/, sms/
│   └── dto/
├── proxy/
│   ├── proxy.controller.ts, proxy.service.ts
│   ├── route-config.ts, jwt-auth.guard.ts
│   └── strip-headers.middleware.ts
├── users/
│   ├── users.module.ts
│   └── users.client.ts       # profile gate check via GET /v1/users/me
├── admin-audit/admin-audit.service.ts
├── prisma/prisma.module.ts
└── health/health.controller.ts   # Postgres + Redis required on /health/ready
```

## 8. Health, metrics, logging

| Endpoint | Check |
|---|---|
| `GET /health/ready` | PostgreSQL + Redis (both required) |
| `GET /metrics` | Prometheus |

Metrics: `otp_send_total`, `captcha_verify_total`, `sms_global_budget_blocked_total`, `redis_operation_errors_total`, `admin_audit_writes_total`, `admin_audit_write_failures_total`, `refresh_token_reuse_detected_total`, `http_request_duration_seconds`.

## 9. Tests (§16.2 subset)

`test/auth.e2e.spec.ts` — 21 cases against real Postgres (`:5432`) and Redis (`:6379`); downstream **nock**:

- OTP send/verify, anti-enumeration, lockout, refresh rotation/reuse
- Logout phone mismatch, JWT blacklist
- Sessions list
- Proxy: 401/403, profile gate (`PROFILE_INCOMPLETE`), header injection/strip, admin phone search rejected, admin audit on 2xx/skip on 4xx
- Health readiness

## 10. OpenAPI (`/docs`)

- **Public Swagger UI**: `GET /docs` — aggregated client-facing API documentation
- **OpenAPI JSON**: `GET /docs-json` — OpenAPI 3.1 spec (auth + proxied routes)
- Auth generates its local spec from `AuthModule` controllers/DTOs (`@nestjs/swagger`)
- At startup, Auth fetches `GET /docs-json` from User (:8082), Media (:8083), and PG (:8084) using `X-Internal-Service-Key`, merges paths/schemas/tags, filters `/internal/*` and health/metrics paths, and applies `bearer` security to proxied operations
- If a downstream service is unavailable, Auth logs a warning and publishes auth-only paths (does not block startup)
- `ProxyController` is excluded from the Auth-local scan (`@ApiExcludeController`); proxied routes come from downstream specs only
- Internal services expose JSON-only `GET /docs-json` (no Swagger UI on :8082–8084)

## 11. Run locally

```bash
cd backend && pnpm infra:up
# Start internal services (:8082–8084) in separate terminals or via turbo dev

cd auth && cp .env.example .env   # set JWT_SECRET, OTP_HMAC_SECRET
pnpm install && pnpm exec prisma migrate deploy
pnpm dev    # :8080 — sole public entry point

curl -X POST http://localhost:8080/v1/auth/otp/send \
  -H "Content-Type: application/json" \
  -d '{"phoneNumber":"9876543210","intent":"SIGNUP","captchaToken":"test-pass"}'

pnpm test
pnpm bootstrap-admin -- --phone 9876543210   # after user signs up

# OpenAPI (requires users/media/pg running for full aggregation)
open http://localhost:8080/docs
curl -s http://localhost:8080/docs-json | head
```

## 12. Owner dashboard (`src/owners/`)

PG owners sign in to a separate web app (`owner-dashboard/` at the repo root). Owners are **not** `user_auth` rows and never hold the `ADMIN`/`CUSTOMER` roles.

**Tables:** `owner_accounts` (`owner_id`, unique `phone_number`, `display_name`, `is_active`, `created_by`, `last_login_at`) and `owner_refresh_sessions` (same shape as `refresh_sessions`, 7-day TTL, rotation with reuse detection).

**Admin endpoints** (customer/admin token, role `ADMIN`; written to `admin_audit_log`):

| Method | Path | Notes |
|---|---|---|
| POST | `/v1/admin/owners` | `{ phoneNumber, displayName? }`. Mobile number only; no PG needed. 409 `OWNER_ALREADY_EXISTS` |
| GET | `/v1/admin/owners?q=&page=&size=` | Search by number digits or name |
| GET | `/v1/admin/owners/:ownerId` | |
| PATCH | `/v1/admin/owners/:ownerId` | `{ displayName?, isActive? }`. Deactivating revokes refresh sessions; the guard refuses access tokens on the next request |

PG assignment is owned by PG Service (`/v1/admin/pg-owners/*`, proxied).

**Owner login** (`/v1/owner-auth/*`): `otp/send` only sends to an **active** owner (else 404 `OWNER_NOT_REGISTERED`, after rate limits), OTP intent `OWNER_LOGIN` so customer OTPs can't be reused; `otp/verify` → `{ ownerId, accessToken, refreshToken, expiresIn, owner }`; `refresh`; `logout`; `me`.

**Owner JWT:** `aud = findmypg-owner-dashboard`, `role = OWNER`, `ownerId` claim, signed with `OWNER_JWT_SECRET` (falls back to `JWT_SECRET`; set it separately in prod). 15-minute access tokens.

**Gateway rules** (`tokenScopeFor` in `jwt-auth.guard.ts`): `/v1/owner/*` and `/v1/owner-auth/*` accept owner tokens only; every other route refuses them, except `POST /v1/media/upload` (owners upload listing photos). For owner tokens the guard checks `owner_accounts.is_active` on every request. `/v1/owner/*` is proxied to PG Service with `X-User-Id = ownerId`, `X-User-Role = OWNER` and skips the customer profile gate.

## Change Log

| Version | Date | Notes |
|---|---|---|
| 1.3 | 2026-12-13 | Owner dashboard: owner accounts, owner OTP login and JWT audience, admin owner endpoints, owner/admin proxy routes (§12) |
| 1.2 | 2026-12-13 | Self-service account deletion `DELETE /v1/users/me` (`src/account/`) |
| 1.1 | 2026-06-30 | Phase 6 — OpenAPI aggregation at `/docs`, downstream merge from `/docs-json` |
| 1.0 | 2026-06-30 | Initial sub-doc — Phase 5 Auth Service |
