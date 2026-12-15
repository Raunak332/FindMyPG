# FindMyPG — Technical Requirements Document (V1)

| Field | Value |
|---|---|
| **Document Version** | 1.36 |
| **Status** | Draft |
| **Source PRD** | FindMyPG - Product Requirements Document (V1) |
| **Backend Stack** | Node.js 20 LTS + TypeScript + NestJS |
| **Auth Model** | Centralized — Auth Service validates JWT and proxies all traffic |
| **Last Updated** | 2026-06-30 |
| **Audience** | Backend engineers, frontend engineers, DevOps, QA, security reviewers |

> **Change Log**
> - **v1.36 (2026-06-30)** — **Profile gate (dual enforcement)**: Auth proxy returns `403 PROFILE_INCOMPLETE` on browse/PG/admin routes when User Service has no profile row; exempt `POST /v1/users`, `GET /v1/users/me`, own `GET /v1/users/{userId}`, and all `/v1/media/*` during setup (§5.6.1, §17.2).
> - **v1.35 (2026-06-30)** — Mobile biometric app unlock documented as **client-only** (Frontend TRD §7.6): no new Auth endpoints; existing refresh/logout/session semantics unchanged (§5.2.2).
> - **v1.34 (2026-06-30)** — Removed admin phone search: no `phoneNumber` on `GET /v1/admin/users`; Auth proxy no longer resolves phone → `userId`; User Service list is pagination/sort only (§6.3.5).
> - **v1.33 (2026-06-30)** — PG detail: omit missing batch images (`200`, `pg_detail_media_missing_total`) instead of `503` (§8.5.4). Search: `amenityIds` max 10, no duplicates, active-FK validation (§8.5.5). Auth: multipart proxy read timeout **120s** (§9.4). OTP verify: structured `details[].remainingAttempts` on `INVALID_OTP` (§5.4.2).
> - **v1.32 (2026-06-30)** — Phase 6 OpenAPI: internal services publish JSON-only `GET /docs-json`; Auth aggregates at public `GET /docs` + `/docs-json` (OpenAPI 3.1, runtime merge with graceful degradation). App. F updated.
> - **v1.31 (2026-06-30)** — Auth Service implemented (`backend/auth/`). Service sub-doc `auth/TRD.md` (§5, §9, §5.7). Appendix F: expanded `auth/src/` module tree (OTP, JWT, proxy, admin audit). §3.2: `auth/TRD.md` entry.
> - **v1.30 (2026-06-30)** — PG Service implemented (`backend/pg/`). Service sub-doc `pg/TRD.md` (§8, §11, §4.5/§4.7/§4.8). Appendix F: expanded `pg/src/` module tree (search, Redis cache, idempotency, Media client). §3.2: `pg/TRD.md` entry.
> - **v1.29 (2026-06-30)** — Media Service implemented (`backend/media/`). **Service TRD sub-docs**: each service folder now has `TRD.md` (users retroactive, media new); §3.2 documents convention. Appendix F: `media/src/` module tree. §7.2: `MEDIA_PUBLIC_BASE_URL` for local MinIO vs prod CDN.
> - **v1.28 (2026-06-30)** — User Service implemented (`backend/users/`). §6.3.1: `fullName` validation aligned with §6.3.4 (alphanumeric + spaces). §6.3.5 expanded: admin list query params, response envelope, optional `userId` filter; phone search delegated to Auth proxy (client sends `phoneNumber` to Auth; Auth resolves `user_auth.user_id` and proxies `?userId=` to User Service). §5.6: admin phone-search note. Appendix F: explicit `users/src/` module tree.
> - **v1.27 (2026-06-30)** — Repository structure reconciled to a flat `backend/` layout with fully **self-contained services** (`auth`, `users`, `media`, `pg`). Removed the shared workspace packages (`packages/shared-*`); each service now keeps its own helpers (guards, error codes/filter, enums, constants, env schema, sort whitelist, client-ip) under `src/common/`. The monorepo root is dev-only (pnpm workspace + Turborepo + `docker-compose.yml`) so any service can later be lifted into its own repo. Updated §3.1, §3.2, §3.3, §4.5.1 (path only), §5.6, §5.7.1, §5.7.2, §9.2, §12.7.1, §14.3, and Appendices F/G/H. **No behavioral specs changed** (endpoints, schemas, status/error codes, auth/header semantics are unchanged).

---

## Table of Contents

1. [Purpose & Scope](#1-purpose--scope)
2. [System Context & Architecture](#2-system-context--architecture)
3. [Technology Stack](#3-technology-stack)
4. [Cross-Cutting Concerns](#4-cross-cutting-concerns)
5. [Auth Service — Technical Specification](#5-auth-service--technical-specification)
6. [User Service — Technical Specification](#6-user-service--technical-specification)
7. [Media Service — Technical Specification](#7-media-service--technical-specification)
8. [PG Service — Technical Specification](#8-pg-service--technical-specification)
9. [Auth Service Routing & Inter-Service Communication](#9-auth-service-routing--inter-service-communication)
10. [Database Design (Per Service)](#10-database-design-per-service)
11. [Search & Filtering Engine](#11-search--filtering-engine)
12. [Security Requirements](#12-security-requirements)
13. [Non-Functional Requirements](#13-non-functional-requirements)
14. [Infrastructure & Deployment](#14-infrastructure--deployment)
15. [Observability & Operations](#15-observability--operations)
16. [Testing Strategy](#16-testing-strategy)
17. [Error Handling & API Contracts](#17-error-handling--api-contracts)
18. [V1 User Journey — Technical Flows](#18-v1-user-journey--technical-flows)
19. [Out of Scope (V1)](#19-out-of-scope-v1)
20. [Appendices](#20-appendices)

---

## 1. Purpose & Scope

### 1.1 Purpose

This Technical Requirements Document (TRD) translates the FindMyPG Product Requirements Document (V1) into implementable engineering specifications. It defines:

- Microservice boundaries, responsibilities, and ownership
- Database schemas, indexes, and constraints
- REST API contracts (request/response, status codes, validation)
- Authentication, authorization, and session lifecycle
- Infrastructure, deployment, monitoring, and operational requirements
- Non-functional requirements (performance, availability, scalability)
- Testing and quality gates for V1 release

### 1.2 Product Summary

**FindMyPG** is a platform for students and working professionals to discover Paying Guest (PG) accommodations across Indian metropolitan cities. V1 focuses on:

- **Customer**: sign up, log in, browse/search/filter PGs, view details, contact owners
- **Admin**: CRUD on PG listings, photo uploads, room availability, amenities, user management, fraud removal

### 1.3 V1 In Scope

| Capability | Customer | Admin |
|---|---|---|
| Phone-based signup/login (OTP via SMS) | ✅ | ✅ |
| JWT + refresh token auth (multi-device sessions) | ✅ | ✅ |
| Browse all PG listings (login required) | ✅ | ✅ |
| Reference data (cities, amenities) | ✅ | ✅ |
| Search with filters (cityId, room type, rent, amenityIds, availability) | ✅ | ✅ |
| View PG detail (photos, amenities, rooms, contact) | ✅ | ✅ |
| Contact PG owner (phone) | ✅ | ✅ |
| Create/update/delete PG listings | ❌ | ✅ |
| Upload PG images | ❌ | ✅ |
| Manage room availability | ❌ | ✅ |
| Manage amenities | ❌ | ✅ |
| Manage users | ❌ | ✅ |
| Remove fraudulent listings | ❌ | ✅ |

### 1.4 V1 Out of Scope

See [Section 19](#19-out-of-scope-v1) for explicit exclusions (wishlist, reviews, maps, AI search, booking, payments, etc.).

---

## 2. System Context & Architecture

### 2.1 High-Level Context Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│                           CLIENTS (V1)                                  │
│   Web App (React/Next.js recommended)  │  Mobile Web (responsive)       │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │ HTTPS  (ALL API traffic)
                                ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                     AUTH SERVICE  (public entry point)                │
│   - TLS termination (via ALB)                                           │
│   - Signup / login via OTP / refresh / logout (handled locally)         │
│   - JWT validation (single checkpoint — only service that reads JWT)    │
│   - Role check (ADMIN vs CUSTOMER) before proxying admin routes         │
│   - Strip client identity headers (X-User-Id, X-User-Role)            │
│   - Trusted client IP (ALB + trustProxy) for per-IP rate limits (§12.7.1) │
│   - Proxy to internal services with injected identity headers           │
│   - Rate limiting, CORS                                                 │
└───────┬─────────────────────┬─────────────────────┬───────────────────┘
        │ S2S (private VPC)   │                     │
        │ X-Internal-Service-Key + X-User-Id/Role   │
        ▼                     ▼                     ▼
┌───────────┐           ┌───────────┐         ┌───────────┐
│   User    │           │   Media   │         │    PG     │
│  Service  │           │  Service  │         │  Service  │
│ (internal)│           │ (internal)│         │ (internal)│
└─────┬─────┘           └─────┬─────┘         └─────┬─────┘
      │                       │                     │
      ▼                       ▼                     ▼
┌───────────┐           ┌───────────┐         ┌───────────┐
│   user    │           │   media   │         │    pg     │
│ PostgreSQL│           │ PostgreSQL│         │ PostgreSQL│
└───────────┘           └─────┬─────┘         └───────────┘
                              │
                              ▼
                        ┌───────────┐
                        │  AWS S3   │
                        └───────────┘

        Auth Service also owns: auth (PostgreSQL)
        Shared: Redis (cache, rate-limit counters, JWT blacklist)
        Shared: Prometheus + Grafana + ELK

  ⚠ User / Media / PG services are NOT publicly reachable.
    All client requests MUST go through Auth Service.
```

### 2.1.1 Request Flow (Proxied Endpoints)

```
Client
  │  Authorization: Bearer <JWT>   (REQUIRED on all proxied routes)
  │  ❌ MUST NOT send X-User-Id or X-User-Role
  ▼
Auth Service
  │  1. Strip any client-supplied X-User-Id / X-User-Role / X-Internal-Service-Key
  │  2. Validate JWT → extract userId + role  (401 if missing/invalid)
  │  3. Check role (if /v1/admin/* route)     (403 if insufficient)
  │  4. Proxy request to target service with:
  │       X-Internal-Service-Key: <shared secret>
  │       X-User-Id: <uuid from JWT>
  │       X-User-Role: ADMIN|CUSTOMER
  │       X-Request-Id: <uuid>       (propagated)
  ▼
User / Media / PG Service
  │  1. Verify X-Internal-Service-Key (reject if missing/invalid → 401)
  │  2. Read X-User-Id / X-User-Role from headers (never from JWT)
  │  3. Execute business logic
  ▼
Response → Auth Service → Client
```

**JWT-exempt routes** (handled locally by Auth Service, no proxy):  
`POST /v1/auth/otp/send`, `POST /v1/auth/otp/verify`, `POST /v1/auth/refresh`

### 2.2 Microservice Boundaries

Each service **owns its database**. No direct cross-service database access. Cross-service data is obtained via synchronous HTTP/gRPC calls or eventual consistency patterns where acceptable.

| Service | Owns | Does NOT Own |
|---|---|---|
| **Auth Service** | Credentials, roles, refresh sessions, JWT issuance, **JWT validation, request routing/proxying, rate limiting**, **`admin_audit_log` (central admin action trail)** | Profile data, PG data, media blobs |
| **User Service** | Profile (name, age, profile photo ref) | Auth credentials, PG listings, JWT validation |
| **Media Service** | Media metadata, S3 upload orchestration, `link_count` lifecycle | PG listing logic, JWT validation |
| **PG Service** | PG listings, rooms, amenities, pg-media mappings | User profiles, raw file storage, JWT validation |

### 2.3 Architectural Principles

1. **Database-per-service**: Each microservice has an isolated PostgreSQL schema/database.
2. **Stateless services**: All application instances are horizontally scalable; session state lives in JWT + `refresh_sessions` (PostgreSQL) only.
3. **Single auth checkpoint**: Auth Service is the **only** service that validates JWTs. Downstream services trust identity headers injected by Auth Service over the private network.
4. **Never trust client identity headers**: Auth Service MUST strip `X-User-Id`, `X-User-Role`, and `X-Internal-Service-Key` from every inbound client request before processing. Per-IP rate limits and CAPTCHA `remoteip` MUST use the **trusted client IP** from Fastify `req.ip` after `trustProxy` — never the first value in `X-Forwarded-For` (§12.7.1).
5. **Fail closed on auth**: Invalid/expired/missing tokens on protected routes → `401 Unauthorized`; insufficient role → `403 Forbidden` (returned by Auth Service before proxying).
6. **Internal services are private**: User, Media, and PG services MUST NOT be exposed to the public internet. Only Auth Service receives client traffic.
7. **Idempotent writes where possible**: `POST /v1/media/upload` and `POST /v1/admin/pg` require `X-Idempotency-Key` (§4.8) so client retries never create duplicate files or listings. Room availability patches use absolute values, not deltas (§8.4.4).
8. **API-first**: OpenAPI 3.1 specs published per service; contract tests in CI.
9. **12-factor app**: Config via environment variables; logs to stdout; graceful shutdown.

### 2.4 Service Communication Patterns

| From | To | Pattern | Purpose |
|---|---|---|---|
| Client | Auth | Sync REST | **All** API traffic (auth + proxied routes) |
| Auth | User | Sync REST (S2S) | Profile CRUD; inject `X-User-Id`, `X-User-Role` |
| Auth | Media | Sync REST (S2S) | Media upload/fetch; inject identity headers |
| Auth | PG | Sync REST (S2S) | Browse, search, admin CRUD; inject identity headers |
| Auth | User | — | No direct S2S on signup; client creates profile via `POST /v1/users` after OTP |
| User | Media | Sync REST (S2S) | Increment/decrement `link_count` when profile photo is set or changed; `X-Internal-Service-Key` only |
| PG | Media | Sync REST (S2S) | Batch-resolve image URLs on PG detail; validate `mediaId` exists; increment/decrement `link_count` on PG image attach/detach; `X-Internal-Service-Key` only |
| All | Redis | Sync | Cache hot PG listings, rate limits |

**Recommendation for V1**: Use **synchronous REST** over HTTP/JSON within a private VPC. Auth Service is the sole public-facing HTTP service.

---

## 3. Technology Stack

Backend implementation uses **Node.js + TypeScript**. All other infrastructure choices align with the PRD.

| Layer | Technology | Version Guidance | Notes |
|---|---|---|---|
| Runtime | Node.js | 20 LTS | Event-loop I/O model; run ≥ 2 instances in prod |
| Language | TypeScript | 5.x | Strict mode enabled (`strict: true`) |
| Backend framework | NestJS | 10.x | Modules, DI, Guards, Interceptors, Pipes |
| HTTP adapter | Fastify (via `@nestjs/platform-fastify`) | — | Preferred over Express for lower overhead |
| ORM | Prisma | 5.x | Type-safe queries, migrations per service |
| Validation | `class-validator` + `class-transformer` | — | DTO validation via NestJS `ValidationPipe` |
| API docs | `@nestjs/swagger` | — | OpenAPI 3.1 auto-generated from DTOs/controllers |
| Auth (JWT) | `@nestjs/jwt` + `jsonwebtoken` | — | HS256 signing + verification; **Auth Service only** |
| HTTP proxy | `@nestjs/axios` + custom `ProxyModule` | — | Auth Service forwards requests to internal services |
| OTP hashing | Node.js `crypto` (`createHmac('sha256')`) | — | HMAC-SHA256 of 6-digit OTP in Redis; constant-time verify |
| Token hashing | Node.js `crypto` (`createHash('sha256')`) | — | Refresh token lookup hashes in `refresh_sessions` |
| AWS SDK | `@aws-sdk/client-s3` | v3 | S3 uploads; use IAM roles on ECS tasks |
| Redis client | `ioredis` | — | Cache, rate limits, OTP store, JWT blacklist |
| HTTP client (inter-service) | `@nestjs/axios` or `undici` | — | Auth → internal services; PG → Media |
| SMS / OTP provider | **TBD** — Gupshup (preferred), MSG91, Twilio | — | Pluggable via `SmsProvider` interface in Auth Service |
| CAPTCHA (OTP send) | **Cloudflare Turnstile** (preferred) | — | Pluggable via `CaptchaProvider` interface; `mock` in local dev (§5.2.4) |
| File type detection | `file-type` | — | Magic-byte MIME validation on uploads |
| Scheduling | `@nestjs/schedule` | — | Orphan media cleanup cron job |
| Database | PostgreSQL | 16.x | One DB per service (or schema-per-service in dev) |
| Cache | Redis | 7.x | Cluster mode in prod |
| Object storage | AWS S3 | — | Standard tier; optional S3 lifecycle rules as a safety net (orphan detection uses `link_count` in `media`) |
| Containerization | Docker | — | Multi-stage builds, non-root user, Alpine base |
| Orchestration | AWS ECS or Kubernetes | — | ECS Fargate recommended for V1 simplicity |
| Monitoring | Prometheus + Grafana | — | `prom-client` + `@nestjs/terminus` metrics |
| Tracing | OpenTelemetry SDK | — | `@opentelemetry/sdk-node` + auto-instrumentation |
| Logging | Pino (`nestjs-pino`) | — | Structured JSON to stdout → ELK |
| CI/CD | GitHub Actions / AWS CodePipeline | — | Build, test, scan, deploy per service |
| Package manager | pnpm | 9.x | Monorepo workspaces |

### 3.1 Recommended Frontend (Not in PRD — Engineering Addendum)

V1 client is unspecified in PRD. Recommended:

- **Next.js 14+** (App Router) with TypeScript
- **TanStack Query** for API caching
- **Zustand** or React Context for auth token storage
- Responsive mobile-first UI for metro city users on mobile networks

Each backend service owns its own request/response DTOs and types (there is no shared types package in V1 — see §3.2). The frontend keeps its own copy of the request/response types or generates them from each service's published OpenAPI spec (§2.3, App. F).

#### 3.1.1 Signup UX — Two screens

| Screen | API calls | Result |
|---|---|---|
| **1. OTP screen** | Complete CAPTCHA → `POST /v1/auth/otp/send` (with `captchaToken`) → `POST /v1/auth/otp/verify` | User exists in `auth` only; JWT + `sessionId` issued; store `refreshToken` + `sessionId` securely; `profileComplete: false` |
| **2. Profile Details screen** | `POST /v1/users` `{ fullName, age, profilePhotoMediaId? }` | User row created in `user`; navigate to main app |

Frontend MUST NOT allow skipping Profile Details on first signup (`profileComplete: false`). **Auth Service enforces server-side**: proxied routes (browse, PG detail, cities, amenities, admin) return `403 PROFILE_INCOMPLETE` until `POST /v1/users` succeeds — see §5.6.1. On returning login, use `GET /v1/users/me` (preferred) or `GET /v1/users/{userId}` where `{userId}` matches the JWT `userId` claim — to detect incomplete profile.

**CAPTCHA on OTP screen (web):** Render Cloudflare Turnstile (managed mode) before enabling "Send OTP". Pass the one-time `captchaToken` in each `POST /v1/auth/otp/send` request; reset the widget after send, failure, or token expiry (~2 min). Site key: `VITE_TURNSTILE_SITE_KEY` (public). Mobile apps: embed Turnstile in a WebView on the OTP screen for V1, or use native attestation in a later release.

#### 3.1.2 Browse & search UX — pagination

Browse and search list pages MUST use `size=20` (or omit `size` — server default is `20`). Do **not** request `size>20` on `GET /v1/pgs` or `GET /v1/pgs/search` — the API rejects it with `400 VALIDATION_ERROR` (§4.5.2). This aligns the page size with the Media batch limit so each list response resolves all card thumbnails in one backend call.

### 3.2 Monorepo Structure

**Flat layout, fully self-contained services.** V1 uses a flat `backend/` layout where each service is an independent, self-contained NestJS application. There are **no shared workspace packages** — each service keeps its own helpers (guards, error codes/filter, enums, constants, env schema, sort whitelist, client-ip) under `src/common/`. The monorepo root is a **dev-only** convenience (pnpm workspace + Turborepo + local `docker-compose.yml`); nothing service-critical lives at the root, so any single service can later be lifted into its own Git repository, with its own CI/CD and deployment, by copying its folder.

```
backend/
├── auth/                      # NestJS — port 8080 (PUBLIC — all client traffic)
│   ├── TRD.md                 # Service sub-doc (§5, §9)
│   ├── scripts/bootstrap-admin.ts
│   └── src/common/            # error filter, error codes, client-ip (§12.7.1)
│   ├── package.json  tsconfig.json  Dockerfile  .env.example  jest.config.ts
├── users/                     # NestJS — port 8082 (INTERNAL only)
│   ├── TRD.md                 # Service sub-doc (§6)
│   └── src/common/            # InternalRequestGuard, RolesGuard, @CurrentUser, @Public, sort whitelist
├── media/                     # NestJS — port 8083 (INTERNAL only)
│   ├── TRD.md                 # Service sub-doc (§7)
│   └── src/common/            # InternalRequestGuard, RolesGuard, @CurrentUser, @Public
├── pg/                        # NestJS — port 8084 (INTERNAL only)
│   ├── TRD.md                 # Service sub-doc (§8, §11)
│   └── src/common/            # InternalRequestGuard, RolesGuard, @CurrentUser, @Public, sort whitelist
├── docker-compose.yml         # Local Postgres × 4, Redis, MinIO (S3)
├── pnpm-workspace.yaml        # dev-only: lists auth, users, media, pg
├── turbo.json                 # Turborepo for parallel build/test/dev across services
└── package.json               # dev-only root (private); convenience scripts only
```

Each service folder contains **`TRD.md`**, a scoped sub-document aligned with the parent TRD. Engineers working on a single service should read that service's `TRD.md` first; consult the parent TRD for cross-service contracts (identity headers §4.2, error envelope §17.1, build order). Behavioral changes update **both** the parent TRD section and the service `TRD.md` in the same change set.

There is **no separate API Gateway**. Auth Service fulfills both auth and gateway responsibilities. There is **no shared library package** — wire-contract consistency across services (error envelope §17.1, error codes §17.2, identity headers §4.2) is enforced by this TRD and the contract tests (§16), not by a shared dependency.

Each service is an independent NestJS application with its own:
- `prisma/schema.prisma` and migration history
- `package.json` (complete dependency list) and **standalone** `tsconfig.json` (does not extend a root config)
- `Dockerfile` (build context is the service folder only)
- Environment config (`.env.example`)
- Jest test suite
- `src/common/` helpers (copied per service; no cross-service imports)

### 3.3 Key npm Dependencies (Per Service)

| Concern | Package | Used By |
|---|---|---|
| Framework | `@nestjs/common`, `@nestjs/core`, `@nestjs/platform-fastify` | All |
| Config | `@nestjs/config`, `zod` (env schema) | All |
| Database | `@prisma/client`, `prisma` (dev) | All |
| JWT (sign + verify) | `@nestjs/jwt`, `jsonwebtoken`, `crypto` | **Auth Service only** |
| Internal auth guard | Custom `InternalRequestGuard` in each service's `src/common/auth` (copied per service) | User, Media, PG |
| Validation | `class-validator`, `class-transformer` | All |
| Swagger | `@nestjs/swagger` | All |
| Health | `@nestjs/terminus` | All |
| Metrics | `prom-client` | All |
| Logging | `nestjs-pino`, `pino-pretty` (dev only) | All |
| S3 (media only) | `@aws-sdk/client-s3`, `@aws-sdk/lib-storage` | Media |
| Redis | `ioredis`, `@nestjs-modules/ioredis` | Auth, PG |
| HTTP proxy | `@nestjs/axios` | Auth (proxy), PG (→ Media) |
| Testing | `jest`, `@nestjs/testing`, `supertest`, `@testcontainers/postgresql` | All |

---

## 4. Cross-Cutting Concerns

### 4.1 Correlation & Tracing

Every inbound request MUST receive or generate:

```
X-Request-Id: <uuid>
X-Trace-Id: <uuid>   (optional, for distributed tracing)
```

All log lines and downstream service calls MUST propagate `X-Request-Id`.

**Implementation**: OpenTelemetry Node SDK (`@opentelemetry/sdk-node`) with auto-instrumentation for HTTP, PostgreSQL (Prisma), and Redis. Propagate `traceId` via `nestjs-pino` mixin and outbound `X-Trace-Id` headers on inter-service calls.

### 4.2 Standard HTTP Headers

#### Client → Auth Service (public)

| Header | Required | Purpose |
|---|---|---|
| `Authorization: Bearer <accessToken>` | Proxied routes + logout | JWT — validated by Auth Service; converted to `X-User-Id` on proxy |
| `Content-Type: application/json` | JSON bodies | Request format |
| `Content-Type: multipart/form-data` | File uploads | Media upload via Auth proxy |
| `X-Request-Id` | Optional | Correlation; Auth generates if absent |
| `X-Idempotency-Key` | **Required** on `POST /v1/media/upload` and `POST /v1/admin/pg` | Client-generated UUID v4 (1–128 chars); same key on retry → same result (§4.8) |
| `Accept: application/json` | Recommended | Response format |

**Client MUST NOT send** (Auth Service strips on ingress):

| Header | Why forbidden |
|---|---|
| `X-User-Id` | Identity is derived from JWT by Auth Service only |
| `X-User-Role` | Role is derived from JWT by Auth Service only |
| `X-Internal-Service-Key` | Internal secret; client must never possess this |
| `X-Real-IP`, `True-Client-IP`, `CF-Connecting-IP` | Stripped on ingress; Auth MUST NOT use for rate limits (§12.7.1) |

> **`X-Forwarded-For`**: Clients may send it, but Auth MUST NOT read the leftmost value for rate limits. Use `getClientIp(req)` / Fastify `req.ip` with `trustProxy` (§12.7.1). ALB appends the real client IP to this header in production.

#### Auth Service → Internal Services (S2S, private network)

| Header | Required | Purpose |
|---|---|---|
| `X-Internal-Service-Key` | **Always** | Proves request originated from Auth Service (or authorized internal caller) |
| `X-User-Id` | Authenticated routes | UUID extracted from validated JWT |
| `X-User-Role` | Authenticated routes | `ADMIN` or `CUSTOMER` from JWT claims |
| `X-Request-Id` | Always | Propagated from client request |
| `X-Idempotency-Key` | When present on client request | Propagated unchanged on proxied `POST /v1/media/upload` and `POST /v1/admin/pg` |
| `X-Trace-Id` | Optional | Distributed tracing |

#### User Service → Media Service (direct S2S)

| Header | Required | Purpose |
|---|---|---|
| `X-Internal-Service-Key` | **Always** | Shared internal secret |
| `X-Request-Id` | Always | Propagated |

Used for `POST /internal/v1/media/{mediaId}/link` and `/unlink` when a profile photo is attached or changed. No `X-User-Id` required — ownership was validated before the User Service persisted the reference.

#### PG Service → Media Service (direct S2S)

| Header | Required | Purpose |
|---|---|---|
| `X-Internal-Service-Key` | **Always** | Shared internal secret |
| `X-Request-Id` | Always | Propagated |

Used to validate `mediaId` exists, batch-resolve image URLs on PG detail (`GET /internal/v1/media/batch?ids=...`), and to call link/unlink when PG images are attached or detached. No `X-User-Id` unless PG is forwarding user context for ownership checks.

### 4.3 Time & Locale

- All timestamps stored in **UTC** (`TIMESTAMP WITH TIME ZONE` in PostgreSQL).
- API responses use **ISO 8601** format: `2026-06-22T10:30:00Z`.
- Currency: **INR**; rent displayed as integer rupees (no paise in V1).
- Phone numbers: **India-only in V1.** Clients MUST send a bare **10-digit** Indian mobile (`^[6-9]\d{9}$`) — no country code, no leading `0`, no spaces or dashes. The API rejects `+91…`, `0`-prefixed, or formatted variants with `400 INVALID_PHONE_NUMBER`. Server stores **E.164** internally (`+919876543210`) by prepending `+91` to the validated 10 digits; UI displays the 10-digit form only.

### 4.4 UUID Generation

- All primary keys: **UUID v4** (or UUID v7 for time-sortable IDs).
- Generated server-side; clients MUST NOT supply IDs on create (except where updating existing resources).

### 4.5 Pagination (List Endpoints)

List endpoints share a common response envelope and validation rules. **`size` maximum is endpoint-specific** (§4.5.2) — do not assume every list allows `size=100`.

| Query Param | Type | Default | Min | Max (global) |
|---|---|---|---|---|
| `page` | integer (0-based) | `0` | `0` | — |
| `size` | integer | `20` | `1` | **Endpoint-specific** (§4.5.2) |
| `sort` | string | Endpoint-specific (see §4.5.1) | — | — |

**Validation** (apply before running the list query):
- `page`: MUST be a non-negative integer. Omitted → `0`. Negative or non-integer (e.g. `page=-1`, `page=abc`) → `400 VALIDATION_ERROR`.
- `size`: MUST be an integer in the endpoint's allowed range (§4.5.2). Omitted → `20`. `size=0`, negative, above the endpoint max, or non-integer → `400 VALIDATION_ERROR`.
- **`page` past end**: If `totalElements > 0` and `page >= totalPages` → **`200 OK`** with `content: []`, echoing the requested `page` and `size`, and correct `totalElements` / `totalPages` (not an error). If `totalElements = 0` → `200 OK` with `content: []`, `totalPages: 0`.

Response envelope:

```json
{
  "content": [ ... ],
  "page": 0,
  "size": 20,
  "totalElements": 142,
  "totalPages": 8
}
```

#### 4.5.1 Sort Parameter — Whitelist (ORDER BY Injection Prevention)

`ORDER BY` column names and sort directions **cannot** be bound as SQL parameters (unlike `WHERE` values). Any list endpoint that accepts a `sort` query param MUST map client input to a **fixed server-side whitelist** before building SQL or Prisma `orderBy`. Never interpolate user input into `ORDER BY` (e.g. `ORDER BY ${sort}` or `` prisma.$queryRaw`... ORDER BY ${sort}` ``).

**Format**: `{field},{direction}` — comma-separated, no spaces.

| Part | Allowed values | Notes |
|---|---|---|
| `field` | Endpoint-specific camelCase API names (see tables below) | Must match exactly |
| `direction` | `asc`, `desc` | Lowercase only |

**Validation**:
- Omitted `sort` → use endpoint default from table below.
- Unknown field, unknown direction, malformed string (missing comma, extra segments, empty parts) → `400 VALIDATION_ERROR` with `details` listing allowed values for that endpoint.
- Reject injection payloads outright (e.g. `createdAt;DROP TABLE pg--,desc`, `createdAt,desc;SELECT 1`, `(CASE WHEN...)`, subqueries) — they will not match the whitelist.

**Implementation** (same logic copied into each service that needs it — `pg/src/common/pagination/sort-whitelist.ts` and `users/src/common/pagination/sort-whitelist.ts`; each service keeps only the whitelist(s) it uses):

```typescript
/** API sort key → SQL ORDER BY fragment (server-controlled identifiers only). */
export const PG_LIST_SORT: Readonly<Record<string, string>> = {
  'createdAt,desc': 'fp.created_at DESC',
  'createdAt,asc': 'fp.created_at ASC',
  'startingRent,asc': 'fp.starting_rent ASC NULLS LAST',
  'startingRent,desc': 'fp.starting_rent DESC NULLS LAST',
};

export const ADMIN_USER_LIST_SORT: Readonly<Record<string, string>> = {
  'createdAt,desc': 'u.created_at DESC',
  'createdAt,asc': 'u.created_at ASC',
  'fullName,asc': 'u.full_name ASC',
  'fullName,desc': 'u.full_name DESC',
};

export function resolveSortClause(
  sort: string | undefined,
  whitelist: Readonly<Record<string, string>>,
  defaultKey: string,
): string {
  const key = (sort ?? defaultKey).trim();
  const clause = whitelist[key];
  if (!clause) {
    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: `Invalid sort "${key}". Allowed: ${Object.keys(whitelist).join(', ')}`,
    });
  }
  return clause;
}
```

**Prisma**: Prefer typed `orderBy` objects keyed off the resolved whitelist entry. For raw search SQL (§11.1), append only the fragment returned by `resolveSortClause()` — never the raw query param.

**Per-endpoint allowed values**:

| Endpoint | Allowed `sort` values | Default |
|---|---|---|
| `GET /v1/pgs` | `createdAt,desc`, `createdAt,asc`, `startingRent,asc`, `startingRent,desc` | `createdAt,desc` |
| `GET /v1/pgs/search` | Same as `GET /v1/pgs` | `createdAt,desc` |
| `GET /v1/admin/users` | `createdAt,desc`, `createdAt,asc`, `fullName,asc`, `fullName,desc` | `createdAt,desc` |

**SQL column mapping** (whitelist values only):

| API field | PG list/search SQL | Admin user list SQL |
|---|---|---|
| `createdAt` | `p.created_at` | `u.created_at` |
| `startingRent` | `fp.starting_rent` — `MIN(monthly_rent)` over **all** room types per PG (§11.1); never recomputed from filter-matched rows only | — |
| `fullName` | — | `u.full_name` |

Adding a new sortable field requires a TRD update, a new whitelist entry, and (if needed) a DB index — not a code change that accepts arbitrary client strings.

#### 4.5.2 Per-Endpoint `size` Limits

`size` maximum varies by endpoint. PG browse/search is capped at **20** so list `thumbnailUrl` resolution fits in **one** Media batch call (§7.5.3, §8.5.3).

| Endpoint | `size` min | `size` max | Default | Rationale |
|---|---|---|---|---|
| `GET /v1/pgs` | `1` | **`20`** | `20` | One thumbnail per row → max 20 `media_id`s → one `GET /internal/v1/media/batch` (§8.5.3) |
| `GET /v1/pgs/search` | `1` | **`20`** | `20` | Same list envelope and thumbnail resolution as `GET /v1/pgs` |
| `GET /v1/admin/users` | `1` | `100` | `20` | No per-row media batch; general pagination |

**Client obligation (browse/search)**: Web and mobile clients MUST request `size=20` (or omit `size` — default is `20`). Do not request `size>20` on PG list/search — server returns `400 VALIDATION_ERROR`.

**V2**: chunked batch calls (e.g. 5×20 for `size=100`) or denormalized `thumbnail_url` on `pg` may raise the list `size` cap.

### 4.6 Versioning

- URL path versioning: `/v1/auth/otp/send`, `/v1/pgs`, etc.
- Breaking changes require new major version; V1 ships under `/v1`.

### 4.7 Media Reference Consistency (Link-Before-Commit)

User Service and PG Service store `mediaId` references in their own databases; Media Service tracks usage via `link_count` (§7.6). These are **separate databases** — no cross-DB transaction is available in V1.

**Attach** (profile photo set, PG image add, PG create with `mediaIds`):

1. Validate `mediaId`(s) exist (and ownership where required).
2. Call Media Service **`link`** for each new reference **before** committing the User/PG DB write.
3. If any `link` fails → return `503 SERVICE_UNAVAILABLE`; do not commit.
4. Commit User/PG DB transaction (insert/update reference rows).
5. If commit fails after successful `link`(s) → **compensating `unlink`** for every `link` applied in step 2; then return `503 SERVICE_UNAVAILABLE`.

**Detach** (profile photo cleared/replaced, PG image remove):

1. Commit User/PG DB change first (clear column, delete `pg_media` row, or replace reference in one transaction).
2. Call Media Service **`unlink`** for each removed reference **after** successful commit.
3. If `unlink` fails → log at `ERROR`, enqueue retry (best-effort); `link_count` may stay inflated (storage leak) but **live references are never broken**.

**Why attach is link-first:** A file with `link_count > 0` but no User/PG row yet is safe — orphan cleanup will not delete it. The dangerous case (reference saved, `link_count` still 0) cannot occur.

**Why detach is commit-first:** Unlinking before commit could drop `link_count` to 0 while a reference still exists → cleanup may delete a file the app still points at.

**Multi-image PG operations:** Link all `add` IDs before opening the PG transaction; on transaction failure, compensating-unlink every ID linked in that request. Unlink all `remove` IDs only after the transaction that deletes the matching `pg_media` rows succeeds.

### 4.8 Idempotency Keys (`X-Idempotency-Key`)

Client retries (timeouts, double-clicks, mobile SDK auto-retry) MUST NOT create duplicate media objects or PG listings. V1 implements **request deduplication** via a mandatory idempotency header on the two write endpoints that are most retry-prone.

#### Scope

| Endpoint | Service | Storage |
|---|---|---|
| `POST /v1/media/upload` | Media Service | `media_idempotency_keys` in `media` (§7.3) |
| `POST /v1/admin/pg` | PG Service | `pg_idempotency_keys` in `pg` (§8.2) |

#### Header rules

- **Required** on both endpoints above. Missing or empty → `400 VALIDATION_ERROR` (`field: X-Idempotency-Key`).
- **Format**: UUID v4 recommended; any string **1–128** characters (trimmed).
- **Scope**: `(X-User-Id, idempotency_key, operation)` — the same key used by two different users is independent.
- **Client obligation**: Generate a **new** key per logical operation (one key per file upload attempt; one key per “Create PG” form submit). Reuse the **same** key only when retrying that exact operation after an ambiguous failure.
- **Auth Service**: MUST propagate `X-Idempotency-Key` unchanged on proxy; MUST NOT strip it (unlike spoofed identity headers).

#### Request fingerprint

Each service computes a stable fingerprint before executing side effects:

| Operation | Fingerprint input |
|---|---|
| Media upload | `SHA-256( mediaType + "\0" + file_bytes )` as lowercase hex |
| Admin PG create | `SHA-256( canonical_json(request_body) )` as lowercase hex — JSON keys sorted lexicographically, arrays preserve client order, no insignificant whitespace |

#### Processing algorithm (both services)

1. Validate `X-Idempotency-Key` (required, length 1–128).
2. Compute `request_fingerprint`.
3. Lookup row in the service’s idempotency table for `(user_id, idempotency_key)` where `user_id` = `X-User-Id`.
4. **Hit + same fingerprint + status `COMPLETED`** → return stored `http_status` and `response_body` (byte-identical JSON); do **not** re-run S3 upload, link calls, or DB inserts.
5. **Hit + different fingerprint** → `409 IDEMPOTENCY_KEY_REUSE` (client reused a key for a different payload).
6. **Hit + status `PROCESSING`** → `409 IDEMPOTENCY_IN_PROGRESS` (concurrent duplicate while first request still running).
7. **Miss** → insert row with `status = PROCESSING`, execute normal handler, on success set `status = COMPLETED`, persist `http_status`, `response_body`, `request_fingerprint`, `resource_id` (`media_id` or `pg_id`); on handler failure delete the `PROCESSING` row (or mark `FAILED`) so the client may retry with the same key.

**Retention**: Idempotency rows older than **24 hours** are deleted by each service’s daily cleanup job (same schedule as media orphan cleanup, §7.6). After expiry, a retry with the same key is treated as a new request.

> **V1 accepted limitation (stuck `PROCESSING`)**: if a process crashes between the `PROCESSING` insert (step 7) and the `COMPLETED`/`FAILED` transition, the row persists and retries with the same key return `409 IDEMPOTENCY_IN_PROGRESS` until the 24h cleanup removes it. A short `PROCESSING` lease (`processing_expires_at`, ~60–120 s) with safe stale-takeover is **deferred to V2** (§19). **V1 mitigation**: bounded ≤ 24h via cleanup; alert on `PROCESSING` rows older than a few minutes.

**Why PostgreSQL (not Redis)**: Deduplication records must survive Redis restarts and must not depend on Redis availability for write correctness (see §4.9 for Redis-down policy on other features).

### 4.9 Redis Degradation Policy

Redis (ElastiCache) backs OTP storage, rate-limit counters, SMS budget caps, JWT access-token blacklist, and PG search cache. V1 uses a **single shared Redis cluster** — a total Redis outage affects multiple features simultaneously. Each feature MUST define explicit **fail-open** vs **fail-closed** behavior so guards, error codes, health probes, and ops runbooks are consistent from day one.

**Implementation rule**: Any Redis read/write that throws or times out (connection refused, `LOADING`, timeout > **100 ms**) is treated as **Redis unavailable** for that request. Log at `WARN` with `feature`, `redisKey` prefix (never full OTP values), and `requestId`. Increment `redis_operation_errors_total{feature, operation}`.

#### Per-feature policy

| Feature | Redis keys (examples) | Redis-down behavior | HTTP response | Rationale |
|---|---|---|---|---|
| **OTP send** | `otp:{phone}:{intent}`, `otp-lockout:{phone}`, per-phone/IP send counters | **Fail-closed** | `503` `SERVICE_UNAVAILABLE` | Cannot store OTP or enforce send limits — do not send SMS or fake success |
| **OTP verify** | `otp:{phone}:{intent}`, `otp-lockout:{phone}`, attempt counter | **Fail-closed** | `503` `SERVICE_UNAVAILABLE` | Cannot read or delete OTP hash — auth impossible |
| **Rate limits** (general API, OTP verify, media upload) | Token-bucket keys per trusted client IP / user / route (§12.7.1) | **Fail-closed** | `503` `SERVICE_UNAVAILABLE` | Cannot count — do not allow unlimited traffic (abuse / SMS pumping) |
| **SMS global budget** | `sms:count:hour`, `sms:count:day` | **Fail-closed** | `503` `SMS_TEMPORARILY_UNAVAILABLE` | Cannot enforce spend cap — do not send SMS |
| **JWT blacklist** (`jti` lookup on every protected route) | `jwt:blacklist:{jti}` | **Fail-closed** | `503` `SERVICE_UNAVAILABLE` | Cannot confirm token was not revoked at logout — reject rather than accept a possibly revoked token |
| **Search result cache** | `search:cache:{hash}` | **Fail-open (bypass)** | Normal `200` from PostgreSQL | Cache is optional; slower search beats broken browse |
| **Refresh token rotation** | *(none — uses PostgreSQL `refresh_sessions`)* | **Unaffected** | Normal refresh flow | Refresh does not depend on Redis in V1 |

#### Auth Service — JWT validation sequence (protected routes)

After signature/`exp`/`iss`/`aud` validation succeeds:

1. If access token includes `jti` (required on all newly issued tokens — §5.2.1): lookup `jwt:blacklist:{jti}` in Redis.
2. Redis error → **`503 SERVICE_UNAVAILABLE`** immediately; do **not** proxy to internal services.
3. Key exists → `401 UNAUTHORIZED` (revoked token).
4. Key absent → proceed to role check and proxy.

> **Effective outage scope**: Because every proxied route requires JWT validation and blacklist check, a Redis outage blocks **all authenticated API traffic** (browse, search, admin, media upload) except routes that skip JWT (`otp/send`, `otp/verify`). `POST /v1/auth/refresh` continues to work via PostgreSQL alone.

#### PG Service — search cache bypass

On `GET /v1/pgs/search` (and `GET /v1/pgs` if cached in V1):

1. Attempt Redis `GET search:cache:{hash}`.
2. Redis error → log `WARN`, increment `redis_cache_bypass_total`, **skip cache**, run PostgreSQL query, return `200`.
3. Do **not** attempt Redis `SET` on cache populate when Redis is unavailable (avoid write amplification on a dead node).
4. **V1 — no cache invalidation on PG write.** Admin create/update/delete and room-availability PATCH do **not** delete or bump cache keys. Entries expire only via **fixed TTL (5 min) from `SET`**; cache hits do **not** extend TTL. **Accepted staleness:** list/search results may lag admin edits by up to **5 minutes** — document in admin/ops runbook. **V2:** version namespace (`INCR search:cache:version` on PG write; cache key includes version — §11.5, §19).

#### Health checks and load balancing

| Service | `/health/ready` Redis ping | Behavior when Redis down |
|---|---|---|
| **Auth Service** | **Required** — readiness fails | ALB drains instances; platform enters auth outage (OTP + all JWT routes unavailable; refresh may still work if any instance incorrectly marked ready — probes MUST fail) |
| **PG Service** | **Optional** — readiness passes if PostgreSQL OK | Instances stay in rotation; search/listing reads bypass cache and hit DB |
| **User / Media** | N/A (no Redis client in V1) | Unaffected by Redis outage |

Auth and PG readiness checks MUST NOT share a single global “Redis down = all services not ready” flag — only Auth depends on Redis for correctness.

#### Operations

- **Infrastructure**: ElastiCache Redis 7.x in cluster mode with Multi-AZ failover (§3, §14).
- **Alert**: `redis_operation_errors_total` rate > 0 for 2 min OR ElastiCache `EngineCPUUtilization` / failover event → P1 (§15.3).
- **Runbook** (summary): (1) Confirm ElastiCache cluster status and security groups; (2) expect Auth `503` spike on OTP and all proxied routes; (3) PG search remains available at reduced performance via DB bypass; (4) fail over or restore Redis; (5) no manual cache warm required — TTL repopulates.

---

## 5. Auth Service — Technical Specification

### 5.1 Responsibilities

- **OTP-based signup and login** via third-party SMS provider (Gupshup or equivalent — provider TBD)
- Send OTP to phone number
- Verify OTP and issue tokens
- JWT access token generation
- Refresh token issuance, rotation, and invalidation (multi-device via `refresh_sessions`)
- Active session listing and per-device revocation
- Role assignment (`ADMIN`, `CUSTOMER`)
- Logout (refresh token invalidation)
- **Single JWT validation checkpoint for the entire platform**
- **Request routing / reverse proxy to User, Media, and PG services**
- **Inject trusted identity headers** (`X-User-Id`, `X-User-Role`) on proxied requests
- **Strip spoofed identity headers** from all inbound client requests
- **Trusted client IP extraction** for per-IP rate limits and CAPTCHA verification (§12.7.1)
- Rate limiting and CORS
- **Admin audit logging** — append-only `admin_audit_log` in `auth` for every successful admin mutation proxied through Auth (§5.7)
- **First-admin bootstrap** — one-time ops CLI to promote the initial `ADMIN` when no admin exists (§5.7.1)

### 5.2 Authentication Strategy

#### 5.2.1 Access Token (JWT)

| Property | Value |
|---|---|
| Algorithm | **HS256** |
| Secret | Single shared secret (`JWT_SECRET`) stored **only** on Auth Service |
| Expiry | **15 minutes** |
| Transport | `Authorization: Bearer <token>` header |
| Validation | Signature, `exp`, `iss`, `aud`; **`jti` blacklist check** (Redis — §4.9) on every protected route |

**JWT Payload (claims)**:

```json
{
  "sub": "<userId>",
  "userId": "<uuid>",
  "role": "ADMIN | CUSTOMER",
  "iss": "findmypg-auth",
  "aud": "findmypg-api",
  "iat": 1719052800,
  "exp": 1719053700,
  "jti": "<uuid>"
}
```

| Claim | Required | Description |
|---|---|---|
| `sub` / `userId` | Yes | UUID of authenticated user |
| `role` | Yes | `ADMIN` or `CUSTOMER`; sourced from `user_auth.role` at issuance (OTP verify/login) and **re-read from `user_auth` on every refresh** (§5.4.3) — never copied from a prior access token |
| `exp` | Yes | Expiration (15 min from `iat`) |
| `iss` | Yes | Issuer identifier |
| `aud` | Yes | Intended audience (`findmypg-api`) |
| `jti` | **Required** on all newly issued access tokens | Unique token ID; checked against Redis blacklist on every protected request (§4.9) |

> **Note**: With centralized auth routing, only Auth Service signs and verifies JWTs. A single `JWT_SECRET` (≥ 256 bits / 32 bytes, cryptographically random) is sufficient — no key pair needed. No other service holds or uses this secret.

#### 5.2.2 Refresh Token

| Property | Value |
|---|---|
| Format | Cryptographically random string, **256 bits** (URL-safe Base64, ~43 chars) |
| Expiry | **30 days** (per session row in `refresh_sessions.expires_at`) |
| Storage (server) | **SHA-256 hash** (hex, 64 chars) in `refresh_sessions.token_hash`; plaintext token **never** stored |
| Storage (client) | HttpOnly Secure cookie **or** secure mobile storage; NEVER localStorage for web. **Mobile biometric unlock** (Frontend §7.6): optional Face ID / fingerprint gate before reading locally stored refresh token — **no server-side biometric verification**; Auth behavior unchanged |
| Lookup | O(1) indexed lookup: `token_hash = SHA-256(refreshToken)` → `SELECT … WHERE token_hash = ?` |
| Rotation | Issue new refresh token on each `/auth/refresh` call; revoke previous session row and insert a new row |
| Multi-device | Each signup/login on a device **inserts** a new `refresh_sessions` row; existing device sessions remain valid |

**Why SHA-256 (not bcrypt) for refresh tokens**: Refresh tokens are 256-bit CSPRNG values — not low-entropy secrets. bcrypt is intentionally slow for brute-force resistance and produces non-deterministic salted output, which **cannot** be indexed for lookup. SHA-256 of the token enables constant-time O(1) lookup while remaining secure for high-entropy bearer tokens. **OTP uses HMAC-SHA256** instead (see §5.2.4) — keyed hashing for a low-entropy 6-digit value, without bcrypt's CPU cost.

**Server-side hash computation**:

```typescript
import { createHash, randomBytes } from 'crypto';

const refreshToken = randomBytes(32).toString('base64url');
const tokenHash = createHash('sha256').update(refreshToken).digest('hex');
// Store tokenHash in refresh_sessions; return refreshToken to client once
```

#### 5.2.3 Token Lifecycle State Machine

Lifecycle is **per refresh session** (one row in `refresh_sessions` per device/login). A user may have multiple concurrent `ACTIVE` sessions.

```
[Signup/Login on device]
     │
     ▼
┌─────────────┐     access expired      ┌──────────────┐
│  ACTIVE     │ ────────────────────────► │ REFRESHING   │
│ (session row│                           │ (this session│
│  both valid)│                           │  only)       │
└─────────────┘                           └──────┬───────┘
     │                                           │
     │ logout (all devices)                      │ refresh success
     │ or DELETE /sessions/{id} (one device)   │
     ▼                                           ▼
┌─────────────┐                           ┌──────────────┐
│  REVOKED    │                           │  ACTIVE      │
│ (row        │                           │ (new session │
│  revoked_at)│                           │  row)        │
└─────────────┘                           └──────────────┘
```

#### 5.2.4 OTP via SMS (Signup & Login)

Signup and login both use a **two-step OTP flow**. There are no passwordless token endpoints that skip OTP.

```
Step 1:  POST /v1/auth/otp/send     →  verify CAPTCHA → SMS OTP to phone (when applicable)
Step 2:  POST /v1/auth/otp/verify   →  validate OTP → issue JWT + refresh token
```

| Property | Value |
|---|---|
| OTP length | **6 digits** |
| OTP expiry | **5 minutes** (Redis TTL) |
| OTP storage | **HMAC-SHA256** hash in Redis — never store plaintext OTP |
| OTP verify | Constant-time compare via `crypto.timingSafeEqual` on hex digests |
| Max verify attempts | **5** per OTP session; lockout **15 minutes** after exhaustion |
| Rate limit (send) | **3** OTP sends per phone per **15 minutes**; **10** req/min and **30** req/day per trusted client IP (§12.7, §12.7.1) |
| CAPTCHA | **Required** on every `otp/send` in production; verified **before** rate limits and SMS (§5.2.4) |
| Global SMS budget | Hourly + daily send caps in Redis; circuit breaker → `503 SMS_TEMPORARILY_UNAVAILABLE` (§5.2.4) |
| SMS provider | Third-party — **Gupshup** (preferred), MSG91, or Twilio; **final provider TBD** |
| Dev fallback | `SMS_PROVIDER=mock` logs OTP to stdout; `CAPTCHA_PROVIDER=mock` accepts token `test-pass` (local dev only) |

**SMS provider abstraction** — Auth Service implements a pluggable interface so the provider can be swapped without changing auth logic:

```typescript
interface SmsProvider {
  sendOtp(phoneNumber: string, otp: string): Promise<void>;
}

// Implementations (one active via env SMS_PROVIDER):
//   gupshup.provider.ts   → Gupshup Enterprise API
//   msg91.provider.ts     → MSG91 OTP API
//   twilio.provider.ts      → Twilio Verify / Messages API
//   mock.provider.ts        → console.log (dev only)
```

**CAPTCHA provider abstraction** — Auth Service verifies a client-supplied token on every `otp/send` **before** calling the SMS provider. Tokens are one-time and short-lived (~2 min).

```typescript
interface CaptchaProvider {
  verify(token: string, remoteIp?: string): Promise<{ success: boolean }>;
}

// Implementations (one active via env CAPTCHA_PROVIDER):
//   turnstile.provider.ts   → Cloudflare Turnstile siteverify API (preferred)
//   recaptcha-v3.provider.ts → Google reCAPTCHA v3 (score threshold via env)
//   mock.provider.ts        → accepts token "test-pass" (dev/CI only)
```

**Turnstile verification** (server-side):

```typescript
// POST https://challenges.cloudflare.com/turnstile/v0/siteverify
// Body: secret=TURNSTILE_SECRET_KEY&response={captchaToken}&remoteip={optional}
// success === true → proceed; else → 400 CAPTCHA_FAILED (no SMS)
```

**Global SMS spend budget** — increment counters in Redis **only when an SMS is actually sent** (not when anti-enumeration skips send):

| Redis key | Purpose | TTL |
|---|---|---|
| `sms:count:hour:{YYYYMMDDHH}` | Sends in current UTC hour | 2 hours |
| `sms:count:day:{YYYYMMDD}` | Sends in current UTC day | 48 hours |

Before calling the SMS provider: if `hourlyCount >= SMS_HOURLY_CAP` or `dailyCount >= SMS_DAILY_CAP` → `503 SMS_TEMPORARILY_UNAVAILABLE` (generic message; alert ops). Tune caps from expected DAU (e.g. start `SMS_HOURLY_CAP=2000`, `SMS_DAILY_CAP=20000`; adjust in production). Also set a **hard billing cap** on the SMS provider dashboard.

**Why HMAC-SHA256 (not bcrypt) for OTP**: A 6-digit OTP has low entropy (~20 bits), but brute force is already mitigated by **5-minute TTL**, **5 verify attempts**, and **15-minute lockout**. bcrypt's intentional slowness adds CPU cost on every verify with no meaningful security gain at this threat model. **HMAC-SHA256 with a server secret** (`OTP_HMAC_SECRET`) protects against offline rainbow-table attacks if Redis is leaked, while remaining fast enough for high-throughput verify.

**Server-side OTP hash computation**:

```typescript
import { createHmac, timingSafeEqual } from 'crypto';

function hashOtp(otp: string): string {
  return createHmac('sha256', process.env.OTP_HMAC_SECRET!)
    .update(otp)
    .digest('hex'); // 64-char hex
}

function verifyOtp(otp: string, storedHash: string): boolean {
  const computed = hashOtp(otp);
  if (computed.length !== storedHash.length) return false;
  return timingSafeEqual(
    Buffer.from(computed, 'hex'),
    Buffer.from(storedHash, 'hex'),
  );
}
```

**Redis OTP record** (`otp:{+91phone}:{intent}`):

```json
{
  "hash": "<hex(HMAC-SHA256(OTP_HMAC_SECRET, otp))>",
  "attempts": 0,
  "intent": "SIGNUP | LOGIN",
  "expiresAt": "2026-06-22T10:35:00Z"
}
```

**Provider env vars** (store in AWS Secrets Manager; exact keys depend on final provider):

| Env Var | Purpose |
|---|---|
| `SMS_PROVIDER` | `whatsapp` \| `msg91` \| `gupshup` \| `twilio` \| `mock` (V1 launch uses `whatsapp`, see docs/whatsapp-otp-setup.md) |
| `GUPSHUP_API_KEY` | Gupshup API key (if selected) |
| `GUPSHUP_SENDER_ID` | Registered sender ID |
| `GUPSHUP_TEMPLATE_ID` | DLT-approved OTP template ID (India) |
| `MSG91_AUTH_KEY` | MSG91 auth key (if selected) |
| `TWILIO_ACCOUNT_SID` / `TWILIO_AUTH_TOKEN` | Twilio credentials (if selected) |
| `CAPTCHA_PROVIDER` | `turnstile` \| `recaptcha-v3` \| `mock` |
| `TURNSTILE_SITE_KEY` | Turnstile site key (public — frontend only) |
| `TURNSTILE_SECRET_KEY` | Turnstile secret key (Auth Service only) |
| `RECAPTCHA_SECRET_KEY` | reCAPTCHA v3 secret (if selected) |
| `RECAPTCHA_SCORE_THRESHOLD` | Minimum score 0–1 (default `0.5`; if recaptcha-v3) |
| `SMS_HOURLY_CAP` | Max SMS sends per UTC hour (global) |
| `SMS_DAILY_CAP` | Max SMS sends per UTC day (global) |
| `OTP_HMAC_SECRET` | Server secret for OTP HMAC (Auth Service only — ≥ 32 bytes, random) |

> **India compliance**: SMS OTP requires a **DLT-registered template** and sender ID. Finalize provider and register template before production launch.

#### 5.2.5 Multi-Device Sessions

Each successful OTP verify (signup or login) **creates a new row** in `refresh_sessions`. Logging in on a second device does **not** invalidate the first device's refresh token.

| Action | Scope | Effect |
|---|---|---|
| OTP verify (signup/login) | New device | `INSERT refresh_sessions` — adds session; other sessions unchanged |
| `POST /v1/auth/refresh` | Current session only | Revoke matched row; insert new row with new token hash (rotation); re-read `user_auth.role` for new access token (§5.4.3) |
| `POST /v1/auth/logout` | All devices | Set `revoked_at` on **all** active sessions for `userId` |
| `DELETE /v1/auth/sessions/{sessionId}` | One device | Revoke single session row (must belong to authenticated user) |

Optional metadata on each session (`device_label`, `user_agent`, `last_used_at`) supports a "Where you're logged in" UI. `sessionId` (UUID of the `refresh_sessions` row) is returned at token issuance and refresh so the client can identify the current session.

### 5.3 Database Schema — `auth`

#### Table: `user_auth`

Identity and role only — **no refresh token columns** (sessions live in `refresh_sessions`).

```sql
CREATE TYPE user_role AS ENUM ('ADMIN', 'CUSTOMER');

CREATE TABLE user_auth (
    user_id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    phone_number         VARCHAR(15) NOT NULL,
    role                 user_role NOT NULL DEFAULT 'CUSTOMER',
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_user_auth_phone UNIQUE (phone_number),
    CONSTRAINT chk_phone_format CHECK (phone_number ~ '^\+91[6-9]\d{9}$')
);

CREATE INDEX idx_user_auth_phone ON user_auth (phone_number);
```

| Field | Type | Constraints | Notes |
|---|---|---|---|
| `user_id` | UUID | PK | Shared with User Service |
| `phone_number` | VARCHAR(15) | UNIQUE, NOT NULL | E.164 format `+91XXXXXXXXXX` |
| `role` | ENUM | NOT NULL, default `CUSTOMER` | Set at signup; promoted to `ADMIN` via bootstrap script (§5.7.1) or staging seed only — no self-service promote/demote API in V1; **authoritative source** for JWT `role` claim on issuance and refresh |
| `created_at` | TIMESTAMPTZ | NOT NULL | |
| `updated_at` | TIMESTAMPTZ | NOT NULL | Auto-update via trigger |

#### Table: `refresh_sessions`

One row per device/login. Enables multi-device concurrent sessions and O(1) refresh lookup.

```sql
CREATE TABLE refresh_sessions (
    session_id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id        UUID NOT NULL REFERENCES user_auth(user_id) ON DELETE CASCADE,
    token_hash     CHAR(64) NOT NULL,
    expires_at     TIMESTAMPTZ NOT NULL,
    device_label   VARCHAR(100),
    user_agent     TEXT,
    last_used_at   TIMESTAMPTZ,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    revoked_at     TIMESTAMPTZ,

    CONSTRAINT uq_refresh_sessions_token_hash UNIQUE (token_hash)
);

CREATE INDEX idx_refresh_sessions_user_active
    ON refresh_sessions (user_id)
    WHERE revoked_at IS NULL;

CREATE INDEX idx_refresh_sessions_expires
    ON refresh_sessions (expires_at)
    WHERE revoked_at IS NULL;
```

| Field | Type | Constraints | Notes |
|---|---|---|---|
| `session_id` | UUID | PK | Returned to client as `sessionId`; not secret |
| `user_id` | UUID | FK → `user_auth`, NOT NULL | Owner |
| `token_hash` | CHAR(64) | UNIQUE, NOT NULL | `hex(SHA-256(refreshToken))`; enables indexed lookup |
| `expires_at` | TIMESTAMPTZ | NOT NULL | 30 days from issuance or last refresh |
| `device_label` | VARCHAR(100) | Nullable | Optional display name, e.g. "Chrome on MacBook" |
| `user_agent` | TEXT | Nullable | Captured from request header at session creation |
| `last_used_at` | TIMESTAMPTZ | Nullable | Updated on each successful refresh |
| `created_at` | TIMESTAMPTZ | NOT NULL | Session created at signup/login |
| `revoked_at` | TIMESTAMPTZ | Nullable | Set on logout, rotation (old row), or per-device revoke |

> **Rotation**: On refresh, set `revoked_at = NOW()` on the matched row, then `INSERT` a new row with a new `token_hash`. Use a DB transaction so concurrent refresh with the same token succeeds only once.

> **Cleanup job** (optional cron): `DELETE FROM refresh_sessions WHERE expires_at < NOW() - INTERVAL '7 days'` or `revoked_at IS NOT NULL AND revoked_at < NOW() - INTERVAL '7 days'`.

#### Table: `admin_audit_log`

Central, append-only audit trail for **all admin mutations**. Owned by Auth Service in `auth` (§5.7). Internal services do **not** write to this table.

```sql
CREATE TABLE admin_audit_log (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_id    UUID NOT NULL REFERENCES user_auth(user_id),
    action      VARCHAR(50) NOT NULL,
    entity_type VARCHAR(50) NOT NULL,
    entity_id   UUID NOT NULL,
    payload     JSONB,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_admin_audit_log_admin_id
    ON admin_audit_log (admin_id, created_at DESC);

CREATE INDEX idx_admin_audit_log_entity
    ON admin_audit_log (entity_type, entity_id, created_at DESC);
```

| Field | Type | Constraints | Notes |
|---|---|---|---|
| `id` | UUID | PK | Audit row ID |
| `admin_id` | UUID | FK → `user_auth`, NOT NULL | Acting admin (`user_id` from JWT or bootstrap target for `BOOTSTRAP_PROMOTE`) |
| `action` | VARCHAR(50) | NOT NULL | See §5.7.2 action catalog |
| `entity_type` | VARCHAR(50) | NOT NULL | e.g. `pg`, `user_auth` |
| `entity_id` | UUID | NOT NULL | Primary entity affected (PG id, user id, etc.) |
| `payload` | JSONB | Nullable | Non-PII context: HTTP method, path, status, idempotency key, bootstrap source — **never** phone numbers or tokens |
| `created_at` | TIMESTAMPTZ | NOT NULL | Immutable timestamp |

> **Retention**: append-only in V1; no UPDATE/DELETE on audit rows. Long-term archival policy deferred to V2.

### 5.4 API Endpoints

#### 5.4.1 POST `/v1/auth/otp/send`

**Auth required**: No

**Request**:

```json
{
  "phoneNumber": "9876543210",
  "intent": "SIGNUP",
  "captchaToken": "0.xxxxx..."
}
```

| Field | Type | Required | Values |
|---|---|---|---|
| `phoneNumber` | string | Yes | Exactly 10 digits, Indian mobile (6–9 prefix). No `+91`, no leading `0`, no spaces (§4.3). |
| `intent` | enum | Yes | `SIGNUP` \| `LOGIN` |
| `captchaToken` | string | Yes in production | One-time token from Turnstile/reCAPTCHA widget. Optional when `CAPTCHA_PROVIDER=mock` (dev only) |

**Validation** (in order):
1. Validate `phoneNumber` matches `^[6-9]\d{9}$` → else `400 INVALID_PHONE_NUMBER`. Do **not** strip or normalize client variants (`+91…`, `0…`, spaces) — reject them.
2. Store/use E.164 internally: `+91{phoneNumber}`
3. **Verify `captchaToken`** with `CaptchaProvider.verify(token, getClientIp(req))` → on failure: `400 CAPTCHA_FAILED` (no SMS, no quota consumed). `remoteip` MUST be the trusted client IP (§12.7.1), not a raw forwarding header.
4. Check global SMS budget (`sms:count:hour` / `sms:count:day`) → on cap: `503 SMS_TEMPORARILY_UNAVAILABLE`; on **Redis error**: `503 SMS_TEMPORARILY_UNAVAILABLE` (fail-closed — §4.9)
5. Rate limits: max 3 sends per phone per 15 min; 10/min and 30/day per **trusted client IP** via `getClientIp(req)` (§12.7.1; Redis keys e.g. `ratelimit:otp-send:ip:{ip}`) → on **Redis error**: `503 SERVICE_UNAVAILABLE` (fail-closed — §4.9)

**Processing**:

| Intent | Processing |
|---|---|
| `SIGNUP` | If phone already registered → return **same success response** (prevent enumeration) but **do not send SMS**. Else generate OTP, store HMAC hash in Redis (on Redis error → `503 SERVICE_UNAVAILABLE`), call SMS provider, increment global SMS counters |
| `LOGIN` | If phone **not** registered → return **same success response** (prevent enumeration) but **do not send SMS**. If registered → generate OTP, store HMAC hash (on Redis error → `503`), call SMS provider, increment global SMS counters |

> **Anti-enumeration**: Both intents return identical `200` responses from this endpoint. Whether an account exists is **never** revealed here — only on `POST /v1/auth/otp/verify` after a valid OTP (see §5.4.2).

**Response** `200 OK` (always same shape for **both** intents — regardless of whether user exists):

```json
{
  "message": "OTP sent successfully",
  "expiresInSeconds": 300
}
```

**Errors**:

| Status | Code | Condition |
|---|---|---|
| 400 | `INVALID_PHONE_NUMBER` | Format validation failed |
| 400 | `INVALID_INTENT` | Intent not SIGNUP or LOGIN |
| 400 | `CAPTCHA_FAILED` | Missing, expired, or invalid `captchaToken` |
| 429 | `OTP_RATE_LIMIT_EXCEEDED` | More than 3 sends in 15 min |
| 429 | `OTP_LOCKOUT` | Too many failed verify attempts; locked 15 min |
| 503 | `SMS_PROVIDER_UNAVAILABLE` | Gupshup/provider API failure |
| 503 | `SMS_TEMPORARILY_UNAVAILABLE` | Global hourly/daily SMS cap reached **or** Redis unavailable during budget check (§4.9) |
| 503 | `SERVICE_UNAVAILABLE` | Redis unavailable during OTP send, rate-limit check, or other fail-closed path (§4.9) |

#### 5.4.2 POST `/v1/auth/otp/verify`

**Auth required**: No

**Request**:

```json
{
  "phoneNumber": "9876543210",
  "otp": "123456",
  "intent": "SIGNUP"
}
```

**Validation**:
- `phoneNumber`: MUST match `^[6-9]\d{9}$` (§4.3) → else `400 INVALID_PHONE_NUMBER`
- `otp`: exactly 6 digits
- Lookup Redis key `otp:{+91phone}:{intent}` — on **Redis error**: `503 SERVICE_UNAVAILABLE` (§4.9)
- Before OTP lookup: if `otp-lockout:{+91phone}` exists and Redis is reachable → `429 OTP_LOCKOUT`; if Redis error on lockout check → `503 SERVICE_UNAVAILABLE`

**Processing**:

| Intent | Processing |
|---|---|
| `SIGNUP` | Verify OTP via HMAC-SHA256 constant-time compare → if phone already registered → `409 PHONE_ALREADY_REGISTERED` (user must use LOGIN). Else create `user_auth` row **only** → insert `refresh_sessions` row → issue tokens → delete Redis OTP key. **Does NOT** create `user` entry |
| `LOGIN` | Verify OTP via HMAC-SHA256 constant-time compare → lookup `user_auth` → insert `refresh_sessions` row → issue tokens → delete Redis OTP key |

**On wrong OTP**: increment `attempts` in Redis (on Redis error → `503 SERVICE_UNAVAILABLE`). At 5 failures → delete OTP key, set lockout key `otp-lockout:{+91phone}` (TTL 15 min) → `429 OTP_LOCKOUT`.

**Structured remaining attempts**: On `400 INVALID_OTP`, include machine-readable count in `details`:

```json
{
  "code": "INVALID_OTP",
  "message": "Invalid OTP (3 attempts remaining)",
  "details": [
    {
      "field": "otp",
      "message": "Invalid OTP",
      "remainingAttempts": 3
    }
  ]
}
```

Clients MUST use `details[].remainingAttempts` (not parse `message`) for OTP UI.

**Response** `201 Created` when `intent=SIGNUP`:

```json
{
  "userId": "550e8400-e29b-41d4-a716-446655440000",
  "sessionId": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  "accessToken": "eyJhbG...",
  "refreshToken": "dGhpcyBpcyBhIHJlZnJlc2ggdG9rZW4...",
  "expiresIn": 900,
  "role": "CUSTOMER",
  "profileComplete": false
}
```

**Response** `200 OK` when `intent=LOGIN` (tokens only — no `profileComplete` flag):

```json
{
  "userId": "550e8400-e29b-41d4-a716-446655440000",
  "sessionId": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  "accessToken": "eyJhbG...",
  "refreshToken": "dGhpcyBpcyBhIHJlZnJlc2ggdG9rZW4...",
  "expiresIn": 900,
  "role": "CUSTOMER"
}
```

> **Signup does not create a User Service record.** After OTP verify (`SIGNUP`), frontend receives `profileComplete: false` and MUST show the **Profile Details screen**. User completes `POST /v1/users`, then proceeds to the main app.
>
> **On LOGIN**, frontend calls `GET /v1/users/me` (preferred) or `GET /v1/users/{userId}` with JWT `userId` — if `404 PROFILE_NOT_FOUND`, redirect to Profile Details screen; if `200`, go to home.

**Errors**:

| Status | Code | Condition |
|---|---|---|
| 400 | `INVALID_OTP` | Wrong OTP; `details[0].remainingAttempts` when present (see structured response above) |
| 400 | `OTP_EXPIRED` | OTP TTL elapsed |
| 401 | `USER_NOT_FOUND` | LOGIN intent but phone not registered |
| 409 | `PHONE_ALREADY_REGISTERED` | SIGNUP verify: phone already registered (includes race after parallel signups). **Not returned from `otp/send`.** |
| 429 | `OTP_LOCKOUT` | Locked out after 5 failed attempts |

#### 5.4.3 POST `/v1/auth/refresh`

**Auth required**: No (refresh token in body or cookie)

**Request**:

```json
{
  "refreshToken": "dGhpcyBpcyBhIHJlZnJlc2ggdG9rZW4..."
}
```

**Processing**:
1. Compute `token_hash = SHA-256(refreshToken)` (hex)
2. Lookup `refresh_sessions` where `token_hash = ?` AND `expires_at > NOW()` AND `revoked_at IS NULL` (unique index — O(1))
3. On match (valid active session): lookup `user_auth` by `user_id` from the matched session row → if no row, `401 UNAUTHORIZED`
4. In a **transaction** — set `revoked_at = NOW()` on matched row; insert new `refresh_sessions` row with new `token_hash` and `expires_at = NOW() + 30 days`; update `last_used_at`
5. Issue new access token with `role` from `user_auth.role` (**current DB value** — do **not** copy `role` from any prior access token); return new refresh token and new `sessionId`
6. If step 2 found no row: lookup `refresh_sessions` where `token_hash = ?` **without** requiring `revoked_at IS NULL`
7. **Reuse detection (mandatory)**: If step 6 finds a row with matching `token_hash` and `revoked_at IS NOT NULL` — treat as possible token theft — set `revoked_at = NOW()` on **all** active `refresh_sessions` rows for that `user_id`; increment `refresh_token_reuse_detected_total`; return `401` with code `TOKEN_REUSE_DETECTED`
8. Otherwise (unknown token, expired token, or no matching row): `401` with code `UNAUTHORIZED`

> **Role on refresh**: `user_auth.role` is the single source of truth for the JWT `role` claim. A user promoted to `ADMIN` via bootstrap (§5.7.1) receives `ADMIN` on the next refresh without re-login. A demoted user (manual DB update in V1 — no demote API) loses `ADMIN` on the next refresh. The **previous** access token may still carry the old `role` until it expires (≤ 15 min) — same accepted window as §12.1 access-token revocation latency.

**Errors**:

| Status | Code | Condition |
|---|---|---|
| 401 | `UNAUTHORIZED` | Unknown refresh token, expired session, no matching row, or `user_auth` row missing for session `user_id` |
| 401 | `TOKEN_REUSE_DETECTED` | Matching `token_hash` on an already-revoked session row — all active sessions for that user revoked (§5.4.3 step 7) |

**Response** `200 OK`:

```json
{
  "sessionId": "a3bb189e-8bf9-3888-9912-ace4e6543002",
  "accessToken": "eyJhbG...",
  "refreshToken": "bmV3IHJlZnJlc2ggdG9rZW4...",
  "expiresIn": 900
}
```

#### 5.4.4 POST `/v1/auth/logout`

**Auth required**: Yes (`Authorization: Bearer <accessToken>`)

**Request**:

```json
{
  "phoneNumber": "9876543210"
}
```

**Why phone number instead of refresh token**: The refresh token is a long-lived credential and should be transmitted as rarely as possible. Logout only needs to invalidate the server-side session — the access token identifies *who* is logging out, and the phone number confirms *account ownership* without exposing the refresh token in another API call.

**Validation**:
- `phoneNumber`: required; MUST match `^[6-9]\d{9}$` (§4.3) → else `400 INVALID_PHONE_NUMBER`
- Compare using E.164: `+91{phoneNumber}` against `user_auth.phone_number`

**Processing**:
1. Validate access token; extract `userId` and `jti`
2. Lookup `user_auth` by `userId`
3. Verify normalized `phoneNumber` matches `user_auth.phone_number` → `403 PHONE_MISMATCH` if mismatch
4. Add access token `jti` to Redis blacklist (TTL = remaining access token life). On **Redis error** → `503 SERVICE_UNAVAILABLE` (fail-closed — §4.9); do not proceed
5. Set `revoked_at = NOW()` on **all** active `refresh_sessions` rows for `userId` (PostgreSQL)

**Response** `204 No Content`

**Errors**:

| Status | Code | Condition |
|---|---|---|
| 400 | `INVALID_PHONE_NUMBER` | Format validation failed |
| 401 | `UNAUTHORIZED` | Missing/invalid/expired access token |
| 403 | `PHONE_MISMATCH` | Phone number does not match authenticated user |
| 503 | `SERVICE_UNAVAILABLE` | Redis unavailable during access-token blacklist write (§4.9) |

> **Note**: Refresh token is **only** sent to `POST /v1/auth/refresh`. It is never required or accepted on logout.

#### 5.4.5 GET `/v1/auth/sessions` — List Active Sessions

**Auth required**: Yes (`Authorization: Bearer <accessToken>`)

**Processing**:
1. Validate access token; extract `userId`
2. Return all `refresh_sessions` for `userId` where `revoked_at IS NULL` AND `expires_at > NOW()`

**Response** `200 OK`:

```json
{
  "sessions": [
    {
      "sessionId": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
      "deviceLabel": "Chrome on MacBook",
      "userAgent": "Mozilla/5.0 ...",
      "createdAt": "2026-06-01T10:00:00Z",
      "lastUsedAt": "2026-06-22T09:30:00Z",
      "expiresAt": "2026-07-01T10:00:00Z",
      "current": true
    }
  ]
}
```

| Field | Notes |
|---|---|
| `current` | `true` when `sessionId` matches the client's stored `sessionId` (client responsibility) |

**Errors**: `401 UNAUTHORIZED` if access token invalid.

#### 5.4.6 DELETE `/v1/auth/sessions/{sessionId}` — Revoke One Device

**Auth required**: Yes (`Authorization: Bearer <accessToken>`)

**Processing**:
1. Validate access token; extract `userId`
2. Lookup `refresh_sessions` by `sessionId` and `userId`
3. If not found or already revoked → `404 SESSION_NOT_FOUND`
4. Set `revoked_at = NOW()` on that row only (other devices remain logged in)

**Response** `204 No Content`

**Errors**:

| Status | Code | Condition |
|---|---|---|
| 401 | `UNAUTHORIZED` | Missing/invalid/expired access token |
| 404 | `SESSION_NOT_FOUND` | Session does not exist or belongs to another user |

### 5.5 Authorization Model

Roles and permissions:

| Resource / Action | CUSTOMER | ADMIN |
|---|---|---|
| `GET /pgs`, `GET /pgs/search`, `GET /pgs/{id}` | ✅ (JWT required) | ✅ |
| `GET /users/{userId}` (own profile only; other users' profiles → `403`) | ✅ | ✅ (any profile) |
| `GET /v1/users/me` (own profile alias) | ✅ | ✅ |
| `GET /v1/auth/sessions` (list own sessions) | ✅ | ✅ |
| `DELETE /v1/auth/sessions/{sessionId}` (revoke one device) | ✅ | ✅ |
| `POST /v1/users` (create own profile) | ✅ (once, after signup) | ❌ |
| `PUT /users/{userId}` (own profile only; other users' profiles → `403`) | ✅ | ✅ (any profile) |
| `POST /media/upload` | ✅ | ✅ |
| `POST /admin/pg` | ❌ | ✅ |
| `PUT /admin/pg/{id}` | ❌ | ✅ |
| `DELETE /admin/pg/{id}` | ❌ | ✅ |
| `PATCH /admin/pg/{id}/rooms` | ❌ | ✅ |
| Admin user management | ❌ | ✅ |

**Implementation**:

- **Auth Service**: validates JWT and checks roles **before** proxying. Returns `401`/`403` directly to client — downstream services are never hit on auth failure.
- **User / Media / PG services**: use `InternalRequestGuard` + `RolesGuard` from their own `src/common/auth` (each service keeps its own copy — see §3.2). They read identity from injected headers, not JWT.

```typescript
// ── Auth Service: strip spoofed headers on every inbound request ──
@Injectable()
export class StripIdentityHeadersMiddleware implements NestMiddleware {
  use(req: FastifyRequest, _res, next) {
    delete req.headers['x-user-id'];
    delete req.headers['x-user-role'];
    delete req.headers['x-internal-service-key'];
    // App MUST NOT read these for rate limits — use getClientIp(req) / req.ip (§12.7.1)
    delete req.headers['x-real-ip'];
    delete req.headers['true-client-ip'];
    delete req.headers['cf-connecting-ip'];
    next();
  }
}

// ── Auth Service: trusted client IP (rate limits, CAPTCHA remoteip, access logs) ──
import { isIP } from 'node:net';

export function normalizeIp(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (trimmed.startsWith('::ffff:')) {
    const v4 = trimmed.slice(7);
    return isIP(v4) === 4 ? v4 : null;
  }
  return isIP(trimmed) ? trimmed : null;
}

/** Requires Fastify trustProxy (§12.7.1). NEVER use x-forwarded-for.split(',')[0]. */
export function getClientIp(req: FastifyRequest): string {
  const fromFastify = normalizeIp(req.ip);
  if (fromFastify) return fromFastify;
  const socketIp = normalizeIp(req.socket.remoteAddress);
  if (socketIp) return socketIp;
  return '0.0.0.0';
}

// ── Auth Service: proxy with injected identity ──
async proxyToService(req, targetUrl: string, user?: { userId: string; role: Role }) {
  return this.httpService.axiosRef({
    method: req.method,
    url: targetUrl,
    headers: {
      'X-Internal-Service-Key': process.env.INTERNAL_SERVICE_KEY,
      'X-Request-Id': req.headers['x-request-id'],
      ...(user && { 'X-User-Id': user.userId, 'X-User-Role': user.role }),
    },
    data: req.body,
  });
}

// ── Internal services: trust headers only with valid internal key ──
@Injectable()
export class InternalRequestGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    if (req.headers['x-internal-service-key'] !== process.env.INTERNAL_SERVICE_KEY) {
      throw new UnauthorizedException('Direct access forbidden');
    }
    req.user = req.headers['x-user-id']
      ? { userId: req.headers['x-user-id'], role: req.headers['x-user-role'] }
      : null;
    return true;
  }
}

// Usage on internal service controllers
@UseGuards(InternalRequestGuard, RolesGuard)
@Roles('ADMIN')
@Controller('v1/admin/pg')
export class AdminPgController { ... }
```

Apply `InternalRequestGuard` globally on User, Media, and PG services. Apply `@Roles('ADMIN')` on admin controllers. **No JWT libraries** on internal services.

### 5.6 Request Routing Table (Auth Service Proxy)

**Every client request hits Auth Service first** — there is no way to reach User, Media, or PG directly. The table below describes what Auth Service does with each request.

| Column | Meaning |
|---|---|
| **Via Auth Service** | Always **Yes** — Auth Service is the sole public entry point |
| **JWT Required** | Client must send `Authorization: Bearer <token>` — Auth validates JWT, extracts `userId` + `role`, injects `X-User-Id` / `X-User-Role` on the S2S proxy call |
| **Role Required** | Additional role check performed by Auth before proxying |

**Only 3 endpoints skip JWT** — they exist to *obtain* a token in the first place:

| Client Request | Handled By | Via Auth | JWT Required | Role Required |
|---|---|---|---|---|
| `POST /v1/auth/otp/send` | Auth (local) | Yes | **No** | — |
| `POST /v1/auth/otp/verify` | Auth (local) | Yes | **No** | — |
| `POST /v1/auth/refresh` | Auth (local) | Yes | **No** | — |
| `POST /v1/auth/logout` | Auth (local) | Yes | **Yes** | — |
| `GET /v1/auth/sessions` | Auth (local) | Yes | **Yes** | — |
| `DELETE /v1/auth/sessions/{sessionId}` | Auth (local) | Yes | **Yes** | Own sessions only |
| `POST /v1/users` | Proxy → User | Yes | **Yes** | Own profile only (signup details screen) |
| `GET /v1/users/me` | Proxy → User | Yes | **Yes** | Own profile only |
| `GET /v1/users/{userId}` | Proxy → User | Yes | **Yes** | Own profile or ADMIN |
| `PUT /v1/users/{userId}` | Proxy → User | Yes | **Yes** | Own profile or ADMIN |
| `GET /v1/cities` | Proxy → PG | Yes | **Yes** | — |
| `GET /v1/amenities` | Proxy → PG | Yes | **Yes** | — |
| `GET /v1/pgs` | Proxy → PG | Yes | **Yes** | — |
| `GET /v1/pgs/search` | Proxy → PG | Yes | **Yes** | — |
| `GET /v1/pgs/{pgId}` | Proxy → PG | Yes | **Yes** | — |
| `POST /v1/media/upload` | Proxy → Media | Yes | **Yes** | — |
| `GET /v1/media/{mediaId}` | Proxy → Media | Yes | **Yes** | Own uploads only; ADMIN may read any (§7.5.2) |
| `POST /v1/admin/pg` | Proxy → PG | Yes | **Yes** | ADMIN |
| `PUT /v1/admin/pg/{pgId}` | Proxy → PG | Yes | **Yes** | ADMIN |
| `DELETE /v1/admin/pg/{pgId}` | Proxy → PG | Yes | **Yes** | ADMIN |
| `PATCH /v1/admin/pg/{pgId}/rooms` | Proxy → PG | Yes | **Yes** | ADMIN |
| `GET /v1/admin/users` | Proxy → User | Yes | **Yes** | ADMIN |

#### 5.6.1 Profile gate (Auth proxy)

After JWT validation, Auth Service checks whether the caller has completed **`POST /v1/users`** before proxying **non-exempt** routes.

**Mechanism**: `GET {USER_SERVICE}/v1/users/me` with injected S2S headers. `200` → allow proxy; `404 PROFILE_NOT_FOUND` → **`403 PROFILE_INCOMPLETE`** (fail closed). User Service down during check → `503 SERVICE_UNAVAILABLE`.

**Exempt routes** (allowed without profile — profile setup only):

| Route | Reason |
|---|---|
| `POST /v1/users` | Create profile |
| `GET /v1/users/me` | Client routing / status check (`404` when incomplete) |
| `GET /v1/users/{userId}` | Own profile read only (`{userId}` === JWT `userId`; may `404`) |
| `/v1/media/*` | Profile photo upload and preview during setup |

**Gated routes** (require profile): all `/v1/pgs/*`, `/v1/cities`, `/v1/amenities`, `/v1/admin/*`, `PUT /v1/users/{userId}`, and admin user list.

**Client obligation**: Mobile app MUST also route incomplete users to Profile Setup on splash (`GET /v1/users/me` → `404`) and on API `403 PROFILE_INCOMPLETE` (Frontend TRD §4.6).

**Auth Service proxy flow (all JWT-required routes)**:

```
1. Client → Auth Service with Authorization: Bearer <JWT>
2. Auth validates JWT (signature, claims, **`jti` blacklist via Redis** — §4.9) → extracts { userId, role }
3. **Profile gate** (§5.6.1): if route requires complete profile, verify User Service row exists; else `403 PROFILE_INCOMPLETE`
4. Auth strips any client-supplied X-User-Id / X-User-Role
5. Auth proxies to internal service with:
     X-Internal-Service-Key: <secret>
     X-User-Id:    <userId from JWT>
     X-User-Role:  <role from JWT>
     X-Idempotency-Key: <value>   (when present on client request — required for upload and admin PG create)
6. Internal service trusts headers (InternalRequestGuard) → executes logic
7. On admin write routes (`/v1/admin/*` mutations only): if downstream returns 2xx, Auth inserts `admin_audit_log` row (§5.7.2) before returning to client
```

If JWT is missing or invalid on any proxied route → Auth returns `401` immediately. **Internal services are never called.**

**Proxy module structure** (`auth/src/proxy/`):

```
proxy/
├── proxy.module.ts
├── proxy.controller.ts       # Catch-all route handler
├── proxy.service.ts          # HTTP forward + header injection
├── route-config.ts           # Route table above
└── jwt-auth.guard.ts         # Validates JWT on ALL proxy routes (default)
                              # Exempt list: otp/send, otp/verify, refresh only
```

### 5.7 Admin Bootstrapping & Audit Log

Auth Service is the **single owner** of `admin_audit_log` in `auth`. All V1 admin mutations flow through Auth's proxy; Auth writes one audit row per successful admin write.

#### 5.7.1 First-admin bootstrap (one-time ops script)

V1 has **no API** to promote users to `ADMIN`. Production and additional non-seed admins use a one-time CLI:

**Script**: `auth/scripts/bootstrap-admin.ts`  
**Invoke**: from `backend/auth` run `pnpm bootstrap-admin -- --phone 9876543210`  
**Connection**: `DATABASE_URL_DIRECT` only (direct RDS — same rule as migrations; never the RDS Proxy URL)

**Production runbook** (zero admins in environment):

1. Deploy Auth Service (migrations include `admin_audit_log`).
2. Future admin completes normal SIGNUP OTP flow → row in `user_auth` with `role = CUSTOMER`.
3. Operator runs bootstrap script with that phone (10 digits, no `+91` prefix — same input as §4.3).
4. Script in a single transaction:
   - `UPDATE user_auth SET role = 'ADMIN', updated_at = NOW() WHERE phone_number = '+91{phone}'`
   - `INSERT INTO admin_audit_log (admin_id, action, entity_type, entity_id, payload)` with `action = 'BOOTSTRAP_PROMOTE'`, `entity_type = 'user_auth'`, `entity_id = user_id`, `payload = { "source": "bootstrap-script" }`
5. Operator logs in with OTP; JWT includes `role: ADMIN`.

**Validation / errors**:

| Condition | Exit |
|---|---|
| Phone not found in `user_auth` | Fail — user must sign up first |
| User already `ADMIN` | Exit 0 (idempotent no-op) |
| DB error | Fail — no partial promote without audit row (same transaction) |

**Staging**: seed script (§16.3) may insert admin users directly; each seeded admin MUST also insert a matching `admin_audit_log` row with `action = 'SEED_ADMIN'` and `payload = { "source": "staging-seed" }`.

> **Security**: bootstrap script is ops-only (CI/CD or break-glass laptop with `DATABASE_URL_DIRECT`). It is not exposed as an HTTP endpoint.

#### 5.7.2 Admin audit logging (proxy interceptor)

After Auth Service proxies an admin **write** and receives a **2xx** response from the downstream service, Auth MUST insert an `admin_audit_log` row before returning the response to the client.

**In-scope routes** (mutations only):

| Client route | HTTP | `action` | `entity_type` | `entity_id` source |
|---|---|---|---|---|
| `/v1/admin/pg` | POST | `PG_CREATE` | `pg` | `pgId` from response body |
| `/v1/admin/pg/{pgId}` | PUT | `PG_UPDATE` | `pg` | path `{pgId}` |
| `/v1/admin/pg/{pgId}` | DELETE | `PG_SOFT_DELETE` | `pg` | path `{pgId}` |
| `/v1/admin/pg/{pgId}/rooms` | PATCH | `PG_ROOMS_UPDATE` | `pg` | path `{pgId}` |

**Out of scope in V1**: `GET /v1/admin/users` and all read-only admin routes — no audit row.

**`payload` (recommended fields, no PII)**:

```json
{
  "method": "DELETE",
  "path": "/v1/admin/pg/550e8400-e29b-41d4-a716-446655440000",
  "status": 204,
  "idempotencyKey": "optional-from-header"
}
```

**Failure policy**: if audit insert fails after downstream success, Auth still returns the downstream response to the client, logs `ERROR`, and increments `admin_audit_write_failures_total` (§15.1). Alert on sustained failures — audit gaps are ops-visible but must not roll back committed downstream work.

**Implementation** (`auth/src/admin-audit/`):

```
admin-audit/
├── admin-audit.module.ts
├── admin-audit.service.ts    # insertAuditRow(), route → action mapping
└── admin-audit.interceptor.ts # runs after successful proxy on /v1/admin/* writes
```

Wire the interceptor in `proxy.module.ts` for admin write routes only.

**Updated proxy flow (admin write routes)**:

```
1. Client → Auth Service with Authorization: Bearer <JWT>
2. Auth validates JWT → extracts { userId, role }
3. Auth checks role === ADMIN → else 403
4. Auth strips spoofed identity headers
5. Auth proxies to internal service with injected X-User-Id / X-User-Role
6. Internal service executes logic → returns 2xx
7. Auth inserts admin_audit_log row (admin_id = userId from JWT)
8. Auth returns downstream response to client
```

---

## 6. User Service — Technical Specification

### 6.1 Responsibilities

- Store and serve user profile data
- Notify Media Service to increment/decrement `link_count` when a profile photo is set, changed, or cleared — **attach: link before commit; detach: unlink after commit** (§4.7)
- **Must NOT** store authentication credentials, passwords, or refresh tokens
- **Must NOT** validate JWTs — trusts `X-User-Id` / `X-User-Role` from Auth Service via `InternalRequestGuard`
- **Must NOT** be publicly accessible — receives traffic only from Auth Service (private VPC)

### 6.2 Database Schema — `user`

#### Table: `users`

```sql
CREATE TABLE users (
    user_id                 UUID PRIMARY KEY,
    full_name               VARCHAR(100),
    age                     INTEGER,
    profile_photo_media_id  UUID,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_age_range CHECK (age IS NULL OR (age >= 16 AND age <= 100))
);

CREATE INDEX idx_users_created_at ON users (created_at DESC);
```

| Field | Type | Constraints | Notes |
|---|---|---|---|
| `user_id` | UUID | PK | Same UUID as Auth Service; row created on `POST /v1/users`, **not** on OTP verify |
| `full_name` | VARCHAR(100) | NOT NULL on create | Required on profile details screen |
| `age` | INTEGER | Nullable, 16–100 | |
| `profile_photo_media_id` | UUID | Nullable, FK logical | Validated against Media Service |
| `created_at` | TIMESTAMPTZ | NOT NULL | |
| `updated_at` | TIMESTAMPTZ | NOT NULL | |

### 6.3 API Endpoints

#### 6.3.1 POST `/v1/users` — Create profile (Profile Details screen)

**Auth required**: Yes (JWT via Auth proxy)  
**Internal headers received**: `X-User-Id`, `X-User-Role`  
**Authorization**: Authenticated user creates **own** profile only (`userId` taken from `X-User-Id`, never from request body)

Called once after signup OTP verify, when the user completes the **Profile Details screen**.

**Request**:

```json
{
  "fullName": "Raunak Shalya",
  "age": 24,
  "profilePhotoMediaId": "660e8400-e29b-41d4-a716-446655440001"
}
```

**Validation**:
- `fullName`: required, 1–100 chars, alphanumeric + spaces (`^[a-zA-Z0-9 ]+$`)
- `age`: required, integer 16–100
- `profilePhotoMediaId`: optional; if provided, MUST exist in Media Service and belong to requesting user
- Profile must not already exist for this `userId` → `409 PROFILE_ALREADY_EXISTS`

**Processing** (follow §4.7 attach pattern):
1. `InternalRequestGuard` validates internal key
2. Read `userId` from `X-User-Id` header
3. Check no existing row for `userId`
4. If `profilePhotoMediaId` provided: validate it exists in Media Service and belongs to requesting user
5. If `profilePhotoMediaId` provided: call Media Service `POST /internal/v1/media/{mediaId}/link`; on failure return `503 SERVICE_UNAVAILABLE`
6. Insert into `users` table; on failure call compensating `unlink` on the mediaId from step 5 (if any) and return `503 SERVICE_UNAVAILABLE`
7. Return created profile

**Response** `201 Created`:

```json
{
  "userId": "550e8400-e29b-41d4-a716-446655440000",
  "fullName": "Raunak Shalya",
  "age": 24,
  "profilePhotoMediaId": "660e8400-e29b-41d4-a716-446655440001",
  "profilePhotoUrl": "https://cdn.findmypg.com/...",
  "createdAt": "2026-06-22T10:30:00Z",
  "updatedAt": "2026-06-22T10:30:00Z"
}
```

**Errors**:

| Status | Code | Condition |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Missing/invalid fullName or age |
| 409 | `PROFILE_ALREADY_EXISTS` | User already completed profile details |

#### 6.3.2 GET `/v1/users/{userId}`

**Auth required**: Yes (enforced by Auth Service before proxying)  
**Internal headers received**: `X-User-Id`, `X-User-Role`  
**Authorization**: User can read own profile; ADMIN can read any profile

**Access control** (prevents IDOR on profile PII — name, age, photo):
- **`CUSTOMER`**: MAY read profile only when path `{userId}` equals `X-User-Id` (identity injected by Auth Service from JWT — **never** from client-supplied headers).
- **`ADMIN`**: MAY read any user profile (support / moderation).
- Clients MUST NOT send `X-User-Id` / `X-User-Role`; Auth Service strips spoofed values and injects trusted headers on the S2S proxy call (§5.5).

**Processing**:
1. Validate `{userId}` UUID format → `400 VALIDATION_ERROR` if malformed
2. If `X-User-Role !== 'ADMIN'` and `{userId} !== X-User-Id` → `403 FORBIDDEN` (**before** loading the row — do not leak existence via timing)
3. Load row → `404 PROFILE_NOT_FOUND` if missing (user authenticated in Auth but has not yet called `POST /v1/users`)
4. Resolve `profilePhotoUrl` via Media Service batch lookup or CDN prefix convention
5. Return profile

**Errors**:

| Status | Code | Condition |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Malformed `{userId}` UUID |
| 403 | `FORBIDDEN` | `CUSTOMER` requested another user's profile |
| 404 | `PROFILE_NOT_FOUND` | No profile row for `{userId}` |

**Response** `200 OK`:

```json
{
  "userId": "550e8400-e29b-41d4-a716-446655440000",
  "fullName": "Raunak Shalya",
  "age": 24,
  "profilePhotoMediaId": "660e8400-e29b-41d4-a716-446655440001",
  "profilePhotoUrl": "https://cdn.findmypg.com/images/660e8400.../original.jpg",
  "createdAt": "2026-06-22T10:00:00Z",
  "updatedAt": "2026-06-22T10:30:00Z"
}
```

Note: `profilePhotoUrl` is the Media Service `url` for the linked photo — **`original.{ext}` only in V1** (§7.2). Separate thumbnail URLs deferred to V2 (§19).

#### 6.3.3 GET `/v1/users/me` — Read own profile (convenience alias)

**Auth required**: Yes (enforced by Auth Service before proxying)  
**Internal headers received**: `X-User-Id`, `X-User-Role`  
**Authorization**: Always resolves to the authenticated user's own profile (`userId` taken from `X-User-Id` only — no `{userId}` path parameter).

Preferred client path when the app needs the logged-in user's profile and should not embed their UUID in the URL.

**Processing**: Same as §6.3.2 steps 3–5, with `{userId}` = `X-User-Id`. Ownership check (step 2) is implicit.

**Response** / **Errors**: Identical to §6.3.2 (`200`, `404 PROFILE_NOT_FOUND`). No `403` on this route — the caller can only ever request self.

#### 6.3.4 PUT `/v1/users/{userId}` — Update profile

**Auth required**: Yes  
**Internal headers received**: `X-User-Id`, `X-User-Role`  
**Authorization**: Own profile only (ADMIN exception for support)  

**Access control**: Same rule as §6.3.2 — if `X-User-Role !== 'ADMIN'` and `{userId} !== X-User-Id` → `403 FORBIDDEN` before loading the row.

**Precondition**: Profile must exist (`POST /v1/users` already completed) → `404 PROFILE_NOT_FOUND` otherwise

**Request**:

```json
{
  "fullName": "Raunak Shalya",
  "age": 24,
  "profilePhotoMediaId": "660e8400-e29b-41d4-a716-446655440001"
}
```

**Validation**:
- `fullName`: 1–100 chars, alphanumeric + spaces
- `age`: integer 16–100
- `profilePhotoMediaId`: if provided, MUST exist in Media Service and belong to requesting user

**Processing** (follow §4.7):
1. Validate `{userId}` UUID format → `400 VALIDATION_ERROR` if malformed
2. If `X-User-Role !== 'ADMIN'` and `{userId} !== X-User-Id` → `403 FORBIDDEN`
3. Load existing profile; `404 PROFILE_NOT_FOUND` if missing
4. If `profilePhotoMediaId` is **omitted** from request body: update `fullName` / `age` only (photo unchanged)
5. If `profilePhotoMediaId` **changes** to a new value:
   - Validate new ID exists and belongs to requesting user
   - Call Media Service `link` on the **new** ID; on failure → `503 SERVICE_UNAVAILABLE`
   - Update `users` row (including `fullName`, `age`, new `profile_photo_media_id`); on failure → compensating `unlink` on the new ID, return `503`
   - After successful commit: call Media Service `unlink` on the **previous** `profile_photo_media_id` (if any); log/retry if unlink fails
6. If `profilePhotoMediaId` is explicitly set to `null`:
   - Update `users` row to clear `profile_photo_media_id` (and any supplied `fullName` / `age`); on failure → `503 SERVICE_UNAVAILABLE`
   - After successful commit: call Media Service `unlink` on the previous ID (if any); log/retry if unlink fails
7. Return updated profile

**Errors** (in addition to §6.3.2):

| Status | Code | Condition |
|---|---|---|
| 403 | `FORBIDDEN` | `CUSTOMER` attempted to update another user's profile |

**Response** `200 OK`: updated profile object

#### 6.3.5 Admin: GET `/v1/admin/users` (Extension for "Manage users")

**Auth required**: ADMIN (enforced by Auth Service before proxying)  
**Internal headers received**: `X-User-Id`, `X-User-Role`  
**Authorization**: `@Roles('ADMIN')` on User Service

Supports pagination (`page`, `size`, `sort` per §4.5.1 — `createdAt,*`, `fullName,*`) only. **No phone search in V1** — admins browse the paginated list and open a user by `userId` from a row.

**Query parameters**:

| Param | Type | Default | Notes |
|---|---|---|---|
| `page` | integer (0-based) | `0` | §4.5 validation |
| `size` | integer | `20` | Min `1`, max `100` (§4.5.2) |
| `sort` | string | `createdAt,desc` | Whitelist per §4.5.1 |

User Service does not store phone numbers. Block/suspend flags are Auth-side (`user_auth.role`) — V1 admin list is profile data only (list + view).

**Response** `200 OK` (§4.5 envelope; no per-row `profilePhotoUrl` — §4.5.2):

```json
{
  "content": [
    {
      "userId": "550e8400-e29b-41d4-a716-446655440000",
      "fullName": "Raunak Shalya",
      "age": 24,
      "profilePhotoMediaId": "660e8400-e29b-41d4-a716-446655440001",
      "createdAt": "2026-06-22T10:00:00Z",
      "updatedAt": "2026-06-22T10:30:00Z"
    }
  ],
  "page": 0,
  "size": 20,
  "totalElements": 142,
  "totalPages": 8
}
```

**Errors**:

| Status | Code | Condition |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Invalid `page`/`size`/`sort`/`userId` |
| 403 | `FORBIDDEN` | Non-admin caller |

---

## 7. Media Service — Technical Specification

### 7.1 Responsibilities

- Accept file uploads from authenticated users (proxied via Auth Service)
- Store files in AWS S3
- Persist metadata in `media`
- Track whether each file is **in use** via `link_count` (incremented/decremented by User and PG services over S2S)
- Serve media metadata and signed/pre-signed URLs
- Support batch metadata lookup for PG Service (`GET /internal/v1/media/batch?ids=...`, §7.5.3)
- Run scheduled orphan cleanup for uploads with `link_count = 0` older than 24 hours
- **Must NOT** validate JWTs — reads `X-User-Id` from Auth-injected headers for `uploaded_by`
- **Must NOT** be publicly accessible

### 7.2 Storage Architecture

```
Client ──multipart upload──► Media Service ──PutObject──► S3 Bucket
                                │
                                ▼
                           media (metadata)
                                │
                                ▼
                           Return mediaId
```

**S3 bucket structure** (V1 — originals only):

```
s3://findmypg-media-prod/
  images/{mediaId}/original.{ext}
  videos/{mediaId}/original.{ext}
  documents/{mediaId}/original.{ext}
```

**V1 URL contract**: All client-facing image URLs (`url`, `profilePhotoUrl`, `thumbnailUrl`) MUST point to the **`original.{ext}`** object only. No `thumb.jpg` is generated or referenced in V1.

**V2** (§19): Async generation of `images/{mediaId}/thumb.jpg`; optional `thumbnailUrl` / `thumbUrl` fields pointing at the resized object for list cards and avatars.

**CDN**: CloudFront distribution in front of S3 for public read of PG images.

**Public URL base (`MEDIA_PUBLIC_BASE_URL`)**: Media Service stores `s3_url` as `{MEDIA_PUBLIC_BASE_URL}/{s3_key}`. Local dev uses path-style MinIO — e.g. `http://localhost:9000/findmypg-media`. Production uses the CloudFront CDN base URL (e.g. `https://cdn.findmypg.com`). V1 does not use presigned URLs.

### 7.3 Database Schema — `media`

```sql
CREATE TYPE media_type AS ENUM ('IMAGE', 'VIDEO', 'DOCUMENT');

CREATE TABLE media (
    media_id    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    s3_bucket   VARCHAR(100) NOT NULL,
    s3_key      VARCHAR(500) NOT NULL,
    s3_url      VARCHAR(1000) NOT NULL,
    media_type  media_type NOT NULL,
    mime_type   VARCHAR(100) NOT NULL,
    file_size   BIGINT NOT NULL,
    uploaded_by UUID NOT NULL,
    link_count  INTEGER NOT NULL DEFAULT 0,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_file_size CHECK (file_size > 0 AND file_size <= 10485760),
    CONSTRAINT chk_link_count CHECK (link_count >= 0)
);

CREATE INDEX idx_media_uploaded_by ON media (uploaded_by);
CREATE INDEX idx_media_created_at ON media (created_at DESC);
CREATE INDEX idx_media_orphan_candidates ON media (created_at)
    WHERE link_count = 0;

CREATE TYPE idempotency_status AS ENUM ('PROCESSING', 'COMPLETED', 'FAILED');

CREATE TABLE media_idempotency_keys (
    user_id              UUID NOT NULL,
    idempotency_key      VARCHAR(128) NOT NULL,
    request_fingerprint  CHAR(64) NOT NULL,
    status               idempotency_status NOT NULL DEFAULT 'PROCESSING',
    media_id             UUID REFERENCES media(media_id),
    http_status          SMALLINT,
    response_body        JSONB,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at         TIMESTAMPTZ,

    PRIMARY KEY (user_id, idempotency_key)
);

CREATE INDEX idx_media_idempotency_created ON media_idempotency_keys (created_at);
CREATE INDEX idx_media_idempotency_media_id ON media_idempotency_keys (media_id)
    WHERE media_id IS NOT NULL;
```

| Field | Type | Notes |
|---|---|---|
| `media_id` | UUID | PK, returned to clients |
| `s3_bucket` | VARCHAR | Bucket name |
| `s3_key` | VARCHAR | Object key |
| `s3_url` | VARCHAR | Public or CDN URL |
| `media_type` | ENUM | IMAGE, VIDEO, DOCUMENT |
| `mime_type` | VARCHAR | e.g. `image/jpeg` |
| `file_size` | BIGINT | Bytes; max **10 MB** for V1 |
| `uploaded_by` | UUID | `X-User-Id` header from Auth Service proxy |
| `link_count` | INTEGER | Number of active references (profile photo, PG images, etc.); `0` = unlinked; maintained via internal link/unlink API |
| `created_at` | TIMESTAMPTZ | NOT NULL; used with `link_count` for orphan grace period |

**Linkage model**: Upload creates a row with `link_count = 0`. User Service and PG Service MUST call Media Service to increment/decrement `link_count` whenever they attach or detach a `mediaId`, using the **link-before-commit / unlink-after-commit** rules in §4.7. Orphan cleanup reads **only** `media` — no cross-database queries.

**Idempotency model**: `POST /v1/media/upload` deduplicates via `media_idempotency_keys` (§4.8). A retry with the same `(user_id, idempotency_key)` and identical file fingerprint returns the original `201` response without a second S3 PutObject.

### 7.4 Supported Media Types & Limits (V1)

| Type | Allowed MIME Types | Max Size | Use Case |
|---|---|---|---|
| IMAGE | `image/jpeg`, `image/png`, `image/webp` | 10 MB | PG photos, profile photos |
| VIDEO | `video/mp4`, `video/webm` | 10 MB | V1 limited; optional |
| DOCUMENT | `application/pdf` | 10 MB | V1 optional |

### 7.5 API Endpoints

#### 7.5.1 POST `/v1/media/upload`

**Auth required**: Yes  
**Content-Type**: `multipart/form-data`  
**Required header**: `X-Idempotency-Key` (§4.8)

**Form fields**:

| Field | Type | Required |
|---|---|---|
| `file` | binary | Yes |
| `mediaType` | string enum | Yes |

**Processing** (follow §4.8 idempotency algorithm first):
1. `InternalRequestGuard` validates `X-Internal-Service-Key`
2. Require and validate `X-Idempotency-Key`; compute upload fingerprint from `mediaType` + file bytes
3. If idempotency lookup returns cached `COMPLETED` response → return it immediately
4. Extract `uploaded_by` from `X-User-Id` header (injected by Auth Service)
5. Validate file size, MIME type (magic byte check, not just extension)
6. Generate `media_id`, construct S3 key
7. Upload to S3
8. Insert metadata row with `link_count = 0`
9. Persist idempotency row (`status = COMPLETED`, `media_id`, `http_status = 201`, response JSON)
10. Return `mediaId`

**Idempotency errors**:

| Condition | HTTP | Code |
|---|---|---|
| Missing / empty `X-Idempotency-Key` | 400 | `VALIDATION_ERROR` |
| Same key, different file or `mediaType` | 409 | `IDEMPOTENCY_KEY_REUSE` |
| Same key, first request still in flight | 409 | `IDEMPOTENCY_IN_PROGRESS` |

**Response** `201 Created` (or cached `201` on idempotent retry):

```json
{
  "mediaId": "660e8400-e29b-41d4-a716-446655440001",
  "mediaType": "IMAGE",
  "url": "https://cdn.findmypg.com/images/660e8400.../original.jpg"
}
```

#### 7.5.2 GET `/v1/media/{mediaId}`

**Auth required**: Yes (enforced by Auth Service before proxying)  
**Internal headers received**: `X-User-Id`, `X-User-Role` (always present — JWT is mandatory to reach this service)

**Access control** (prevents IDOR on private uploads):
- **`CUSTOMER`**: MAY read metadata only when `media.uploaded_by === X-User-Id` (media the user uploaded).
- **`ADMIN`**: MAY read any media metadata (support / moderation).
- PG listing images and other users' photos are **not** exposed via this endpoint — callers resolve them through PG detail batch lookup (§7.5.3, §8.5.4) or their own profile endpoints.

**Processing**:
1. Validate `mediaId` UUID format → `400 VALIDATION_ERROR` if malformed
2. Load row → `404 NOT_FOUND` if missing
3. If `X-User-Role !== 'ADMIN'` and `uploaded_by !== X-User-Id` → `403 FORBIDDEN`
4. Return metadata (same field set as batch items, §7.5.3)

**Errors**:

| Status | Code | Condition |
|---|---|---|
| 403 | `FORBIDDEN` | `CUSTOMER` requested another user's media |
| 404 | `NOT_FOUND` | Unknown `mediaId` |

**Response** `200 OK`:

```json
{
  "mediaId": "660e8400-e29b-41d4-a716-446655440001",
  "mediaType": "IMAGE",
  "url": "https://cdn.findmypg.com/images/660e8400.../original.jpg",
  "mimeType": "image/jpeg",
  "fileSize": 2048576,
  "uploadedBy": "550e8400-e29b-41d4-a716-446655440000",
  "createdAt": "2026-06-22T10:00:00Z"
}
```

#### 7.5.3 GET `/internal/v1/media/batch` — Batch metadata lookup (internal S2S)

**Auth required**: `X-Internal-Service-Key` only (PG Service; User Service MAY use for future multi-media flows)  
**Not exposed** via Auth Service proxy — internal network only

**Query parameters**:

| Param | Type | Required | Description |
|---|---|---|---|
| `ids` | string | Yes | Comma-separated UUIDs (no spaces). Max **20** IDs per request (matches max PG images §8.3 and PG list/search page size §4.5.2). |

**Processing**:
1. `InternalRequestGuard` validates `X-Internal-Service-Key`
2. Parse `ids`; reject empty, malformed UUIDs, or count > 20 → `400 VALIDATION_ERROR`
3. Query `media` with `WHERE media_id = ANY($1::uuid[])` (single DB round trip)
4. Return one object per **found** row; omit unknown IDs (caller treats any requested ID missing from the response as `404 NOT_FOUND` for that ID)

**Response** `200 OK`:

```json
{
  "items": [
    {
      "mediaId": "660e8400-e29b-41d4-a716-446655440001",
      "mediaType": "IMAGE",
      "url": "https://cdn.findmypg.com/images/660e8400.../original.jpg",
      "mimeType": "image/jpeg",
      "fileSize": 2048576,
      "uploadedBy": "550e8400-e29b-41d4-a716-446655440000",
      "createdAt": "2026-06-22T10:00:00Z"
    }
  ]
}
```

Each item uses the same field set as §7.5.2. Order of `items` is undefined; callers MUST join by `mediaId` and apply their own sort (e.g. `pg_media.sort_order`).

**Performance contract**:
- **PG detail** (§8.5.4): MUST use this endpoint — **one** S2S call for all images on a listing, not per-image `GET /v1/media/{mediaId}` loops.
- **PG list/search** (§8.5.3, §8.5.5): MUST use **one** S2S batch call per page for first-image `thumbnailUrl`s; `size` is capped at **20** (§4.5.2) so all IDs fit in a single batch.

#### 7.5.4 POST `/internal/v1/media/{mediaId}/link` — Register reference (internal S2S)

**Auth required**: `X-Internal-Service-Key` only (User Service or PG Service)  
**Not exposed** via Auth Service proxy — internal network only

**Processing**:
1. Validate `mediaId` exists → `404 NOT_FOUND` if missing
2. `UPDATE media SET link_count = link_count + 1 WHERE media_id = $1`
3. Return updated `linkCount`

**Response** `200 OK`:

```json
{
  "mediaId": "660e8400-e29b-41d4-a716-446655440001",
  "linkCount": 1
}
```

**Caller contract**: Call **once** each time the caller persists a new reference (e.g. one call per inserted `pg_media` row, one call when a profile photo is set). Callers MUST invoke **`link` before** committing the reference in User/PG DB and **`unlink` after** removing it (§4.7). Do not call on validation-only reads.

#### 7.5.5 POST `/internal/v1/media/{mediaId}/unlink` — Remove reference (internal S2S)

**Auth required**: `X-Internal-Service-Key` only (User Service or PG Service)  
**Not exposed** via Auth Service proxy — internal network only

**Processing**:
1. Validate `mediaId` exists → `404 NOT_FOUND` if missing
2. `UPDATE media SET link_count = GREATEST(link_count - 1, 0) WHERE media_id = $1`
3. Return updated `linkCount`

**Response** `200 OK`:

```json
{
  "mediaId": "660e8400-e29b-41d4-a716-446655440001",
  "linkCount": 0
}
```

**Caller contract**: Call **once** each time the caller removes a reference (PG `images.remove`, profile photo cleared or replaced). Call **`unlink` only after** the User/PG DB reference is removed (§4.7). Unlink when `pg_media` row is deleted, not when a PG is soft-deleted while images remain attached.

### 7.6 Orphan Cleanup (Background Job)

Media uploaded but never linked (`link_count = 0`), or unlinked and left unused, for **24 hours** MUST be deleted by a scheduled job.

**Idempotency cleanup** (same schedule): Delete rows from `media_idempotency_keys` where `created_at < NOW() - INTERVAL '24 hours'`. Completed rows whose `media_id` is still referenced remain safe — only the dedupe record is removed; the `media` row is unaffected.

**Orphan definition**:

```
link_count = 0  AND  created_at < NOW() - INTERVAL '24 hours'
```

**Processing** (each run):
1. Query orphan candidates from `media` only (uses partial index `idx_media_orphan_candidates`)
2. For each row: delete S3 object, then delete DB row
3. Process in batches (e.g. 500 rows per batch) to limit memory and S3 API rate
4. Run daily at 02:00 UTC via `@nestjs/schedule` cron:

```typescript
@Cron('0 2 * * *')
async cleanupOrphanMedia() {
  const orphans = await this.mediaService.findUnlinkedOlderThan(24);
  for (const batch of chunk(orphans, 500)) {
    await Promise.all(batch.map((m) => this.mediaService.delete(m.mediaId)));
  }
}
```

```sql
-- findUnlinkedOlderThan(24) — single-table query, no cross-DB reads
SELECT media_id, s3_bucket, s3_key
FROM media
WHERE link_count = 0
  AND created_at < NOW() - INTERVAL '24 hours'
ORDER BY created_at
LIMIT $batchSize OFFSET $offset;
```

**Failure handling**: User/PG callers MUST follow §4.7 (link-before-commit on attach; unlink-after-commit on detach). A missed **`unlink`** leaves `link_count` inflated (storage leak, safe). A missed **`link`** after commit must not occur — attach paths link first; if DB commit fails after link, compensating `unlink` is required. Orphan cleanup only deletes rows where `link_count = 0` — referenced media is protected once `link` succeeds.

> **V1 accepted limitation (single-runner)**: this cron runs inside every service instance; with ≥ 2 instances (and autoscaling) it may execute concurrently, causing duplicate work and S3-delete races on the same `link_count = 0` rows (mostly wasted effort, not data loss). A distributed lock (Redis `SET NX` lease / Postgres advisory lock) or a dedicated singleton scheduled task (ECS Scheduled Task / K8s CronJob) is **deferred to V2** (§19). The same applies to idempotency cleanup (§4.8) and `refresh_sessions` cleanup (§5.3). **V1 mitigation**: monitor cleanup errors / S3 delete failures.

---

## 8. PG Service — Technical Specification

### 8.1 Responsibilities

- CRUD for PG listings (admin)
- Room inventory management
- Amenities management
- PG-to-media mapping
- On PG detail reads: resolve all image URLs via **one** batch call to Media Service (§7.5.3)
- Notify Media Service to increment/decrement `link_count` when PG images are attached or detached — **attach: link before commit; detach: unlink after commit** (§4.7)
- Read-only reference data APIs (`cities`, `amenities`) for client dropdowns and filters
- Customer-facing listing, detail, and search/filter APIs
- **Must NOT** validate JWTs — trusts identity headers from Auth Service
- **Must NOT** be publicly accessible

### 8.2 Database Schema — `pg`

#### Table: `cities` (reference data)

```sql
CREATE TABLE cities (
    city_id     SMALLSERIAL PRIMARY KEY,
    name        VARCHAR(100) NOT NULL,
    slug        VARCHAR(100) NOT NULL,
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order  SMALLINT NOT NULL DEFAULT 0,

    CONSTRAINT uq_cities_name UNIQUE (name),
    CONSTRAINT uq_cities_slug UNIQUE (slug)
);

CREATE INDEX idx_cities_active_sort ON cities (is_active, sort_order)
    WHERE is_active = TRUE;
```

**V1 seed data** (inserted via Prisma migration — not admin-editable in V1):

| `city_id` | `name` | `slug` |
|---|---|---|
| 1 | Bangalore | `bangalore` |
| 2 | Pune | `pune` |
| 3 | Hyderabad | `hyderabad` |
| 4 | Delhi | `delhi` |
| 5 | Mumbai | `mumbai` |
| 6 | Chennai | `chennai` |

#### Table: `amenities` (reference data)

```sql
CREATE TABLE amenities (
    amenity_id   SMALLSERIAL PRIMARY KEY,
    name         VARCHAR(50) NOT NULL,
    slug         VARCHAR(50) NOT NULL,
    is_active    BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order   SMALLINT NOT NULL DEFAULT 0,

    CONSTRAINT uq_amenities_name UNIQUE (name),
    CONSTRAINT uq_amenities_slug UNIQUE (slug)
);

CREATE INDEX idx_amenities_active_sort ON amenities (is_active, sort_order)
    WHERE is_active = TRUE;
```

**V1 seed data** (inserted via Prisma migration):

| `amenity_id` | `name` | `slug` |
|---|---|---|
| 1 | WiFi | `wifi` |
| 2 | AC | `ac` |
| 3 | Laundry | `laundry` |
| 4 | Food Included | `food-included` |
| 5 | Power Backup | `power-backup` |
| 6 | Parking | `parking` |
| 7 | CCTV | `cctv` |
| 8 | Gym | `gym` |
| 9 | Housekeeping | `housekeeping` |
| 10 | RO Water | `ro-water` |

Adding a city or amenity in V1+ is a **row insert** into the lookup table (no `ALTER TABLE` / `CHECK` migration). Deactivating an entry sets `is_active = FALSE`; existing PG rows retain their FK references.

#### Table: `pg`

```sql
CREATE TABLE pg (
    pg_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pg_name        VARCHAR(200) NOT NULL,
    pg_description TEXT,
    address        VARCHAR(500) NOT NULL,
    city_id        SMALLINT NOT NULL REFERENCES cities(city_id),
    latitude       DOUBLE PRECISION,
    longitude      DOUBLE PRECISION,
    contact_name   VARCHAR(100) NOT NULL,
    contact_phone  VARCHAR(15) NOT NULL,
    is_active      BOOLEAN NOT NULL DEFAULT TRUE,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_contact_phone CHECK (contact_phone ~ '^\+91[6-9]\d{9}$')
);

CREATE INDEX idx_pg_city_id ON pg (city_id);
CREATE INDEX idx_pg_is_active ON pg (is_active) WHERE is_active = TRUE;
CREATE INDEX idx_pg_created_at ON pg (created_at DESC);
CREATE INDEX idx_pg_location ON pg (latitude, longitude)
    WHERE latitude IS NOT NULL AND longitude IS NOT NULL;
```

#### Table: `pg_media`

```sql
CREATE TABLE pg_media (
    id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pg_id     UUID NOT NULL REFERENCES pg(pg_id) ON DELETE CASCADE,
    media_id  UUID NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_pg_media UNIQUE (pg_id, media_id)
);

CREATE INDEX idx_pg_media_pg_id ON pg_media (pg_id);
```

#### Table: `pg_amenities`

```sql
CREATE TABLE pg_amenities (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pg_id        UUID NOT NULL REFERENCES pg(pg_id) ON DELETE CASCADE,
    amenity_id   SMALLINT NOT NULL REFERENCES amenities(amenity_id),

    CONSTRAINT uq_pg_amenity UNIQUE (pg_id, amenity_id)
);

CREATE INDEX idx_pg_amenities_pg_id ON pg_amenities (pg_id);
CREATE INDEX idx_pg_amenities_amenity_id ON pg_amenities (amenity_id);
```

#### Table: `pg_rooms`

```sql
CREATE TYPE room_type AS ENUM ('SINGLE', 'DOUBLE', 'TRIPLE');

CREATE TABLE pg_rooms (
    room_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pg_id            UUID NOT NULL REFERENCES pg(pg_id) ON DELETE CASCADE,
    room_type        room_type NOT NULL,
    total_rooms      INTEGER NOT NULL,
    available_rooms  INTEGER NOT NULL,
    monthly_rent     DECIMAL(10, 2) NOT NULL,

    CONSTRAINT uq_pg_room_type UNIQUE (pg_id, room_type),
    CONSTRAINT chk_total_rooms CHECK (total_rooms >= 0),
    CONSTRAINT chk_available_rooms CHECK (
        available_rooms >= 0 AND available_rooms <= total_rooms
    ),
    CONSTRAINT chk_monthly_rent CHECK (monthly_rent > 0)
);

CREATE INDEX idx_pg_rooms_pg_id ON pg_rooms (pg_id);
CREATE INDEX idx_pg_rooms_type_rent ON pg_rooms (room_type, monthly_rent);
CREATE INDEX idx_pg_rooms_availability ON pg_rooms (pg_id)
    WHERE available_rooms > 0;
```

#### Table: `pg_idempotency_keys`

```sql
CREATE TYPE pg_idempotency_status AS ENUM ('PROCESSING', 'COMPLETED', 'FAILED');

CREATE TABLE pg_idempotency_keys (
    user_id              UUID NOT NULL,
    idempotency_key      VARCHAR(128) NOT NULL,
    request_fingerprint  CHAR(64) NOT NULL,
    status               pg_idempotency_status NOT NULL DEFAULT 'PROCESSING',
    pg_id                UUID REFERENCES pg(pg_id),
    http_status          SMALLINT,
    response_body        JSONB,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at         TIMESTAMPTZ,

    PRIMARY KEY (user_id, idempotency_key)
);

CREATE INDEX idx_pg_idempotency_created ON pg_idempotency_keys (created_at);
CREATE INDEX idx_pg_idempotency_pg_id ON pg_idempotency_keys (pg_id)
    WHERE pg_id IS NOT NULL;
```

### 8.3 Domain Rules

1. A PG MUST have at least one room type row in `pg_rooms` to appear in `GET /v1/pgs` or `GET /v1/pgs/search`. When `minRent` and/or `maxRent` is supplied, at least one room type MUST have `monthly_rent` within the range (§11.3).
2. **Availability is evaluated at the PG level** (aggregate over all room types — §11.1, §11.3):
   - `availability=AVAILABLE`: at least one room type has `available_rooms > 0`
   - `availability=FULL`: **every** room type has `available_rooms = 0` (a PG with one full type and another still available matches `AVAILABLE` only — **not** `FULL`)
   - Omitted: no availability filter
3. Soft delete: `DELETE /admin/pg/{id}` sets `is_active = false` (recommended) OR hard delete with cascade.
4. `contact_phone` is exposed to customers on detail page in V1 — admin must verify accuracy. Reveal-gating deferred to V2 (§19).
5. Max **20 images** per PG in V1.
6. Max **10 amenities** per PG.
7. `cityId` and each `amenityId` MUST reference an **active** row (`is_active = TRUE`) in `cities` / `amenities`; unknown or inactive IDs → `400 VALIDATION_ERROR`.
8. Cities and amenities are **seeded via migration** in V1; lookup tables are read-only via public API (no admin CRUD on reference data in V1).
9. **`startingRent` on list/search cards** = `MIN(monthly_rent)` across **all** room types for that PG, regardless of active rent/room-type filters (§11.1).

### 8.4 Admin API Endpoints

#### 8.4.1 POST `/v1/admin/pg`

**Auth**: ADMIN  
**Required header**: `X-Idempotency-Key` (§4.8)

**Request**:

```json
{
  "pgName": "Sunrise PG for Men",
  "pgDescription": "Fully furnished PG near Koramangala...",
  "address": "12, 4th Cross, Koramangala, Bangalore",
  "cityId": 1,
  "latitude": 12.9352,
  "longitude": 77.6245,
  "contactName": "Ramesh Kumar",
  "contactPhone": "9876543210",
  "amenityIds": [1, 2, 4, 3],
  "rooms": [
    {
      "roomType": "SINGLE",
      "totalRooms": 5,
      "availableRooms": 2,
      "monthlyRent": 12000
    },
    {
      "roomType": "DOUBLE",
      "totalRooms": 10,
      "availableRooms": 3,
      "monthlyRent": 8000
    }
  ],
  "mediaIds": ["660e8400-e29b-41d4-a716-446655440001"]
}
```

**Processing** (follow §4.8 idempotency algorithm first, then §4.7 attach pattern):
0. Require `X-Idempotency-Key`; compute request fingerprint from canonical JSON body; return cached response on idempotent retry
1. Validate `cityId` and each `amenityId` exist and are active in lookup tables; reject duplicates in `amenityIds` → `400 VALIDATION_ERROR`
2. Validate `mediaIds` (if provided) exist in Media Service — MAY use `GET /internal/v1/media/batch?ids=...` (§7.5.3) for a single validation call
3. For each `mediaId` in `mediaIds`: call Media Service `POST /internal/v1/media/{mediaId}/link`; on any failure return `503 SERVICE_UNAVAILABLE`
4. Insert `pg`, `pg_rooms`, `pg_amenities`, and `pg_media` rows in a single transaction; assign `sort_order` in array order (index 0 → `sort_order` 0, etc.)
5. On transaction failure: compensating `unlink` for every `mediaId` linked in step 3; delete or mark failed the idempotency `PROCESSING` row; return `503 SERVICE_UNAVAILABLE`
6. On success: persist idempotency row (`status = COMPLETED`, `pg_id`, `http_status = 201`, full PG response JSON)

**Idempotency errors** (same as §7.5.1): missing key → `400 VALIDATION_ERROR`; same key + different body → `409 IDEMPOTENCY_KEY_REUSE`; concurrent duplicate → `409 IDEMPOTENCY_IN_PROGRESS`.

**Validation**: Total images ≤ 20 (domain rule §8.3); total amenities ≤ 10 (domain rule §8.3)

**Response** `201 Created` (or cached `201` on idempotent retry): full PG object with generated IDs

#### 8.4.2 PUT `/v1/admin/pg/{pgId}`

**Auth**: ADMIN  
**Behavior**: Partial or full update of PG metadata, amenities (replace-all semantics when `amenityIds` supplied), rooms (upsert by roomType), images (add/remove semantics). When `cityId` or `amenityIds` is supplied, validate each ID exists and is active (same rules as POST §8.4.1).

**Request** (all fields optional — only supplied fields are updated):

```json
{
  "pgName": "Sunrise PG for Men — Updated",
  "pgDescription": "Renovated rooms, new photos added.",
  "cityId": 1,
  "amenityIds": [1, 2, 4],
  "rooms": [
    {
      "roomType": "SINGLE",
      "totalRooms": 5,
      "availableRooms": 1,
      "monthlyRent": 12500
    }
  ],
  "images": {
    "add": [
      "660e8400-e29b-41d4-a716-446655440002",
      "660e8400-e29b-41d4-a716-446655440003"
    ],
    "remove": [
      "660e8400-e29b-41d4-a716-446655440001"
    ]
  }
}
```

**Image update semantics** (`images` object):

| Field | Behavior |
|---|---|
| `add` | Array of `mediaId`s to attach. Each MUST exist in Media Service. Inserts into `pg_media`; new rows append after existing images (`sort_order` = max existing + 1, preserving array order within `add`). |
| `remove` | Array of `mediaId`s to detach. Deletes matching `pg_media` rows for this PG in a transaction; calls Media Service `unlink` **after** successful commit (§4.7). Does NOT delete files from S3 immediately — file becomes eligible for orphan cleanup after 24h if `link_count` reaches 0. |

**Processing** (when `images` is present — follow §4.7):
1. Validate all `add` mediaIds exist in Media Service — MAY use `GET /internal/v1/media/batch?ids=...` (§7.5.3)
2. For each `mediaId` in `images.add`: call Media Service `link`; on failure → `503 SERVICE_UNAVAILABLE`
3. In a single transaction: apply `images.remove` (delete matching `pg_media` rows; ignore unknown IDs), insert `images.add` rows (`sort_order` = max existing + 1, preserving order within `add`), apply any other supplied field updates
4. On transaction failure: compensating `unlink` for every ID linked in step 2; return `503 SERVICE_UNAVAILABLE`
5. After successful commit: for each `mediaId` in `images.remove`, call Media Service `unlink`; log/retry on failure
6. Reject if resulting image count > 20

**Validation**: `add` and `remove` MUST NOT contain the same `mediaId`. A `mediaId` already linked to this PG in `add` is a no-op (idempotent).

**Response** `200 OK`: updated full PG object

#### 8.4.3 DELETE `/v1/admin/pg/{pgId}`

**Auth**: ADMIN  
**Behavior**: Soft delete (`is_active = false`)  
**Response**: `204 No Content`

#### 8.4.4 PATCH `/v1/admin/pg/{pgId}/rooms`

**Auth**: ADMIN

**Request** (partial room availability update):

```json
{
  "rooms": [
    {
      "roomType": "SINGLE",
      "availableRooms": 1
    },
    {
      "roomType": "DOUBLE",
      "availableRooms": 0
    }
  ]
}
```

**Validation**: `availableRooms <= totalRooms` for each room type

**Response** `200 OK`: updated rooms array

### 8.5 Customer & Reference API Endpoints

#### 8.5.1 GET `/v1/cities`

**Auth**: Yes — JWT required

**Purpose**: Return active cities for search filters and admin PG forms. Clients SHOULD cache this response (changes infrequently).

**Response** `200 OK`:

```json
{
  "content": [
    { "cityId": 1, "name": "Bangalore", "slug": "bangalore" },
    { "cityId": 2, "name": "Pune", "slug": "pune" }
  ]
}
```

Ordered by `sort_order`, then `name`. Only rows where `is_active = TRUE`.

#### 8.5.2 GET `/v1/amenities`

**Auth**: Yes — JWT required

**Purpose**: Return active amenities for search filters and admin PG forms.

**Response** `200 OK`:

```json
{
  "content": [
    { "amenityId": 1, "name": "WiFi", "slug": "wifi" },
    { "amenityId": 2, "name": "AC", "slug": "ac" }
  ]
}
```

Ordered by `sort_order`, then `name`. Only rows where `is_active = TRUE`.

#### 8.5.3 GET `/v1/pgs`

**Auth**: Yes — JWT required (enforced by Auth Service). User must be logged in to browse.

**Internal headers received**: `X-User-Id`, `X-User-Role`

**Query params**: pagination (`page`, `size`, `sort`) — `size` max **20** per §4.5.2; `sort` per §4.5.1 (`createdAt,*`, `startingRent,*`)

**Processing**:
1. Validate pagination per §4.5 / §4.5.2 (`size` > 20 → `400 VALIDATION_ERROR`)
2. Run list query per §11.1 (`filtered_pgs` with all filter params `NULL` for browse)
3. For each PG in the page, resolve the **first** image: `media_id` from `pg_media` where `sort_order` is minimum (or no row → omit `thumbnailUrl`)
4. Collect all first-image `media_id`s for the page (≤ `size`, max 20)
5. If any `media_id`s: call Media Service **once** — `GET /internal/v1/media/batch?ids={comma-separated}` (§7.5.3)
6. Merge batch `url` into each list item as `thumbnailUrl`; PGs with no image omit `thumbnailUrl` or set `null`
7. If a requested `media_id` is absent from the batch response → omit `thumbnailUrl` for that PG, log `WARN`, increment `pg_list_thumbnail_missing_total` (do **not** fail the whole list — unlike detail §8.5.4)

**Response** `200 OK`:

```json
{
  "content": [
    {
      "pgId": "770e8400-e29b-41d4-a716-446655440002",
      "pgName": "Sunrise PG for Men",
      "cityId": 1,
      "cityName": "Bangalore",
      "address": "12, 4th Cross, Koramangala",
      "thumbnailUrl": "https://cdn.findmypg.com/images/660e8400.../original.jpg",
      "startingRent": 8000,
      "amenities": [
        { "amenityId": 1, "name": "WiFi" },
        { "amenityId": 2, "name": "AC" },
        { "amenityId": 4, "name": "Food Included" }
      ],
      "hasAvailability": true
    }
  ],
  "page": 0,
  "size": 20,
  "totalElements": 142,
  "totalPages": 8
}
```

`startingRent` = `MIN(monthly_rent)` across **all** room types for that PG (from `pg_agg` / `filtered_pgs` — §11.1). **Not** recomputed from filter-matched room rows only.

**`thumbnailUrl` (V1)**: URL of the **first** PG image by `sort_order` — same `original.{ext}` object as on detail (`images[0].url`). Resolved via **one** Media batch call per list page (§4.5.2, processing above). No separate thumb file in V1. **V2**: optional dedicated `thumb.jpg` URL (§19); may raise list `size` cap via chunked batch or denormalized URL on `pg`.

#### 8.5.4 GET `/v1/pgs/{pgId}`

**Auth**: Yes — JWT required

**Processing**:
1. Load `pg` (join `cities` for display name), `pg_rooms`, `pg_amenities` (join `amenities` for display names), and `pg_media` (ordered by `sort_order`) for `pgId`; `404 NOT_FOUND` if missing or `is_active = false`
2. If `pg_media` rows exist: collect all `media_id`s and call Media Service **once** — `GET /internal/v1/media/batch?ids={comma-separated mediaIds}` (§7.5.3)
3. Merge batch results into `images[]` preserving `pg_media.sort_order`; **omit** any linked `mediaId` absent from the batch response (same resilience as list §8.5.3), log `WARN`, increment `pg_detail_media_missing_total` — do **not** fail the whole detail response
4. Return full PG object including `contactPhone` (**V1**). **V2** removes `contactPhone` from this response and adds click-to-reveal via `POST /v1/pgs/{pgId}/contact/reveal` (§19).

**Response** `200 OK`:

```json
{
  "pgId": "770e8400-e29b-41d4-a716-446655440002",
  "pgName": "Sunrise PG for Men",
  "pgDescription": "Fully furnished PG near Koramangala...",
  "address": "12, 4th Cross, Koramangala, Bangalore",
  "cityId": 1,
  "cityName": "Bangalore",
  "latitude": 12.9352,
  "longitude": 77.6245,
  "contactName": "Ramesh Kumar",
  "contactPhone": "+919876543210",
  "images": [
    {
      "mediaId": "660e8400-e29b-41d4-a716-446655440001",
      "url": "https://cdn.findmypg.com/...",
      "sortOrder": 0
    }
  ],
  "amenities": [
    { "amenityId": 1, "name": "WiFi" },
    { "amenityId": 2, "name": "AC" },
    { "amenityId": 4, "name": "Food Included" },
    { "amenityId": 3, "name": "Laundry" }
  ],
  "rooms": [
    {
      "roomId": "...",
      "roomType": "SINGLE",
      "totalRooms": 5,
      "availableRooms": 2,
      "monthlyRent": 12000
    }
  ],
  "createdAt": "2026-06-01T08:00:00Z",
  "updatedAt": "2026-06-20T14:00:00Z"
}
```

#### 8.5.5 GET `/v1/pgs/search`

**Auth**: Yes — JWT required

**Query Parameters**:

| Param | Type | Required | Description |
|---|---|---|---|
| `cityId` | integer | No | Exact match on `pg.city_id`; MUST exist in `cities` if supplied |
| `roomType` | enum | No | SINGLE, DOUBLE, TRIPLE |
| `minRent` | integer | No | Min monthly rent (INR) |
| `maxRent` | integer | No | Max monthly rent (INR) |
| `amenityIds` | string (comma-sep integers) | No | AND semantics: PG must have ALL listed amenity IDs |
| `availability` | enum | No | `AVAILABLE` (PG-level: any room type has `available_rooms > 0`), `FULL` (PG-level: **every** room type has `available_rooms = 0` — §11.3) |
| `page`, `size`, `sort` | — | No | Pagination; `size` max **20** per §4.5.2; `sort` whitelisted per §4.5.1 |

**Example**:

```
GET /v1/pgs/search?cityId=1&roomType=SINGLE&minRent=8000&maxRent=15000&amenityIds=1,2&availability=AVAILABLE&page=0&size=20
```

**Validation** (before query or cache lookup):
- Pagination bounds per §4.5 and §4.5.2 (`page`, `size`; `size` > 20 → `400 VALIDATION_ERROR`).
- If both `minRent` and `maxRent` are supplied and `minRent > maxRent` → `400 VALIDATION_ERROR` with `details` (e.g. `"minRent must be less than or equal to maxRent"`).
- Each of `minRent` / `maxRent`, if supplied, MUST be a non-negative integer.
- `cityId`, if supplied, MUST reference an active row in `cities`; each `amenityId` in `amenityIds` MUST reference an active row in `amenities`.
- `amenityIds`: max **10** IDs (same cap as PG create §8.3); reject duplicates; reject non-positive or non-integer values → `400 VALIDATION_ERROR`.

**Processing**: Run search query per §11.1 with supplied filter params; `totalElements` = `COUNT(*)` over `filtered_pgs` (§11.1.1).

**Response**: Same paginated envelope as `GET /v1/pgs` (including `thumbnailUrl` resolution — §8.5.3 processing steps; one Media batch call per page, max 20 IDs).

**Caching**: Cache search results in Redis keyed by hash of query params (`search:cache:{hash}`); TTL **5 minutes** from `SET` (fixed — hits do not refresh TTL). **V1 does not invalidate on PG create/update/delete or room PATCH** — stale results may persist for up to 5 minutes after an admin edit (§4.9, §11.5). **Redis unavailable → bypass cache, query PostgreSQL directly** (§4.9); do not return errors solely because cache is down.

---

## 9. Auth Service Routing & Inter-Service Communication

### 9.1 Auth Service as Single Entry Point

There is no separate API Gateway. Auth Service is the **only public HTTP service**.

| Function | Implementation |
|---|---|
| TLS termination | ACM certificate on ALB → Auth Service |
| JWT validation | Auth Service only — validates before proxying protected routes |
| Role enforcement | Auth Service checks `ADMIN`/`CUSTOMER` before proxying admin routes |
| Header stripping | Middleware removes client-supplied `X-User-Id`, `X-User-Role`, `X-Internal-Service-Key` |
| Header injection | Auth adds trusted identity headers on S2S proxy calls |
| Routing | Path-based proxy: `/v1/users/*` → User, `/v1/media/*` → Media, `/v1/pgs/*`, `/v1/cities`, `/v1/amenities` → PG |
| Rate limiting | Redis token bucket on Auth Service: 100 req/min per **trusted client IP**, 300 req/min per user (§12.7, §12.7.1). **Redis error → `503 SERVICE_UNAVAILABLE`** (fail-closed — §4.9); never fail-open |
| Client IP | Fastify `trustProxy` = `TRUST_PROXY_HOPS` (prod: `1` for ALB); all IP limits and CAPTCHA `remoteip` use `getClientIp(req)` — see §12.7.1 |
| CORS | Auth Service only |
| Request size limit | 10 MB (matches media upload) |
| Multipart passthrough | Auth proxies `multipart/form-data` to Media Service without buffering entire file in memory (stream via Fastify) |

### 9.2 Internal Service Network Isolation

| Service | Public Access | Internal DNS (ECS Cloud Map) |
|---|---|---|
| Auth Service | ✅ Yes (port 8080) | `auth.findmypg.local` |
| User Service | ❌ No | `users.findmypg.local:8082` |
| Media Service | ❌ No | `media.findmypg.local:8083` |
| PG Service | ❌ No | `pg.findmypg.local:8084` |

**Security group rules**:
- ALB → Auth Service: allow 8080
- **Deny all inbound to Auth Service from `0.0.0.0/0`** — clients MUST reach Auth only via ALB (required for safe per-IP rate limits — §12.7.1)
- Auth → User/Media/PG: allow on private subnet only
- **Deny all inbound** to User/Media/PG from `0.0.0.0/0`
- PG → Media: allow on private subnet (direct S2S for mediaId validation and link/unlink)
- User → Media: allow on private subnet (direct S2S for profile photo link/unlink)

### 9.3 Inter-Service Authentication

All internal requests MUST include:

```
X-Internal-Service-Key: <shared secret from AWS Secrets Manager>
```

| Caller | Callee | Headers |
|---|---|---|
| Auth Service | User, Media, PG | `X-Internal-Service-Key` + `X-User-Id` + `X-User-Role` (if authenticated) |
| Auth Service | User (signup stub) | — | **Removed** — client calls `POST /v1/users` after OTP |
| User Service | Media Service | `X-Internal-Service-Key` + `X-Request-Id` |
| PG Service | Media Service | `X-Internal-Service-Key` + `X-Request-Id` |

Internal endpoints (`/internal/v1/*`) accept only `X-Internal-Service-Key` — no user identity required. Includes Media Service batch lookup, link, and unlink.

**V1 acceptable**: shared static secret in env var `INTERNAL_SERVICE_KEY` (same value on Auth + all internal services).  
**V2 upgrade path**: mTLS between services or short-lived signed service tokens.

### 9.4 Resilience Patterns

| Pattern | Config | Applies To |
|---|---|---|
| Timeout | 3s connect, **10s read** | Auth → internal service proxy (JSON GET/POST) |
| Timeout | 3s connect, **120s read** | Auth → Media Service **multipart upload** proxy (`POST /v1/media/upload`) — must exceed client upload timeout on slow mobile networks |
| Retry | 2 retries, exponential backoff | Idempotent GETs only (Auth proxy) |
| Circuit breaker | 50% failure rate, 30s open | Auth → Media/PG proxy |
| Bulkhead | Separate Axios instance per downstream | Auth proxy module |
| Redis degradation | Per-feature fail-open/closed policy | §4.9 — OTP, rate limits, blacklist fail-closed; search cache bypass |

---

## 10. Database Design (Per Service)

### 10.1 Database Isolation

| Service | Database Name | App pool (Prisma / `pg`) | Prod connect via |
|---|---|---|---|
| Auth | `auth` | `connection_limit=10` per instance | RDS Proxy → RDS |
| User | `user` | `connection_limit=10` per instance | RDS Proxy → RDS |
| Media | `media` | `connection_limit=10` per instance | RDS Proxy → RDS |
| PG | `pg` | `connection_limit=20` per instance (heavier read load) | RDS Proxy → RDS |

Configure app pool size via Prisma datasource URL query param or `pg.Pool({ max: N })`.

**Production:** runtime `DATABASE_URL` MUST target the **RDS Proxy endpoint** for that service's database — not the RDS instance hostname. **Local/dev:** connect directly to Docker Postgres (no proxy).

**Migrations:** `prisma migrate deploy` and one-off admin SQL MUST use a **direct RDS endpoint** (`DATABASE_URL_DIRECT` in Secrets Manager). Do not run migrations through RDS Proxy.

#### 10.1.1 RDS Proxy & Connection Budget

V1 uses **AWS RDS Proxy** (one proxy per RDS instance) so horizontally scaled ECS tasks can open per-instance pools without exhausting RDS `max_connections`.

```
ECS task (Auth)  ──► RDS Proxy (auth)  ──► RDS (auth)
ECS task (User)  ──► RDS Proxy (user)  ──► RDS (user)
ECS task (Media) ──► RDS Proxy (media) ──► RDS (media)
ECS task (PG)    ──► RDS Proxy (pg)    ──► RDS (pg)
```

| Setting | Value |
|---|---|
| Proxies | 4 (one per service database) |
| Proxy auth | Secrets Manager — same secret as RDS credentials; ECS task IAM role granted `rds-db:connect` |
| TLS | Required (`sslmode=require` on `DATABASE_URL`) |
| `MaxConnectionsPercent` | **75%** of RDS `max_connections` (reserve 25% for direct migration/admin/monitoring) |
| `IdleClientTimeout` | 1800 s |
| Session pinning | Default (required for Prisma transactions) |

**Connection budget (prod — validate before first deploy):**

Assume RDS instance class with `max_connections = 200` (adjust when instance class is chosen).

| Database | Service | Pool / instance | Min instances | Max instances (autoscale) | Max app → proxy connections | Proxy → RDS cap (75%) |
|---|---|---|---|---|---|---|
| `auth` | Auth | 10 | 2 | 10 | 100 | 150 |
| `user` | User | 10 | 2 | 8 | 80 | 150 |
| `media` | Media | 10 | 2 | 8 | 80 | 150 |
| `pg` | PG | 20 | 2 | 12 | 240 | 150 |

Formulas (per database):

```
max_app_connections = max_instances × connection_limit
proxy_backend_cap   = floor(RDS_max_connections × MaxConnectionsPercent / 100)
```

**Rules:**

1. Set ECS autoscale **max instances** so `max_app_connections` stays within RDS Proxy client limits (Proxy supports far more clients than RDS has backend slots; the binding constraint is `proxy_backend_cap`).
2. Recompute the table whenever RDS instance class, pool size, or autoscale max changes.
3. Alert when RDS `DatabaseConnections` or Proxy `DatabaseConnectionsCurrentlySessionPinned` approaches `proxy_backend_cap` (§15.3).

**Example `DATABASE_URL` (runtime — Auth Service):**

```
postgresql://auth:<password>@findmypg-auth-proxy.proxy-abc123.ap-south-1.rds.amazonaws.com:5432/auth?sslmode=require&connection_limit=10
```

**Example `DATABASE_URL_DIRECT` (migrations only):**

```
postgresql://auth:<password>@findmypg-auth.abc123.ap-south-1.rds.amazonaws.com:5432/auth?sslmode=require
```

**Auth database tables** (`auth`): `user_auth` (identity, role), `refresh_sessions` (per-device refresh tokens, SHA-256 lookup), and `admin_audit_log` (central admin action trail — §5.7). See §5.3 for full schema.

**User database tables** (`user`): `users`. See §6.2 for full schema.

**PG database tables** (`pg`): `cities`, `amenities` (reference data), `pg`, `pg_rooms`, `pg_amenities`, `pg_media`, `pg_idempotency_keys`. See §8.2 for full schema.

**Media database tables** (`media`): `media`, `media_idempotency_keys`. See §7.3 for full schema.

### 10.2 Migration Strategy

- **Prisma Migrate** per service (`prisma migrate deploy` in prod)
- Each service owns `prisma/schema.prisma` + `prisma/migrations/`
- Dev: `prisma migrate dev` on schema change
- Raw SQL migrations (indexes, triggers) added as Prisma migration SQL files
- Naming: Prisma auto-timestamped folders, e.g. `20260622103000_add_pg_indexes/`

#### V1 prod deploy policy (maintenance window)

V1 uses a **maintenance-window deploy** for any release that includes a schema change. This avoids old and new pods sharing an incompatible schema during a rolling deploy (accepted at V1 scale — see §13.2 planned maintenance).

**Releases with schema changes** (one or more services have new migrations):

1. **Drain traffic** — scale all service instances to 0, or route ALB to a maintenance response
2. **Migrate** — run `prisma migrate deploy` for each affected service using **`DATABASE_URL_DIRECT`** (direct RDS, not RDS Proxy — K8s Job or CI step)
3. **Deploy** — roll out new container images for affected services
4. **Verify** — smoke test `/health/ready` and one critical flow (login, PG list)
5. **Restore traffic** — scale instances back up

Target downtime: **≤ 5 minutes** per schema-changing release. Prefer the §13.2 window (Sunday 02:00–04:00 IST, 48h notice) when practical.

**Releases without schema changes** — normal rolling deploy (no drain required).

Pause cron/background jobs during the maintenance window so they do not hit a half-updated system.

#### V2 (deferred): zero-downtime expand/contract

Rolling deploys **with** simultaneous schema changes require expand/contract discipline (add nullable → backfill → enforce → remove old; no breaking renames/drops in the same release as dependent code). Deferred to V2 — see §19.

### 10.3 Backup & Recovery

| Policy | Value |
|---|---|
| Backup frequency | Daily full + continuous WAL archiving |
| Retention | 30 days |
| RPO | ≤ 1 hour |
| RTO | ≤ 4 hours |
| Test restore | Monthly automated drill |

### 10.4 Read Replicas (V1 Optional)

PG Service MAY use a read replica for `GET /pgs` and `GET /pgs/search` if load exceeds 500 RPS sustained.

---

## 11. Search & Filtering Engine

### 11.1 V1 Implementation: PostgreSQL Query Builder

For V1 scale (estimated < 10,000 PG listings), PostgreSQL with proper indexes is sufficient. Search/list endpoints MAY cache responses in Redis (§8.5.5, §11.5); when Redis is down, queries run against PostgreSQL only (§4.9). **V1 cache policy:** TTL-only — no invalidation on listing writes; up to 5 minutes staleness after admin edits.

`GET /v1/pgs` and `GET /v1/pgs/search` share the **same query engine**. For browse, all filter params are `NULL`; for search, apply the supplied filters. Do **not** use `SELECT DISTINCT p.*` joined to `pg_rooms` — that produces wrong `availability`, `startingRent`, and `totalElements` counts.

#### Query pattern (CTE → filter → count → page)

**Step 1 — per-PG aggregates** (`pg_agg`): one row per active PG that has at least one room. Compute:

| Column | Rule |
|---|---|
| `starting_rent` | `MIN(r.monthly_rent)` over **all** `pg_rooms` for the PG — used for card display and `startingRent,*` sort. **Never** recompute from filter-matched room rows only. |
| `has_availability` | `BOOL_OR(r.available_rooms > 0)` — PG-level availability flag |

**Step 2 — eligibility** (`filtered_pgs`): filter `pg_agg` rows using `EXISTS` subqueries where a filter applies to individual room rows; use `has_availability` for `availability` (PG-level — §11.3).

**Step 3 — pagination**: `totalElements` = `COUNT(*)` over `filtered_pgs`; `totalPages` = `ceil(totalElements / size)`; page query selects from `filtered_pgs` with `ORDER BY` from `resolveSortClause()` (§4.5.1) and `LIMIT` / `OFFSET`.

```sql
-- Step 1: per-PG aggregates (all room types)
WITH pg_agg AS (
  SELECT
    p.pg_id,
    p.pg_name,
    p.city_id,
    p.address,
    p.created_at,
    MIN(r.monthly_rent) AS starting_rent,
    BOOL_OR(r.available_rooms > 0) AS has_availability
  FROM pg p
  INNER JOIN pg_rooms r ON r.pg_id = p.pg_id
  WHERE p.is_active = TRUE
    AND (:cityId IS NULL OR p.city_id = :cityId)
  GROUP BY p.pg_id, p.pg_name, p.city_id, p.address, p.created_at
),

-- Step 2: apply filters (room-level via EXISTS; availability at PG level)
filtered_pgs AS (
  SELECT pa.pg_id, pa.pg_name, pa.city_id, pa.address, pa.created_at, pa.starting_rent, pa.has_availability
  FROM pg_agg pa
  WHERE
    -- Rent range: at least one room type in range (when either bound supplied)
    (
      (:minRent IS NULL AND :maxRent IS NULL)
      OR EXISTS (
        SELECT 1 FROM pg_rooms r
        WHERE r.pg_id = pa.pg_id
          AND (:minRent IS NULL OR r.monthly_rent >= :minRent)
          AND (:maxRent IS NULL OR r.monthly_rent <= :maxRent)
      )
    )
    -- Room type: PG offers at least one room of that type
    AND (
      :roomType IS NULL
      OR EXISTS (
        SELECT 1 FROM pg_rooms r
        WHERE r.pg_id = pa.pg_id AND r.room_type = :roomType::room_type
      )
    )
    -- Availability: PG-level (NOT per joined room row)
    AND (
      :availability IS NULL
      OR (:availability = 'AVAILABLE' AND pa.has_availability = TRUE)
      OR (:availability = 'FULL' AND pa.has_availability = FALSE)
    )
    -- Amenities AND: PG has ALL listed amenity IDs
    AND (
      :amenityCount = 0
      OR (
        SELECT COUNT(DISTINCT pa2.amenity_id)
        FROM pg_amenities pa2
        WHERE pa2.pg_id = pa.pg_id
          AND pa2.amenity_id = ANY(:amenityIds)
      ) = :amenityCount
    )
)

-- Step 3a: totalElements (separate query or CTE — MUST count filtered_pgs rows, not joined room rows)
SELECT COUNT(*)::bigint AS total_elements FROM filtered_pgs;

-- Step 3b: paginated page
SELECT fp.pg_id, fp.pg_name, fp.city_id, fp.address, fp.created_at, fp.starting_rent, fp.has_availability
FROM filtered_pgs fp
-- ORDER BY fragment from resolveSortClause(sort, PG_LIST_SORT, 'createdAt,desc') — §4.5.1
-- Allowed: fp.created_at ASC|DESC | fp.starting_rent ASC|DESC NULLS LAST (never interpolate raw ?sort=)
ORDER BY <whitelisted_fragment>
LIMIT :size OFFSET :offset;
```

**Response mapping**:
- `startingRent` ← `fp.starting_rent` (integer rupees; cast/truncate from `DECIMAL`)
- `hasAvailability` ← `fp.has_availability`
- Join `cities` for `cityName`; load amenities for card display per existing list response shape (§8.5.3)

**Anti-patterns (do not implement)**:
- `SELECT DISTINCT p.*` with `JOIN pg_rooms` — duplicates PGs and breaks counts
- `availability = 'FULL' AND r.available_rooms = 0` on joined rows — matches PGs that have **any** full room type while others are still available
- `MIN(r.monthly_rent)` inside a `WHERE` clause that also filters `r.monthly_rent` — understates `startingRent` on filtered searches

#### 11.1.1 Pagination count (`totalElements` / `totalPages`)

`totalElements` MUST equal the number of rows in `filtered_pgs` **after** all filters, **before** `LIMIT` / `OFFSET`.

```sql
-- Correct
SELECT COUNT(*) FROM filtered_pgs;

-- Wrong — counts joined room rows, not distinct PGs
SELECT COUNT(*) FROM pg p JOIN pg_rooms r ON ... WHERE ...;
```

Compute `totalPages = CEIL(totalElements / size)` (integer division with ceiling). Echo requested `page` and `size` in the response envelope (§4.5).

### 11.2 V2 Migration Path

When listings exceed ~50,000 or search latency p95 > 200ms:

- Introduce **Elasticsearch/OpenSearch** index synced via CDC or event bus
- Keep PostgreSQL as source of truth

### 11.3 Filter Semantics

| Filter | Semantics | Example |
|---|---|---|
| City | Exact match on `city_id` | `cityId=1` |
| Room Type | PG offers **at least one** room of that type (`EXISTS` on `pg_rooms`) | `roomType=SINGLE` |
| Rent Range | **At least one** room type has `monthly_rent` within range; if both bounds supplied, `minRent ≤ maxRent` (else `400 VALIDATION_ERROR`). Card `startingRent` is still `MIN(rent)` over **all** room types (§11.1). | `minRent=8000&maxRent=15000` |
| Amenities | PG has **ALL** specified amenities (AND) | `amenityIds=1,2` |
| Availability | Evaluated at **PG level** via `BOOL_OR(available_rooms > 0)` (§11.1): | |
| | `AVAILABLE` — `has_availability = TRUE` (any room type has `available_rooms > 0`) | `availability=AVAILABLE` |
| | `FULL` — `has_availability = FALSE` (**every** room type has `available_rooms = 0`; a PG with one full type and another available does **not** match) | `availability=FULL` |
| | *(omitted)* — no availability filter | |

### 11.4 Sort (Whitelisted)

All PG list and search endpoints use §4.5.1 `PG_LIST_SORT`:

| Client `sort` | Behavior |
|---|---|
| *(omitted)* | `createdAt,desc` — newest listings first |
| `createdAt,asc` | Oldest first |
| `startingRent,asc` | Lowest minimum room rent first (`MIN(monthly_rent)` over **all** room types — §11.1) |
| `startingRent,desc` | Highest minimum room rent first |

Invalid or unknown `sort` → `400 VALIDATION_ERROR`.

**V2**: distance-based sort (requires maps/geospatial index); add new whitelist entries when shipped — never accept free-form sort strings.

### 11.5 Search Result Cache

| Aspect | V1 | V2 (planned) |
|---|---|---|
| **Redis key** | `search:cache:{hash}` where `{hash}` = stable hash of normalized query params (pagination, filters, sort) | Same, prefixed with version: `search:cache:v{version}:{hash}` |
| **TTL** | **5 minutes** from `SET`; **not** extended on cache hit | Same TTL; old version keys age out naturally |
| **Invalidation** | **None** on PG create/update/delete or `PATCH .../rooms` | **`INCR search:cache:version`** on any PG listing write; new reads use new version; prior keys ignored |
| **Staleness** | Search/list may show pre-edit data for **≤ 5 min** after admin change | Near-immediate consistency after admin write (within one version bump) |
| **Redis down** | Bypass cache; query PostgreSQL (§4.9) | Same |

**V1 rationale:** Hashed cache keys cannot be targeted for `DEL` without a key-tracking strategy. TTL-only avoids incorrect or blind full-cache flushes while keeping implementation simple at V1 scale.

**Ops / product:** Admin UI or runbook SHOULD state that browse/search updates may take up to 5 minutes to appear. `GET /v1/pgs/{pgId}` is **not** cached in V1 — detail reflects DB immediately after write.

---

## 12. Security Requirements

### 12.1 Authentication Security

| Requirement | Implementation |
|---|---|
| JWT expiry | 15 minutes |
| Refresh token expiry | 30 days (per `refresh_sessions` row) |
| Refresh token storage | SHA-256 hash (hex) in `refresh_sessions.token_hash`; plaintext never stored |
| Refresh token lookup | Indexed O(1) by `token_hash`; no full-table scan |
| Multi-device sessions | One `refresh_sessions` row per login; concurrent devices supported |
| OTP storage | HMAC-SHA256 hash (hex) in Redis keyed by `OTP_HMAC_SECRET`; plaintext never stored |
| OTP verify | `crypto.timingSafeEqual` on hex digests — never short-circuit string compare |
| Refresh token rotation | New session row on every refresh; previous row revoked in same transaction |
| Refresh token reuse detection | Replay of an already-revoked `token_hash` revokes **all** active sessions for that `user_id`; returns `401 TOKEN_REUSE_DETECTED` (§5.4.3 step 7) |
| JWT `role` claim source | `user_auth.role` at OTP verify/login issuance; **re-read from `user_auth` on every refresh** — never copied from a prior access token (§5.4.3 steps 3, 5) |
| Algorithm | HS256; `JWT_SECRET` stored **only** on Auth Service |
| JWT validation | **Auth Service only** — single checkpoint |
| Logout | Revoke **all** active `refresh_sessions` for user; client sends **phone number**, not refresh token |
| Per-device logout | `DELETE /v1/auth/sessions/{sessionId}` revokes one session row |
| Refresh token transport | Used **only** on `POST /v1/auth/refresh` — never on logout or other endpoints |
| Client identity headers | **Forbidden** — Auth strips `X-User-Id`, `X-User-Role` on ingress |
| Account enumeration | `otp/send` returns identical `200` for SIGNUP and LOGIN whether the phone is registered or not; no SMS when there is nothing to do. `409 PHONE_ALREADY_REGISTERED` only on SIGNUP `otp/verify` after valid OTP |
| CAPTCHA on OTP send | Every `otp/send` requires valid `captchaToken` verified server-side before SMS; `CAPTCHA_PROVIDER=mock` for local dev only |
| SMS abuse / toll fraud | Per-phone + per-**trusted**-IP rate limits (`getClientIp` — §12.7.1); CAPTCHA gate; global hourly/daily SMS caps with `503 SMS_TEMPORARILY_UNAVAILABLE`; provider billing cap + alerts (§5.2.4, §15.3) |
| Client IP behind ALB | Auth inbound **only** from ALB SG; Fastify `trustProxy: TRUST_PROXY_HOPS` (prod `1`); per-IP limits and CAPTCHA `remoteip` use `getClientIp(req)` — never raw `X-Forwarded-For` first hop (§12.7.1) |
| Redis outage | Per-feature fail-closed/fail-open policy (§4.9): OTP, rate limits, SMS caps, JWT blacklist → `503`; never fail-open on abuse controls |
| Access token revocation | `jti` required; Redis blacklist checked on every protected route; logout blacklists `jti` before revoking refresh sessions |
| Search cache staleness | **V1 accepted behavior.** List/search Redis cache uses TTL-only (5 min); no invalidation on admin PG writes. Browse/search may lag edits by up to 5 minutes; detail (`GET /v1/pgs/{pgId}`) is uncached. **V2**: version-namespace invalidation — see §11.5, §19. **V1 mitigations**: document in admin/ops runbook; acceptable at V1 scale and edit frequency. |
| Phone number recycling | **V1 accepted risk.** A new subscriber who receives a recycled Indian mobile number can `LOGIN` with OTP to the prior owner's account. **V2**: stale-account step-up, recovery email, self-service number release — see §19. **V1 mitigations**: document in privacy policy; manual admin phone update via support. |
| Account / data deletion (DPDP) | **V1 (moved up from V2, 2026-12-13; required by Google Play and the App Store).** `DELETE /v1/users/me` is handled by the Auth Service: User Service deletes the profile and unlinks the photo (`DELETE /internal/v1/users/me`), then Auth deletes `user_auth` (cascading `refresh_sessions`), blacklists the caller's `jti` and sets `auth:deleted-user:{userId}` for `ACCESS_TOKEN_TTL_SEC` so every outstanding access token is rejected. Admins get `403 ADMIN_ACCOUNT_DELETION_FORBIDDEN` (audit-log FK). Media orphan cleanup removes the photo object within 24h. |
| Access-token revocation latency | **V1 accepted risk.** `logout` (§5.4.4) revokes all `refresh_sessions` but blacklists only the presented access token's `jti`; per-device revoke (§5.4.6) blacklists none. Other devices' access tokens remain valid until expiry (≤ 15 min). **V2**: per-session `jti` or a `token_version` revocation epoch on `user_auth` checked on every protected route — see §19. **V1 mitigations**: short access-token TTL (15 min); refresh sessions revoked immediately; document the ≤ 15-min window in the security runbook. |
| Private media exposure | **V1 accepted risk.** Media objects (incl. profile photos) are served via public CloudFront/S3; §7.5.2 protects only the metadata read, not the bytes. A leaked `url` is fetchable without a JWT until orphan cleanup + CDN cache expiry. **V2**: signed URLs / signed cookies + public (PG images) vs private (profile photos) bucket split — see §19. **V1 mitigations**: blocked public ACLs + CloudFront OAC; unguessable UUID object keys; never embed profile-photo URLs in unauthenticated contexts. |

### 12.2 Authorization

- Role-based access control (RBAC) with two roles: `ADMIN`, `CUSTOMER`
- **Auth Service** enforces role checks before proxying admin routes → `403` returned to client
- **Internal services** enforce `@Roles('ADMIN')` via `RolesGuard` reading `X-User-Role` header
- Admin routes prefixed with `/v1/admin/`
- CUSTOMER cannot access admin endpoints → `403 Forbidden`
- Internal services reject any request without valid `X-Internal-Service-Key` → `401 Unauthorized`
- **`GET /v1/media/{mediaId}`**: Media Service enforces owner-only reads for `CUSTOMER`; `ADMIN` may read any; PG images are not enumerable via this route (§7.5.2)
- **`admin_audit_log` mandatory in V1**: Auth Service writes one row per successful admin mutation (§5.7.2); bootstrap and seed promotions logged via §5.7.1

### 12.3 Input Validation

- `class-validator` decorators on all DTOs; global `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })`
- Phone number validation via custom `@IsIndianPhone()` decorator: exactly `^[6-9]\d{9}$` on all client-supplied phone fields (§4.3); server prepends `+91` for storage — no normalization of `+91` / `0`-prefix / spaced variants
- SQL injection prevention via Prisma parameterized queries for **values** (`WHERE`, `LIMIT`, `OFFSET`) — never raw string interpolation of user input
- **`sort` / ORDER BY**: column names and directions are not parameterizable; MUST use §4.5.1 whitelist + `resolveSortClause()` before any `ORDER BY` or Prisma `orderBy` (reject unknown sorts with `VALIDATION_ERROR`)
- XSS: JSON API only; frontend responsible for output encoding
- Env vars validated at startup via Zod schema in `@nestjs/config`

### 12.4 File Upload Security

- MIME type validation via magic bytes (`file-type` package)
- Max file size 10 MB enforced at Auth Service proxy and Media Service
- S3 bucket: block public ACLs; CloudFront OAC for reads
- No executable file types allowed

### 12.5 Transport Security

- TLS 1.2+ only
- HSTS header enabled
- Secure, HttpOnly, SameSite=Strict cookies if using cookie-based refresh tokens

### 12.6 Secrets Management

- AWS Secrets Manager or Parameter Store for:
  - `JWT_SECRET` (Auth Service only — ≥ 32 bytes, random)
  - `OTP_HMAC_SECRET` (Auth Service only — ≥ 32 bytes, random)
  - `INTERNAL_SERVICE_KEY` (Auth + all internal services)
  - SMS provider credentials (`GUPSHUP_API_KEY`, etc. — see §5.2.4)
  - CAPTCHA secrets (`TURNSTILE_SECRET_KEY`, `RECAPTCHA_SECRET_KEY`)
  - Database credentials (RDS master user — used by RDS Proxy and `DATABASE_URL_DIRECT`)
  - `DATABASE_URL` per service (RDS Proxy endpoint + `connection_limit`; injected at deploy)
  - `DATABASE_URL_DIRECT` per service (direct RDS hostname — migrations/ops only)
  - S3 IAM keys (prefer IAM roles on ECS tasks)
  - `TRUST_PROXY_HOPS` (Auth Service only — `1` in production behind ALB; `0` local dev)
  - `TRUSTED_PROXY_CIDRS` (optional — comma-separated ALB subnet CIDRs for stricter `trustProxy` function)

### 12.7 Rate Limiting

All rate limits are enforced via Redis counters on Auth Service (and PG Service for search cache only). **Redis unreachable → fail-closed → `503 SERVICE_UNAVAILABLE`** on Auth rate-limited routes (§4.9). Do **not** fail-open (allow unlimited requests).

Per-IP limits MUST key on the **trusted client IP** from §12.7.1 — not `req.socket.remoteAddress` (ALB) and not the leftmost `X-Forwarded-For` value (client-spoofable).

| Endpoint | Limit |
|---|---|
| `/auth/otp/send` | 3 req/15 min per phone; **10 req/min and 30 req/day per trusted client IP**; CAPTCHA required; global SMS caps (§5.2.4) |
| `/auth/otp/verify` | 10 req/min per phone |
| `/media/upload` | 20 req/hour per user |
| General API | 100 req/min per trusted client IP / 300 per user |
| `GET /health/*` | **Excluded** from IP rate limits (ALB health probes) |

**Redis key pattern (examples)**:

| Scope | Key pattern |
|---|---|
| OTP send (per minute) | `ratelimit:otp-send:ip:{ip}:min` |
| OTP send (per day) | `ratelimit:otp-send:ip:{ip}:day` |
| General API (per minute) | `ratelimit:api:ip:{ip}:min` |

`{ip}` = normalized output of `getClientIp(req)` (IPv4 or IPv6 string).

#### 12.7.1 Client IP Behind ALB (Rate Limits)

In production, clients reach Auth Service through an **AWS Application Load Balancer (ALB)**. `req.socket.remoteAddress` is the ALB — not the end user. ALB appends the real client IP to `X-Forwarded-For` but does **not** replace client-supplied values, so `headers['x-forwarded-for'].split(',')[0]` is **forbidden** (attacker rotates fake leftmost IPs → limits never trigger).

**Failure modes without this section**:

| Symptom | Cause |
|---|---|
| One abusive user throttles everyone | All requests share the ALB IP in `remoteAddress` |
| SMS/OTP limits never fire | Attacker sends a new fake `X-Forwarded-For` per request |

**Requirements**:

1. **Network**: Auth Service ECS tasks accept inbound **only** from the ALB security group on port 8080 — no `0.0.0.0/0` on Auth (§9.2).
2. **Fastify `trustProxy`**: Set via `TRUST_PROXY_HOPS` env var. Production (ALB → Auth, single hop): **`1`**. Local dev (no ALB): **`0`**.
3. **Optional hardening**: `TRUSTED_PROXY_CIDRS` — comma-separated VPC CIDRs of ALB subnets; pass as a `trustProxy` function so only TCP peers in those ranges are trusted.
4. **Single helper**: All IP-based rate limits, CAPTCHA `remoteip`, and IP fields in access logs MUST use `getClientIp(req)` (§5.5) — implemented in `auth/src/common/client-ip.ts`.
5. **Header stripping**: `StripIdentityHeadersMiddleware` removes client-supplied `X-Real-IP`, `True-Client-IP`, `CF-Connecting-IP`. Do **not** delete `X-Forwarded-For` — Fastify needs the ALB-appended chain when `trustProxy` is enabled.
6. **Health probes**: `GET /health/live` and `GET /health/ready` are excluded from per-IP rate limits.
7. **Redis-down**: Unchanged — fail-closed `503` (§4.9).

| Environment | `TRUST_PROXY_HOPS` | Client IP source |
|---|---|---|
| Production (ALB → Auth) | `1` | Fastify `req.ip` after `trustProxy` (= ALB-appended client IP) |
| Local dev (direct to `:8080`) | `0` | `req.socket.remoteAddress` (typically `127.0.0.1`; all local requests share one IP bucket — acceptable) |

**Anti-patterns (forbidden in Auth Service)**:

- `req.headers['x-forwarded-for']?.split(',')[0]`
- `trustProxy: true` without an explicit hop count (over-trusts long proxy chains)
- Public inbound on Auth bypassing ALB
- Reading `X-Real-IP` / `True-Client-IP` for rate limits

**ALB behavior** (no extra ALB attributes required): ALB terminates TLS and sets `X-Forwarded-For` (client appended), `X-Forwarded-Proto`, `X-Forwarded-Port` on requests to targets.

### 12.8 PII Handling

| Data | Classification | Handling |
|---|---|---|
| Phone numbers | PII | Encrypted at rest (RDS encryption); masked in logs. **V2**: recycling protections (§19). |
| Contact phone (PG owner) | PII | **V1**: returned on `GET /v1/pgs/{pgId}` to any authenticated user (login + general rate limits only). **V2**: click-to-reveal endpoint, per-user reveal quotas, `contact_reveal_log` audit (§19). Never log phone values in access or application logs. |
| Full name, age | PII | Access controlled to profile owner + admin |
| User account data | PII | **V1**: retained until the user deletes their account via `DELETE /v1/users/me` (Auth, User, Media), or manual admin deletion. |

### 12.9 Fraud & Abuse (Admin)

- Admin can soft-delete (`is_active = false`) fraudulent PG listings
- **Mandatory** central audit trail: `admin_audit_log` in `auth`, owned and written by Auth Service (§5.3, §5.7)
- Every admin mutation proxied through Auth (`POST`/`PUT`/`DELETE`/`PATCH` on `/v1/admin/*`) MUST produce an audit row on downstream **2xx**
- First admin created via bootstrap script (§5.7.1); staging admins via seed with matching `SEED_ADMIN` audit rows (§16.3)
- Audit rows are append-only; queryable by `admin_id`, `entity_type` + `entity_id`, or `created_at` for fraud investigations

---

## 13. Non-Functional Requirements

### 13.1 Performance

| Metric | Target (V1) |
|---|---|
| API response p50 | < 100 ms (excluding upload) |
| API response p95 | < 300 ms |
| API response p99 | < 500 ms |
| Search p95 | < 400 ms |
| Media upload (10 MB) | < 5 s on 4G |
| Concurrent users | 1,000 simultaneous |
| PG listing count | Up to 10,000 |

### 13.2 Availability

| Metric | Target |
|---|---|
| Uptime | 99.5% monthly (excl. planned maintenance) |
| Planned maintenance window | Sunday 02:00–04:00 IST, notified 48h prior |

### 13.3 Scalability

- Each service horizontally scalable (min 2 instances in prod); **max instances bounded by §10.1.1 connection budget**
- Node.js is single-threaded per process — scale **horizontally** (more instances) rather than relying on multi-threading
- PG Service: scale on event loop lag > 100ms, CPU > 70%, or RPS > 200 per instance (autoscale max **12** instances — §10.1.1)
- Stateless design enables auto-scaling; no in-memory session state
- Database connections multiplexed through **RDS Proxy** — do not point runtime pools at RDS directly
- CPU-heavy work (image resizing, future ML) MUST be offloaded to worker threads or a separate service

### 13.4 Compatibility

- API: JSON over HTTPS
- Mobile web: responsive down to 360px viewport width
- Browsers: last 2 versions of Chrome, Safari, Firefox, Edge

---

## 14. Infrastructure & Deployment

### 14.1 Environment Strategy

| Environment | Purpose | Data |
|---|---|---|
| `dev` | Local / shared dev | Synthetic seed data |
| `staging` | Pre-prod integration | Anonymized prod subset |
| `prod` | Live users | Real data |

### 14.2 AWS Architecture (Recommended)

```
Route 53 → CloudFront (static + media CDN)
              │
              ▼
         ALB (HTTPS)
              │
              ▼
         ECS: Auth Service  ← ONLY public-facing backend
              │
    ┌─────────┼─────────┬─────────┐
    │ (private VPC)     │         │
    ▼         ▼         ▼         ▼
  ECS       ECS       ECS    RDS Proxy (auth)
  User      Media     PG          │
  (8082)    (8083)    (8084)      ▼
    │         │         │       RDS (auth)
    ▼         ▼         ▼
 RDS       RDS       RDS
 Proxy     Proxy     Proxy
    │         │         │
    ▼         ▼         ▼
  RDS       RDS       RDS
 (user)    (media)     (pg)
    │         │         │
    └─────────┴─────────┴──► ElastiCache Redis
                              │
                            S3 Bucket
```

**RDS Proxy:** one proxy per RDS instance (§10.1.1). ECS tasks connect to proxy endpoints at runtime; `prisma migrate deploy` uses direct RDS hostnames during maintenance-window deploys (§10.2).

### 14.3 Docker Configuration

Each service is **self-contained**: its Dockerfile's build context is the service folder only (no `packages/`, no workspace `--filter`). Each service has its own `package.json` and lockfile, so it builds and deploys independently of the rest of the monorepo. Example (`backend/auth/Dockerfile`):

```dockerfile
# Stage 1: build
FROM node:20-alpine AS build
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@9 --activate
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm exec prisma generate
RUN pnpm build

# Stage 2: runtime
FROM node:20-alpine
WORKDIR /app
RUN addgroup -S app && adduser -S app -G app
COPY --from=build /app/dist ./dist
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/prisma ./prisma
USER app
EXPOSE 8080
CMD ["node", "dist/main.js"]
```

Repeat per service, adjusting the exposed port (8080 for Auth, 8082–8084 for internal). Use `dumb-init` or Node `--enable-source-maps` as needed. Keep image size minimal with `pnpm prune --prod` (or a separate `pnpm install --prod` stage) where possible. Because the build context is a single service folder, `docker build backend/auth` works without any other service present — the same Dockerfile works after the service is extracted to its own repo.

### 14.4 CI/CD Pipeline (Per Service)

```
Push to main
    │
    ▼
pnpm install --frozen-lockfile
    │
    ▼
Lint (ESLint) + Type check (tsc --noEmit)
    │
    ▼
Unit Tests + Integration Tests (pnpm turbo test)
    │
    ▼
Prisma migrate deploy (staging only — automatic; uses DATABASE_URL_DIRECT)
    │
    ▼
SAST (SonarQube) + Dependency scan (npm audit, Snyk/Trivy)
    │
    ▼
Build Docker image → push to ECR
    │
    ▼
Deploy to staging → smoke tests (Supertest / Newman)
    │
    ▼
Manual approval → deploy to prod
    │
    ▼
Prod schema change? → maintenance window (§10.2): drain → migrate deploy → deploy → verify → restore
    │                (no schema change → normal rolling deploy)
    ▼
Post-deploy health check (/health/ready) + rollback on failure
```

### 14.5 Health Checks

Each service exposes via `@nestjs/terminus`:

- `GET /health` → `200` with `{ "status": "ok" }`
- `GET /health/ready` → PostgreSQL required for all services; **Redis ping required for Auth Service only**; S3 head for Media Service. PG Service: PostgreSQL required, Redis optional (search cache bypass — §4.9)
- `GET /health/live` → process alive (always `200` if Node event loop is running)

Example Terminus setup:

```typescript
@Controller('health')
export class HealthController {
  constructor(private health: HealthCheckService, private db: PrismaHealthIndicator) {}

  @Get('ready')
  @HealthCheck()
  readiness() {
    return this.health.check([() => this.db.pingCheck('database')]);
  }

  @Get('live')
  liveness() {
    return { status: 'ok' };
  }
}
```

ECS/K8s probes: `livenessProbe → /health/live`, `readinessProbe → /health/ready`.

---

## 15. Observability & Operations

### 15.1 Metrics (Prometheus)

| Metric | Type | Labels |
|---|---|---|
| `http_request_duration_seconds` | Histogram | `method`, `route`, `status` |
| `nodejs_heap_size_used_bytes` | Gauge | `service` |
| `nodejs_eventloop_lag_seconds` | Gauge | `service` |
| `prisma_pool_connections_active` | Gauge | `service` |
| `cache_hit_ratio` | Gauge | `cache_name` |
| `s3_upload_duration_seconds` | Histogram | `media_type` |
| `otp_send_total` | Counter | `intent`, `sms_sent` (`true`/`false`) |
| `captcha_verify_total` | Counter | `result` (`success`/`failed`) |
| `sms_global_budget_blocked_total` | Counter | — |
| `redis_operation_errors_total` | Counter | `feature`, `operation` |
| `redis_cache_bypass_total` | Counter | `service` (PG search cache bypass — §4.9) |
| `admin_audit_write_failures_total` | Counter | `action` (§5.7.2 — audit insert failed after downstream success) |
| `admin_audit_writes_total` | Counter | `action` |
| `refresh_token_reuse_detected_total` | Counter | — (§5.4.3 step 7 — revoked token replay; all user sessions revoked) |
| `pg_list_thumbnail_missing_total` | Counter | — (§8.5.3 — first-image `media_id` absent from batch on list/search; item omitted, list still `200`) |
| `pg_detail_media_missing_total` | Counter | — (§8.5.4 — linked `media_id` absent from batch on detail; image omitted, detail still `200`) |

Expose metrics at `GET /metrics` via `prom-client` default registry. Instrument with a NestJS interceptor or `@opentelemetry/instrumentation-http`.

### 15.2 Dashboards (Grafana)

1. **Service Overview**: RPS, error rate, latency per service
2. **Auth Dashboard**: OTP send/verify rate, CAPTCHA failure rate, global SMS cap hits, refresh rate, `refresh_token_reuse_detected_total`, 401/403 counts, SMS provider errors
3. **PG Dashboard**: search QPS, cache hit rate, listing count
4. **Infrastructure**: CPU, memory, DB connections, Redis memory

### 15.3 Alerting

| Alert | Condition | Severity |
|---|---|---|
| High error rate | 5xx > 1% for 5 min | P1 |
| High latency | p95 > 1s for 10 min | P2 |
| Auth service down | health check fail 2 min | P1 |
| DB connection exhaustion | app pool > 90% for 5 min **or** RDS `DatabaseConnections` > 85% of §10.1.1 budget | P1 |
| RDS Proxy borrow timeout | Proxy `DatabaseConnectionsBorrowTimeout` > 0 for 2 min | P1 |
| Disk space | RDS storage > 80% | P2 |
| SMS send spike | `otp_send_total` > 2× 7-day hourly average for 5 min | P1 |
| Global SMS cap | `sms_global_budget_blocked_total` > 0 | P1 |
| Redis errors | `redis_operation_errors_total` > 0 for 2 min | P1 |
| Admin audit write failures | `admin_audit_write_failures_total` > 0 for 5 min | P2 |

### 15.4 Logging (ELK)

Structured JSON log format:

```json
{
  "timestamp": "2026-06-22T10:30:00.123Z",
  "level": "INFO",
  "service": "pg",
  "traceId": "abc123",
  "requestId": "def456",
  "userId": "550e8400-e29b-41d4-a716-446655440000",
  "method": "GET",
  "path": "/v1/pgs/search",
  "status": 200,
  "durationMs": 45,
  "message": "Search completed"
}
```

**Never log**: refresh tokens, access tokens, full phone numbers (mask: `+91****3210`).

### 15.5 SLI/SLO

| SLI | SLO |
|---|---|
| Availability | 99.5% |
| Search latency p95 | < 400 ms |
| Error rate | < 0.5% |

---

## 16. Testing Strategy

### 16.1 Test Pyramid

| Layer | Scope | Tools | Coverage Target |
|---|---|---|---|
| Unit | Service logic, validators, guards | Jest, `@nestjs/testing` | ≥ 80% line coverage |
| Integration | DB, Redis, S3 | Jest + `@testcontainers/postgresql`, `testcontainers` (Redis), LocalStack (S3) | Critical paths |
| Contract | API schema compliance | Pact or `@pact-foundation/pact` | All public endpoints |
| E2E | Full user journeys | Supertest (in-process) or Postman/Newman | V1 journeys (Section 18) |
| Load | Search, browse under load | k6 | 1,000 concurrent users |
| Security | OWASP Top 10 | OWASP ZAP, `npm audit`, Snyk/Trivy | Pre-release gate |

Run tests in CI: `pnpm turbo test` across all services. Use `jest --coverage` with threshold enforced in CI.

### 16.2 Critical Test Cases

**Auth Service**:
- OTP send with valid/invalid phone; reject `+91…`, `0`-prefix, and spaced variants → `400 INVALID_PHONE_NUMBER` (§4.3)
- `getClientIp(req)` returns ALB-appended IP when `X-Forwarded-For` contains spoofed leftmost value and `TRUST_PROXY_HOPS=1` (§12.7.1)
- OTP send IP rate limit (10/min, 30/day) keys on trusted client IP — rotating fake `X-Forwarded-For` leftmost values does not bypass limit
- CAPTCHA `remoteip` uses `getClientIp(req)`, not raw forwarding headers
- `GET /health/*` excluded from per-IP rate limits
- OTP send rejects missing/invalid/expired `captchaToken` → `400 CAPTCHA_FAILED` (no SMS)
- OTP send with `CAPTCHA_PROVIDER=mock` and token `test-pass` succeeds in dev
- Global SMS cap blocks send → `503 SMS_TEMPORARILY_UNAVAILABLE`; counter increments only when SMS actually sent
- SIGNUP send returns 200 for existing phone (no SMS sent; same response as new phone — anti-enumeration)
- LOGIN send returns 200 even for unregistered phone (no SMS sent)
- SIGNUP verify returns 409 for existing phone (after valid OTP)
- OTP verify with correct/wrong/expired OTP (HMAC-SHA256 + constant-time compare)
- Lockout after 5 failed verify attempts
- SIGNUP verify creates auth row only (no user row)
- Profile gate: user with JWT but no `POST /v1/users` → `GET /v1/pgs` returns `403 PROFILE_INCOMPLETE`; `GET /v1/users/me` returns `404`; `POST /v1/media/upload` allowed (§5.6.1)
- POST /v1/users creates profile on details screen
- POST /v1/users returns 409 if profile already exists
- GET /v1/users/me returns 404 before profile created
- GET /v1/users/{userId} returns 404 before profile created
- LOGIN verify returns tokens for registered user; 401 for unregistered
- Refresh rotates token; old refresh fails; concurrent refresh with same token succeeds only once
- Refresh re-reads `user_auth.role` for new access token: user promoted to `ADMIN` via bootstrap receives `ADMIN` on next refresh (no re-login); demoted user (`CUSTOMER` in DB) receives `CUSTOMER` on next refresh even if prior access token had `ADMIN` (§5.4.3)
- Login on second device does not invalidate first device's session
- Logout revokes all refresh sessions (phone number + access token)
- DELETE /v1/auth/sessions/{sessionId} revokes one device only
- Reused revoked refresh token triggers revoke-all-sessions → `401 TOKEN_REUSE_DETECTED`; metric `refresh_token_reuse_detected_total` increments (§5.4.3 step 7)
- Logout returns 403 when phone does not match JWT user
- Strips client-supplied `X-User-Id` header
- SMS provider failure returns 503
- Redis unavailable: OTP send/verify → `503`; rate-limited routes → `503`; JWT blacklist check on proxy → `503`; logout blacklist write → `503` (§4.9)
- Mock provider logs OTP in dev (`SMS_PROVIDER=mock`)
- Proxied routes without JWT return 401 (never reach internal services)
- Blocks admin proxy routes for CUSTOMER role → 403
- Proxied routes with JWT inject correct X-User-Id / X-User-Role headers
- Bootstrap script promotes existing CUSTOMER to ADMIN; inserts `BOOTSTRAP_PROMOTE` audit row; idempotent when already ADMIN
- Bootstrap script fails when phone not in `user_auth`
- Admin proxy write (`POST /v1/admin/pg`) on downstream 2xx inserts `admin_audit_log` row with correct `admin_id`, `action`, `entity_id`
- Admin proxy write failure (downstream 4xx/5xx) does **not** insert audit row
- Audit insert failure after downstream 2xx: client still receives success; metric `admin_audit_write_failures_total` increments

**PG / User / Media Services**:
- Reject requests without `X-Internal-Service-Key` → 401
- Reject direct public access (simulated in integration tests)
- Read identity from `X-User-Id` / `X-User-Role` headers correctly

**PG Service**:
- Create PG with all fields (`cityId`, `amenityIds`)
- Create PG requires `X-Idempotency-Key`; retry with same key + same body returns identical `201` without duplicate listing
- Same idempotency key + different body → `409 IDEMPOTENCY_KEY_REUSE`
- Create PG: reject unknown/inactive `cityId` or `amenityId` → `400 VALIDATION_ERROR`
- Create PG: link all `mediaIds` **before** DB transaction; compensating unlink on transaction failure (§4.7)
- Update PG images: link all `add` IDs before transaction; unlink all `remove` IDs after successful commit
- `GET /v1/cities` and `GET /v1/amenities` return seeded V1 reference data ordered by `sort_order`
- `sort` whitelist: allowed keys succeed; unknown field/direction/malformed/injection-like values return `400 VALIDATION_ERROR` (§4.5.1)
- Search by `cityId` + room type + rent range
- Search with `minRent > maxRent` → `400 VALIDATION_ERROR`
- Pagination: `GET /v1/pgs` / search — `size=0` or `size=21` → `400 VALIDATION_ERROR`; `GET /v1/admin/users` — `size=101` → `400`; `page` beyond `totalPages` → `200` with empty `content` (§4.5, §4.5.2)
- `GET /v1/pgs` with `size=20`: resolves all `thumbnailUrl`s via **one** `GET /internal/v1/media/batch` S2S call (not per-PG loops)
- `GET /v1/pgs` with a PG whose first `media_id` is missing from batch → `200` with that item's `thumbnailUrl` omitted; metric `pg_list_thumbnail_missing_total` increments
- Search by `amenityIds` AND filter correctness
- `availability=FULL`: PG with SINGLE `available_rooms=0` and DOUBLE `available_rooms>0` does **not** match; PG with all room types at `0` matches (§11.3)
- `availability=AVAILABLE`: PG with any room type `available_rooms>0` matches (including mixed full/partial)
- Search with `minRent` filter: card `startingRent` is `MIN(rent)` over **all** room types, not only rooms in the rent range (§11.1)
- `totalElements` equals `COUNT(*)` over `filtered_pgs`, not joined `pg_rooms` row count (§11.1.1)
- Customer cannot call admin endpoints (403)
- Soft delete removes PG from search results
- PG detail (`GET /v1/pgs/{pgId}`) resolves all image URLs via **one** `GET /internal/v1/media/batch?ids=...` call (not per-image loops)
- PG detail returns `200` with missing linked images omitted when absent from batch; increments `pg_detail_media_missing_total` (§8.5.4)
- Search with Redis down: bypass cache, return `200` from PostgreSQL (§4.9)
- Search cache TTL-only (V1): after admin PG update, repeat identical search within 5 min → cached (stale) list until TTL expires; `GET /v1/pgs/{pgId}` reflects DB immediately (§11.5)

**User Service**:
- `GET /v1/users/{userId}`: owner can read own profile; other user's profile as `CUSTOMER` → `403 FORBIDDEN`; ADMIN can read any (§6.3.2)
- `GET /v1/users/me`: returns authenticated user's profile; `404 PROFILE_NOT_FOUND` before `POST /v1/users` (§6.3.3)
- `PUT /v1/users/{userId}`: owner can update own profile; other user's profile as `CUSTOMER` → `403 FORBIDDEN`; ADMIN can update any (§6.3.4)
- Admin user list: `sort` whitelist per §4.5.1 (`fullName,*`, `createdAt,*`); rejects unknown values with `400 VALIDATION_ERROR`
- Profile create: link photo **before** insert; compensating unlink if insert fails (§4.7)
- Profile update replaces photo: link new → commit → unlink old
- Profile update clears photo: commit clear → unlink old

**Media Service**:
- Upload valid image returns mediaId with `link_count = 0`
- Upload requires `X-Idempotency-Key`; retry with same key + same file returns identical `201` without second S3 object
- Same idempotency key + different file → `409 IDEMPOTENCY_KEY_REUSE`
- Reject oversized file (> 10 MB)
- Reject invalid MIME type; accept `video/mp4` for VIDEO uploads (§7.4)
- `GET /v1/media/{mediaId}`: owner can read own upload; other user's media → `403 FORBIDDEN`; ADMIN can read any (§7.5.2)
- Batch lookup (`GET /internal/v1/media/batch?ids=...`): returns all found items in one response; rejects > 20 IDs or malformed UUIDs → `400`
- Link/unlink increments and decrements `link_count`; unlink never goes below 0
- Orphan cleanup deletes rows where `link_count = 0` and age > 24h (S3 + DB)
- V1 responses expose `original.{ext}` URLs only — no `thumb.jpg` generation (§7.2, §19)

### 16.3 Test Data

Seed script for staging:

- Seed `cities` and `amenities` lookup tables (V1 rows per §8.2)
- 6 cities × 20 PGs = 120 listings (each PG references `city_id` and `amenity_id` FKs)
- 2 admin users, 10 customer users — each admin insert MUST include matching `admin_audit_log` row (`action = 'SEED_ADMIN'`, `payload = { "source": "staging-seed" }`) per §5.7.1
- Sample images in S3 staging bucket

---

## 17. Error Handling & API Contracts

### 17.1 Standard Error Response

```json
{
  "timestamp": "2026-06-22T10:30:00Z",
  "status": 400,
  "error": "Bad Request",
  "code": "VALIDATION_ERROR",
  "message": "Phone number format is invalid",
  "path": "/v1/auth/otp/send",
  "requestId": "def456",
  "details": [
    {
      "field": "phoneNumber",
      "message": "Must be a 10-digit Indian mobile number"
    }
  ]
}
```

### 17.2 Error Code Catalog

| HTTP Status | Code | Description |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Request body/query validation failed |
| 400 | `INVALID_PHONE_NUMBER` | Phone format invalid |
| 400 | `INVALID_OTP` | Wrong OTP entered |
| 400 | `OTP_EXPIRED` | OTP TTL elapsed |
| 400 | `CAPTCHA_FAILED` | Missing, expired, or invalid CAPTCHA token on `otp/send` |
| 401 | `UNAUTHORIZED` | Missing/invalid/expired token |
| 401 | `TOKEN_REUSE_DETECTED` | Replay of an already-revoked refresh token; all active sessions for that user revoked (§5.4.3) |
| 401 | `USER_NOT_FOUND` | LOGIN verify but phone not registered |
| 403 | `FORBIDDEN` | Insufficient role/permissions; `CUSTOMER` requested or updated another user's profile (§6.3.2, §6.3.4) or another user's media (§7.5.2) |
| 403 | `PROFILE_INCOMPLETE` | JWT valid but `POST /v1/users` not completed; client attempted a gated route (§5.6.1) |
| 403 | `PHONE_MISMATCH` | Logout phone does not match authenticated user |
| 404 | `NOT_FOUND` | Resource not found |
| 404 | `PROFILE_NOT_FOUND` | Auth account exists but `POST /v1/users` not yet completed |
| 409 | `CONFLICT` | Duplicate resource |
| 409 | `PHONE_ALREADY_REGISTERED` | SIGNUP `otp/verify` only — phone already registered (not returned from `otp/send`) |
| 409 | `PROFILE_ALREADY_EXISTS` | `POST /v1/users` called when profile already exists |
| 409 | `IDEMPOTENCY_KEY_REUSE` | Same `X-Idempotency-Key` reused with a different request payload (§4.8) |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Duplicate request while the first request with the same idempotency key is still processing |
| 413 | `PAYLOAD_TOO_LARGE` | File exceeds 10 MB |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | Invalid file MIME type |
| 429 | `OTP_RATE_LIMIT_EXCEEDED` | Too many OTP send requests |
| 429 | `OTP_LOCKOUT` | Locked out after failed verify attempts |
| 429 | `RATE_LIMIT_EXCEEDED` | Too many requests (general) |
| 500 | `INTERNAL_ERROR` | Unexpected server error |
| 503 | `SERVICE_UNAVAILABLE` | Downstream dependency failure **or Redis unavailable on fail-closed paths** (§4.9) |
| 503 | `SMS_PROVIDER_UNAVAILABLE` | Gupshup/SMS provider API failure |
| 503 | `SMS_TEMPORARILY_UNAVAILABLE` | Global hourly/daily SMS cap reached **or Redis unavailable during SMS budget check** (§4.9) |

### 17.3 Idempotency

- `POST /auth/otp/send`: NOT idempotent (sends new OTP each call)
- `POST /auth/otp/verify`: NOT idempotent (SIGNUP creates auth row; issues tokens)
- `POST /v1/users`: NOT idempotent (409 if profile exists)
- `POST /auth/logout`: Idempotent (same phone + valid token → same logged-out state)
- `PUT /users/{userId}`: Idempotent
- `PATCH /admin/pg/{pgId}/rooms`: Idempotent (same payload → same state)
- `POST /v1/media/upload`: **Idempotent when `X-Idempotency-Key` is supplied** (§4.8) — same `(user, key, file fingerprint)` → same `mediaId` and `201` body; without the header → `400`; new key each call → new upload
- `POST /v1/admin/pg`: **Idempotent when `X-Idempotency-Key` is supplied** (§4.8) — same `(admin user, key, body fingerprint)` → same PG and `201` body; without the header → `400`; new key each call → new listing
- `GET /internal/v1/media/batch`: Idempotent (same `ids` → same metadata)
- `POST /internal/v1/media/{mediaId}/link`: NOT idempotent (each call increments `link_count`; caller must invoke once per reference)
- `POST /internal/v1/media/{mediaId}/unlink`: NOT idempotent (each call decrements `link_count`; caller must invoke once per removed reference)

---

## 18. V1 User Journey — Technical Flows

### 18.1 Signup Flow (OTP → Profile Details)

```mermaid
sequenceDiagram
    participant C as Client
    participant A as Auth Service
    participant R as Redis
    participant S as SMS Provider
    participant U as User Service
    participant M as Media Service

    Note over C,U: Screen 1 — OTP
    C->>C: Turnstile widget → captchaToken
    C->>A: POST /v1/auth/otp/send { phoneNumber, intent: SIGNUP, captchaToken }
    A->>A: Verify CAPTCHA token
    A->>A: Check global SMS budget + rate limits
    A->>A: Lookup user_auth by phone
    alt Phone not registered
        A->>R: Store HMAC-SHA256(otp), TTL 5min
        A->>S: sendOtp(+91phone, otp)
        A->>R: INCR sms:count:hour/day
        S-->>C: SMS delivered
    else Phone already registered
        A->>A: Skip SMS (anti-enumeration)
    end
    A-->>C: 200 { message: "OTP sent", expiresInSeconds: 300 }

    C->>A: POST /v1/auth/otp/verify { phoneNumber, otp, intent: SIGNUP }
    A->>R: Verify OTP (timingSafeEqual)
    A->>A: INSERT auth.user_auth ONLY
    A->>A: INSERT refresh_sessions (SHA-256 hash)
    Note over U: user — no row yet
    A->>R: Delete OTP key
    A-->>C: 201 { sessionId, accessToken, refreshToken, profileComplete: false }

    Note over C,U: Screen 2 — Profile Details
    opt Photo selected
        C->>A: POST /v1/media/upload<br/>Authorization: Bearer JWT<br/>X-Idempotency-Key: &lt;uuid&gt;
        A->>M: POST /v1/media/upload<br/>X-Internal-Service-Key, X-User-Id, X-Idempotency-Key
        M-->>A: { mediaId }
        A-->>C: { mediaId }
    end
    C->>A: POST /v1/users { fullName, age, profilePhotoMediaId? }<br/>Authorization: Bearer JWT
    A->>A: Validate JWT → userId
    A->>U: POST /v1/users<br/>X-User-Id, X-Internal-Service-Key
    opt profilePhotoMediaId provided
        U->>M: POST /internal/v1/media/{mediaId}/link<br/>X-Internal-Service-Key
        M-->>U: 200 { linkCount: 1 }
    end
    U->>U: INSERT user.users
    alt DB insert fails after link
        U->>M: POST /internal/v1/media/{mediaId}/unlink (compensating)
    end
    U-->>A: 201 profile created
    A-->>C: 201 profile created → navigate to home
```

### 18.1.1 Login Flow (OTP)

```mermaid
sequenceDiagram
    participant C as Client
    participant A as Auth Service
    participant R as Redis
    participant S as SMS Provider (Gupshup)

    C->>C: Turnstile widget → captchaToken
    C->>A: POST /v1/auth/otp/send { phoneNumber, intent: LOGIN, captchaToken }
    A->>A: Verify CAPTCHA token
    A->>A: Check global SMS budget + rate limits
    A->>A: Lookup user_auth by phone
    alt User registered
        A->>A: Generate OTP
        A->>R: Store HMAC-SHA256(otp), intent=LOGIN, TTL 5min
        A->>S: sendOtp(+91phone, otp)
        A->>R: INCR sms:count:hour/day
        S-->>C: SMS delivered
    else User not registered
        A->>A: Skip SMS (anti-enumeration)
    end
    A-->>C: 200 { message: "OTP sent", expiresInSeconds: 300 }

    C->>A: POST /v1/auth/otp/verify { phoneNumber, otp, intent: LOGIN }
    A->>R: Fetch + verify OTP (timingSafeEqual)
    A->>A: Lookup user_auth, INSERT refresh_sessions, generate JWT + refresh token
    A->>R: Delete OTP key
    A-->>C: 200 { sessionId, accessToken, refreshToken, userId, role }
```

### 18.2 Browse & Search Flow

```mermaid
sequenceDiagram
    participant C as Client
    participant A as Auth Service
    participant P as PG Service
    participant R as Redis

    C->>A: GET /v1/pgs/search?cityId=1<br/>Authorization: Bearer JWT
    A->>A: Validate JWT → extract userId, role
    A->>A: Strip client identity headers
    A->>P: GET /v1/pgs/search?...<br/>X-Internal-Service-Key, X-User-Id, X-User-Role
    P->>P: Verify internal key
    P->>R: Check cache key
    alt Cache hit
        R-->>P: Cached results
    else Cache miss
        P->>P: Query PostgreSQL (pg_agg → filtered_pgs — §11.1)
        P->>R: SET results (EX 300; fixed TTL, no invalidation on admin writes — §11.5)
    end
    P-->>A: 200 { content, page, totalElements }
    A-->>C: 200 paginated PG list
```

> **Query semantics (§11.1):** `totalElements` = `COUNT(*)` over `filtered_pgs` after all filters. `availability=FULL` uses PG-level `BOOL_OR(available_rooms > 0) = FALSE`. Card `startingRent` = `MIN(monthly_rent)` over **all** room types. List `thumbnailUrl`s resolved via one Media batch call when `size ≤ 20` (§8.5.3).

### 18.3 View PG Detail & Contact Owner

```mermaid
sequenceDiagram
    participant C as Client
    participant A as Auth Service
    participant P as PG Service
    participant M as Media Service

    C->>A: GET /v1/pgs/{pgId}<br/>Authorization: Bearer JWT
    A->>A: Validate JWT → extract userId, role
    A->>P: GET /v1/pgs/{pgId}<br/>X-Internal-Service-Key, X-User-Id, X-User-Role
    P->>P: Fetch pg + rooms + amenities + pg_media
    P->>M: GET /internal/v1/media/batch?ids=...<br/>X-Internal-Service-Key
    M-->>P: { items: [ Media URLs ] }
    P-->>A: 200 full PG detail with contactPhone
    A-->>C: 200 full PG detail with contactPhone
    C->>C: User taps "Call" → tel:+919876543210
```

### 18.4 Admin Create PG Flow

```mermaid
sequenceDiagram
    participant C as Admin Client
    participant A as Auth Service
    participant M as Media Service
    participant P as PG Service
    participant S3 as AWS S3

    C->>A: POST /v1/media/upload (images)<br/>Authorization: Bearer JWT<br/>X-Idempotency-Key: &lt;uuid-per-file&gt;
    A->>A: Validate JWT, extract userId + role=ADMIN
    A->>M: POST /v1/media/upload<br/>X-Internal-Service-Key, X-User-Id, X-User-Role, X-Idempotency-Key
    M->>M: Idempotency check (§4.8)
    M->>S3: PutObject
    M-->>A: { mediaId }
    A-->>C: { mediaId }
    C->>A: POST /v1/admin/pg { ..., mediaIds }<br/>Authorization: Bearer JWT<br/>X-Idempotency-Key: &lt;uuid-per-create&gt;
    A->>A: Validate JWT, verify role=ADMIN
    A->>P: POST /v1/admin/pg { ... }<br/>X-Internal-Service-Key, X-User-Id, X-User-Role=ADMIN, X-Idempotency-Key
    P->>P: Idempotency check (§4.8)
    P->>M: Validate mediaIds exist
    loop each mediaId in mediaIds
        P->>M: POST /internal/v1/media/{mediaId}/link
        M-->>P: 200 { linkCount }
    end
    P->>P: Insert pg, rooms, amenities, pg_media (transaction)
    alt Transaction fails after link
        loop compensating unlink
            P->>M: POST /internal/v1/media/{mediaId}/unlink
        end
    end
    P-->>A: 201 Created PG
    A-->>C: 201 Created PG
```

### 18.5 Admin Update PG (including images)

```mermaid
sequenceDiagram
    participant C as Admin Client
    participant A as Auth Service
    participant M as Media Service
    participant P as PG Service

    opt New photos to attach
        C->>A: POST /v1/media/upload (images)<br/>Authorization: Bearer JWT<br/>X-Idempotency-Key: &lt;uuid-per-file&gt;
        A->>M: POST /v1/media/upload<br/>X-Internal-Service-Key, X-User-Id, X-User-Role, X-Idempotency-Key
        M-->>A: { mediaId }
        A-->>C: { mediaId }
    end
    C->>A: PUT /v1/admin/pg/{pgId} { images: { add, remove }, ... }<br/>Authorization: Bearer JWT
    A->>A: Validate JWT, verify role=ADMIN
    A->>P: PUT /v1/admin/pg/{pgId}<br/>X-Internal-Service-Key, X-User-Id, X-User-Role=ADMIN
    P->>P: Update pg metadata / amenities / rooms
    P->>M: Validate images.add mediaIds exist
    loop each mediaId in images.add
        P->>M: POST /internal/v1/media/{mediaId}/link
        M-->>P: 200 { linkCount }
    end
    P->>P: Transaction: remove pg_media (images.remove), insert pg_media (images.add)
    alt Transaction fails after link
        loop compensating unlink on images.add
            P->>M: POST /internal/v1/media/{mediaId}/unlink
        end
    end
    loop each mediaId in images.remove (after commit)
        P->>M: POST /internal/v1/media/{mediaId}/unlink
        M-->>P: 200 { linkCount }
    end
    P-->>A: 200 Updated PG
    A-->>C: 200 Updated PG
```

---

## 19. Out of Scope (V1)

The following PRD "Future Enhancements (V2)" items are **explicitly excluded** from V1 implementation:

| Feature | Notes |
|---|---|
| Wishlist / Saved PGs | Requires new `wishlist` table + customer APIs |
| Reviews & Ratings | Requires moderation, aggregation |
| PG Verification | Requires verification workflow + badge UI |
| Google Maps Integration | Requires Maps API, geocoding |
| Nearby Metro Detection | Requires transit data API |
| AI Search | Requires ML/LLM pipeline |
| Chat with PG Owner | Requires WebSocket/chat service |
| Visit Scheduling | Requires calendar/booking module |
| Online Booking | Requires inventory locking, payments |
| Online Payments | Requires payment gateway (Razorpay/Stripe) |
| Recommendation Engine | Requires behavior tracking + ML |
| **Contact-phone reveal-gating** | **V1 accepted risk.** V1 returns `contactPhone` on PG detail to any logged-in user; a scraper can enumerate `pgId`s from list/search and harvest owner numbers. **V2** adds: omit phone from detail; `POST /v1/pgs/{pgId}/contact/reveal` with per-user/day quotas (fail-closed Redis); `contact_reveal_log` table; abuse metrics/alerts. **V1 mitigations**: JWT required to browse; general API rate limits (§12.7); never log `contactPhone`; ops alert on anomalous detail volume per user. |
| **Phone number recycling policy** | **V1 accepted risk.** Recycled numbers inherit prior accounts on OTP `LOGIN`. **V2** adds: `last_login_at` tracking; step-up verification for long-inactive accounts; optional recovery email; `DELETE /v1/users/me` to release a number before porting; admin runbook. **V1 mitigations**: document known risk; manual admin phone update via support. |
| **Account / data deletion (DPDP)** | **Shipped in V1 (2026-12-13)** as `DELETE /v1/users/me` — see §12 data-protection table. Remaining V2 work: optional deletion-request + grace period. Original V2 note: `DELETE /v1/users/me` (or deletion-request + grace period) cascading across Auth (`refresh_sessions`, `user_auth`), User (profile), and Media (unlink/delete profile photo); documented retention for audit/legal holds. **V1 mitigations**: manual admin deletion + session revoke; privacy policy with erasure request process. |
| **Image thumbnail generation** | **V1 excluded.** V1 stores and serves **`original.{ext}` only** — all `url`, `profilePhotoUrl`, and list `thumbnailUrl` fields point at the full-size object (§7.2). **V2** adds: async resize to `images/{mediaId}/thumb.jpg`; list/avatar fields MAY switch to thumb URLs; CDN cache tuning for smaller assets. |
| **Zero-downtime schema migrations (expand/contract)** | **V1 excluded.** V1 uses maintenance-window deploys for schema changes — drain traffic, migrate, deploy, restore (§10.2). Brief planned downtime is acceptable at V1 scale (§13.2). **V2** adds: expand/contract checklist for rolling deploys without downtime; multi-release migration plans; staging overlap tests with old + new pods on one schema. |
| **Search cache version-namespace invalidation** | **V1 excluded.** V1 uses TTL-only cache (`search:cache:{hash}`, 5 min); no `DEL` or version bump on PG writes — list/search may be stale up to 5 minutes after admin edit (§4.9, §11.5). **V2** adds: `search:cache:version` incremented on PG create/update/delete and room PATCH; cache keys include version so all search caches invalidate in one `INCR` without scanning hashed keys. |
| **Access-token revocation latency (logout / device revoke)** | **V1 accepted risk.** `logout` blacklists only the presented access token's `jti` and `DELETE /v1/auth/sessions/{id}` blacklists none; refresh sessions are revoked immediately but other devices' **access** tokens remain valid until expiry (≤ 15 min). No per-session `jti` tracking or revocation epoch. **V2** adds: a `token_version`/revocation epoch on `user_auth` checked per request, or a per-session `jti` blacklist, so logout-all and per-device revoke kill access tokens immediately (§12.1). **V1 mitigation**: refresh sessions revoked at once; keep access-token TTL short; document the ≤ 15-min window. |
| **Private media via signed URLs** | **V1 accepted risk.** Media bytes (including profile photos) are served by public CloudFront/S3; the §7.5.2 owner-only check guards only *metadata*, not the object. **V2** adds: signed URLs / signed cookies with short TTL for private media and a public (PG images) vs private (profile photos) bucket/prefix split (§12.1). **V1 mitigation**: block public ACLs + CloudFront OAC; rely on unguessable UUID keys; never embed profile-photo URLs in unauthenticated pages; treat profile photos as effectively public. |
| **Idempotency `PROCESSING` lease / stale-takeover** | **V1 accepted limitation.** A crash between the `PROCESSING` insert and `COMPLETED`/`FAILED` (§4.8) leaves the row; retries with the same key get `409 IDEMPOTENCY_IN_PROGRESS` until the 24h cleanup. **V2** adds: a short `processing_expires_at` lease with safe stale-takeover (S3 content-addressed, PG insert transactional). **V1 mitigation**: bounded ≤ 24h via cleanup; alert on `PROCESSING` rows older than a few minutes. |
| **Single-runner background jobs** | **V1 accepted limitation.** `@nestjs/schedule` crons (orphan cleanup §7.6, idempotency cleanup §4.8, session cleanup §5.3) run in every replica (≥ 2, autoscaled) → concurrent runs and S3-delete races on the same `link_count = 0` rows. **V2** adds: a distributed lock (Redis `SET NX` / Postgres advisory lock) or a dedicated singleton scheduled task. **V1 mitigation**: deletes target `link_count = 0` so collisions are mostly wasted work; monitor cleanup errors / S3 delete failures. |

---

## 20. Appendices

### Appendix A: Service Port Map (Dev)

| Service | Port | Public? | Base Path |
|---|---|---|---|
| **Auth Service** | **8080** | **Yes — all client traffic** | `/v1/*` |
| User Service | 8082 | No (internal only) | `/v1/users`, `/v1/admin/users` |
| Media Service | 8083 | No (internal only) | `/v1/media`, `/internal/v1/media` |
| PG Service | 8084 | No (internal only) | `/v1/pgs`, `/v1/cities`, `/v1/amenities`, `/v1/admin/pg` |

In local dev, point the frontend at `http://localhost:8080` only. Internal services are reachable from Auth via Docker network hostnames (`users:8082`, `media:8083`, `pg:8084`).

### Appendix B: SMS Provider Integration

**Provider status**: TBD — **Gupshup** is the preferred candidate; MSG91 and Twilio are acceptable alternatives.

#### Provider selection criteria

| Criteria | Gupshup | MSG91 | Twilio |
|---|---|---|---|
| India DLT support | ✅ | ✅ | ✅ |
| OTP API | ✅ | ✅ | ✅ (Verify) |
| Pricing (India SMS) | Competitive | Competitive | Higher |
| Dev sandbox | ✅ | ✅ | ✅ |

#### Gupshup integration (reference — update when finalized)

Auth Service `GupshupSmsProvider` calls the Gupshup Enterprise API:

```
POST https://enterprise.smsgupshup.com/GatewayAPI/rest
  method=SendMessage
  &send_to={phone}
  &msg=Your FindMyPG OTP is {otp}. Valid for 5 minutes.
  &msg_type=TEXT
  &userid={GUPSHUP_API_KEY}
  &auth_scheme=plain
  &password={GUPSHUP_PASSWORD}
  &v=1.1
  &format=text
```

Use the **DLT-registered template** in production — hardcoded message above is for reference only.

#### Mock provider (local dev)

Set `SMS_PROVIDER=mock` in `.env`. OTP is printed to Auth Service stdout:

```
[MOCK SMS] To: +919876543210 | OTP: 482910 | Intent: LOGIN
```

Never enable mock provider in staging or production.

### Appendix C: Entity Relationship Diagram (PG Service)

```
┌──────────────┐       ┌──────────────┐       ┌──────────────┐
│   cities     │       │     pg       │──1:N──│   pg_rooms   │
│ city_id (PK) │──1:N──│ city_id (FK) │       │              │
└──────────────┘       │ pg_id (PK)   │──1:N──│              │
                       └──────┬───────┘       └──────────────┘
                              │
                              │ 1:N
                              ▼
                       ┌──────────────┐       ┌──────────────┐
                       │ pg_amenities │──N:1──│  amenities   │
                       │ amenity_id   │       │ amenity_id   │
                       └──────────────┘       └──────────────┘

┌──────────────┐
│   pg_media   │  (pg 1:N pg_media; media_id → Media Service)
└──────────────┘
```

### Appendix D: Glossary

| Term | Definition |
|---|---|
| PG | Paying Guest accommodation — shared rental housing common in India |
| OTP | One-Time Password sent via SMS for signup/login verification |
| JWT | JSON Web Token — signed access token issued after OTP verification |
| Refresh Token | Opaque 256-bit bearer token used to obtain new access tokens without re-login |
| Refresh Session | One row in `refresh_sessions` per device/login; stores SHA-256 hash of refresh token |
| E.164 | International phone number format |
| Soft Delete | Mark record inactive (`is_active=false`) without physical deletion |
| AND filter | All specified amenities must be present on the PG |
| Internal Service Key | Shared secret proving request came from Auth Service or authorized internal caller |
| Identity Headers | `X-User-Id` and `X-User-Role` injected by Auth Service; never accepted from clients |
| Trusted Client IP | End-user IP for rate limits and CAPTCHA; from `getClientIp(req)` after Fastify `trustProxy` — not raw `X-Forwarded-For` (§12.7.1) |

### Appendix E: V1 Delivery Milestones (Suggested)

| Milestone | Deliverables | Duration |
|---|---|---|
| M1: Foundation | pnpm monorepo, shared packages, Docker Compose, CI, Auth Service (auth + proxy), User service, Prisma migrations | 2 weeks |
| M2: Media | Media service, S3 integration, multipart upload via Fastify | 1 week |
| M3: PG Core | PG CRUD (admin), customer list/detail APIs | 2 weeks |
| M4: Search | Search/filter engine, Redis caching | 1 week |
| M5: Frontend | Customer browse/search/detail UI, admin panel | 3 weeks |
| M6: Hardening | Security review, k6 load test, Prometheus/Grafana, staging UAT | 2 weeks |

**Total estimated V1 timeline**: ~11 weeks (team of 3–4 engineers)

### Appendix F: NestJS Service Bootstrap

#### Auth Service (`auth/src/`)

```
auth/src/
├── main.ts                      # Fastify trustProxy, CORS, multipart
├── app.module.ts
├── common/
│   ├── client-ip.ts             # getClientIp(), normalizeIp() — §12.7.1
│   ├── config/env.schema.ts
│   ├── constants.ts, error-codes.ts
│   ├── http-exception.filter.ts
│   ├── metrics.interceptor.ts   # otp_send_total, captcha_verify_total, audit counters
│   ├── phone.util.ts, public.decorator.ts
├── redis/redis.module.ts        # OTP, rate limits, SMS budget, JWT blacklist
├── auth/
│   ├── auth.controller.ts, auth.service.ts
│   ├── jwt.service.ts, refresh-session.service.ts
│   ├── captcha/                 # mock + turnstile.provider.ts
│   ├── sms/                     # mock + stub providers
│   └── dto/
├── proxy/
│   ├── proxy.controller.ts, proxy.service.ts
│   ├── route-config.ts, jwt-auth.guard.ts
│   └── strip-headers.middleware.ts
├── admin-audit/
│   ├── admin-audit.service.ts
│   └── admin-audit.module.ts
├── prisma/prisma.module.ts
└── health/health.controller.ts  # Postgres + Redis required on /health/ready
```

#### Internal Services (`users`, `media`, `pg`)

```
users/src/
├── main.ts
├── app.module.ts
├── common/
│   ├── auth/
│   │   ├── internal-request.guard.ts
│   │   ├── roles.guard.ts
│   │   ├── roles.decorator.ts
│   │   ├── current-user.decorator.ts
│   │   └── public.decorator.ts
│   ├── config/env.schema.ts
│   ├── error-codes.ts
│   ├── http-exception.filter.ts
│   ├── metrics.interceptor.ts
│   ├── uuid.pipe.ts
│   └── pagination/
│       ├── pagination.util.ts
│       └── sort-whitelist.ts    # ADMIN_USER_LIST_SORT (§4.5.1)
├── users/
│   ├── users.controller.ts
│   ├── admin-users.controller.ts
│   ├── users.service.ts
│   └── dto/
├── media/
│   └── media.client.ts        # S2S batch / link / unlink (§7.5.3–7.5.5)
├── prisma/
│   └── prisma.module.ts
└── health/
    └── health.controller.ts

media/src/
├── main.ts
├── app.module.ts
├── common/
│   ├── auth/
│   │   ├── internal-request.guard.ts
│   │   ├── roles.guard.ts
│   │   ├── roles.decorator.ts
│   │   ├── current-user.decorator.ts
│   │   └── public.decorator.ts
│   ├── config/env.schema.ts
│   ├── constants.ts           # MIME maps, headers, size limits
│   ├── error-codes.ts
│   ├── http-exception.filter.ts
│   ├── metrics.interceptor.ts # + s3_upload_duration_seconds
│   └── uuid.pipe.ts
├── storage/
│   ├── storage.module.ts
│   └── s3.service.ts
├── media/
│   ├── media.controller.ts
│   ├── internal-media.controller.ts
│   ├── media.service.ts
│   ├── idempotency.service.ts
│   ├── media-cleanup.service.ts
│   └── media.module.ts
├── prisma/
│   └── prisma.module.ts
└── health/
    └── health.controller.ts

pg/src/
├── main.ts
├── app.module.ts
├── common/
│   ├── auth/
│   │   ├── internal-request.guard.ts
│   │   ├── roles.guard.ts
│   │   ├── roles.decorator.ts
│   │   ├── current-user.decorator.ts
│   │   └── public.decorator.ts
│   ├── config/env.schema.ts
│   ├── constants.ts
│   ├── error-codes.ts
│   ├── http-exception.filter.ts
│   ├── metrics.interceptor.ts   # + pg_list_thumbnail_missing_total, redis_cache_bypass_total
│   ├── canonical-json.ts
│   ├── phone.util.ts
│   ├── uuid.pipe.ts
│   └── pagination/
│       ├── pagination.util.ts
│       └── sort-whitelist.ts    # PG_LIST_SORT + resolveSortClause (§4.5.1)
├── redis/
│   └── redis.module.ts          # ioredis; fail-open search cache (§4.9, §11.5)
├── media/
│   └── media.client.ts          # S2S batch / link / unlink (§7.5.3–7.5.5)
├── reference/
│   ├── reference.controller.ts  # GET /v1/cities, /v1/amenities
│   └── reference.service.ts
├── pg/
│   ├── pg.controller.ts         # PgController + AdminPgController
│   ├── pg.service.ts
│   ├── pg-search.service.ts     # §11.1 CTE raw SQL + Redis cache
│   ├── pg-idempotency.service.ts
│   ├── pg-cleanup.service.ts
│   └── dto/
├── prisma/
│   └── prisma.module.ts
└── health/
    └── health.controller.ts     # Postgres required; Redis optional on /health/ready
```

Internal services apply `InternalRequestGuard` globally — no JWT module, no proxy module. Each internal service keeps its own copy of the `common/auth` helpers (no shared package — see §3.2 and App. G).

**Auth Service bootstrap (`main.ts`) essentials**:

```typescript
function resolveTrustProxy(): boolean | number | ((addr: string, hop: number) => boolean) {
  const hops = Number(process.env.TRUST_PROXY_HOPS ?? '0');
  if (hops > 0) return hops;
  const cidrs = process.env.TRUSTED_PROXY_CIDRS?.split(',').map((s) => s.trim()).filter(Boolean);
  if (cidrs?.length) {
    return (addr: string) => cidrs.some((cidr) => isInCidr(addr, cidr)); // implement isInCidr
  }
  return false;
}

const app = await NestFactory.create<NestFastifyApplication>(
  AppModule,
  new FastifyAdapter({
    bodyLimit: 10 * 1024 * 1024,
    trustProxy: resolveTrustProxy(), // prod: TRUST_PROXY_HOPS=1 (§12.7.1)
  }),
);

app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
app.useGlobalFilters(new HttpExceptionFilter());
app.enableCors({ origin: process.env.ALLOWED_ORIGINS?.split(',') });

// Strip spoofed identity headers on ALL inbound requests (§5.5, §12.7.1)
app.use(new StripIdentityHeadersMiddleware().use);

const config = new DocumentBuilder()
  .setTitle('FindMyPG API')
  .setDescription('All client-facing endpoints (auth + proxied routes)')
  .setVersion('1.0')
  .addBearerAuth()
  .build();
// Auth-local spec + runtime merge of users/media/pg GET /docs-json (see auth/src/openapi/)
await setupSwagger(app);

await app.listen(process.env.PORT ?? 8080, '0.0.0.0');
```

**Internal service OpenAPI (`main.ts`)** — JSON spec only (no Swagger UI; not exposed via ALB):

```typescript
setupOpenApi(app); // GET /docs-json — requires X-Internal-Service-Key when called via HTTP adapter guards
await app.listen(process.env.PORT ?? 8082, '0.0.0.0');
```

**Internal service bootstrap (`main.ts`) essentials**:

```typescript
const app = await NestFactory.create<NestFastifyApplication>(
  AppModule,
  new FastifyAdapter({ bodyLimit: 10 * 1024 * 1024 }),
);

app.useGlobalGuards(new InternalRequestGuard());  // Reject non-internal traffic
app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

await app.listen(process.env.PORT ?? 8084, '0.0.0.0');
// Bind to 0.0.0.0 inside Docker private network only — NOT exposed via ALB
```

### Appendix G: Internal Auth Helpers (`src/common/auth`, copied per internal service)

These helpers are used by **internal services only** (User, Media, PG). There is **no shared package** in V1 — each internal service keeps its own identical copy under `src/common/auth` (see §3.2) so it remains self-contained and independently deployable. Auth Service does NOT use these helpers for JWT — it has its own JWT module.

| Export | Purpose |
|---|---|
| `InternalRequestGuard` | Validates `X-Internal-Service-Key`; rejects direct public access |
| `RolesGuard` | Checks `X-User-Role` header against `@Roles()` metadata |
| `@Roles('ADMIN')` | Decorator for role requirement on controllers |
| `@CurrentUser()` | Param decorator → `{ userId, role }` from injected headers |
| `@Public()` | Skip role check (route still requires valid internal key) |

Because the helpers are copied per service, keep their behavior identical across User/Media/PG; the contract tests (§16) verify each service enforces the same internal-key and role semantics.

Auth Service holds `JWT_SECRET` (HS256) and `OTP_HMAC_SECRET` (OTP HMAC) **only** — no other service signs or verifies JWTs or hashes OTPs.  
`INTERNAL_SERVICE_KEY` is shared across Auth + all internal services via AWS Secrets Manager.

**NestJS JWT module config (Auth Service only)**:

```typescript
JwtModule.register({
  secret: process.env.JWT_SECRET,
  signOptions: { algorithm: 'HS256', expiresIn: '15m', issuer: 'findmypg-auth', audience: 'findmypg-api' },
});
```

### Appendix H: Local Development

```bash
# Start infrastructure
docker compose up -d   # Postgres × 4, Redis, MinIO

# Install & migrate all services
pnpm install
pnpm turbo prisma:migrate

# Run all services in dev mode
pnpm turbo dev

# Run tests
pnpm turbo test
```

`docker-compose.yml` services:
- `postgres-auth`, `postgres-user`, `postgres-media`, `postgres-pg` (ports 5432–5435)
- `redis` (6379)
- `minio` (9000) — S3-compatible local storage

**Local networking**:
- Frontend → `http://localhost:8080` (Auth Service only)
- Auth Service → `http://users:8082`, `http://media:8083`, `http://pg:8084` via Docker network (compose service names match service folders)
- Do **not** expose ports 8082–8084 to host in prod-like local testing (simulates private VPC)
- Set `INTERNAL_SERVICE_KEY=local-dev-secret` in all service `.env` files
- `TRUST_PROXY_HOPS=0` on Auth Service (no ALB locally; `getClientIp` falls back to socket address)
- `DATABASE_URL` → direct Docker Postgres (no RDS Proxy in local/dev); `DATABASE_URL_DIRECT` not required locally

---

## Document Approval

| Role | Name | Date | Signature |
|---|---|---|---|
| Engineering Lead | | | |
| Product Owner | | | |
| Security Reviewer | | | |
| DevOps Lead | | | |

---

*End of Technical Requirements Document — FindMyPG V1*
