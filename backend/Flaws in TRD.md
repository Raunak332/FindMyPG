# Flaws in TRD — FindMyPG Technical Requirements Document (V1)

> Pre-implementation design review of `FindMyPG - Technical Requirements Document (V1).md`.
> Reviewed as a Staff/Senior Backend Engineer evaluating production readiness. This document lists flaws only — it does not modify the TRD.
>
> **Last reviewed:** 2026-06-30

---

## Fixed in TRD

| Original flaw | TRD fix | Status |
|---|---|---|
| **Refresh token O(N) bcrypt scan** | New `refresh_sessions` table; tokens stored as `hex(SHA-256(refreshToken))` with unique index on `token_hash`; O(1) lookup in §5.2.2 / §5.4.3. Multi-device sessions supported (§5.2.5). | **Fixed** |
| **OTP storage (bcrypt in Redis)** | OTP stored as `hex(HMAC-SHA256(OTP_HMAC_SECRET, otp))` in Redis; verify via `crypto.timingSafeEqual` (§5.2.4, §12.1). Replaces bcrypt — TTL + attempt limits already constrain brute force. | **Fixed** (TRD v1.10) |
| **Orphan cleanup cross-DB queries** | `link_count` on `media` table; User/PG call `POST /internal/v1/media/{mediaId}/link` and `/unlink` over S2S; cleanup queries **`media` only** where `link_count = 0 AND created_at < 24h` (§7.6). | **Fixed** |
| **`sort` query param → ORDER BY injection** | §4.5.1 defines per-endpoint sort whitelists, `resolveSortClause()` mapping to server-controlled SQL fragments, and `400 VALIDATION_ERROR` for unknown values; §11.4, §12.3, and §16.2 updated. | **Fixed** |
| **Account-existence enumeration on SIGNUP** | §5.4.1: SIGNUP `otp/send` returns identical `200` whether phone is registered or not (no SMS when already registered); `409 PHONE_ALREADY_REGISTERED` only on SIGNUP `otp/verify` after valid OTP. Documented in §12.1, §16.2, sequence diagrams. | **Fixed** (TRD v1.6) |
| **SMS pumping / toll fraud** | §5.2.4 / §5.4.1: CAPTCHA required on every `otp/send` (`CaptchaProvider`, Turnstile preferred); global hourly/daily SMS caps in Redis with `503 SMS_TEMPORARILY_UNAVAILABLE`; per-IP daily limit (30/day); metrics and P1 alerts (§15.1–§15.3). | **Fixed** (TRD v1.6) |
| **N+1 media fetch on PG detail** | `GET /internal/v1/media/batch?ids=...` (§7.5.3); PG detail makes **one** S2S batch call for all images (§8.5.4, §18.3). | **Fixed** (TRD v1.7) |
| **Link/unlink cross-service consistency** | §4.7 link-before-commit on attach (compensating unlink if DB fails); unlink-after-commit on detach. Applied to User/PG create and update flows (§6.3, §8.4, §18.1, §18.4, §18.5). | **Fixed** |
| **Reference data in CHECK constraints** | `cities` and `amenities` lookup tables with FK columns (`city_id`, `amenity_id`) on `pg` / `pg_amenities`; V1 seed via migration; read-only `GET /v1/cities` and `GET /v1/amenities` (§8.2, §8.5.1–§8.5.2). | **Fixed** (TRD v1.9) |
| **Media attach transaction ordering** (design) | §4.7 + §8.4.1: validate `mediaIds` before PG transaction; `link` all IDs before commit; compensating `unlink` on commit failure. | **Fixed** |
| **Idempotency on writes** (design) | §4.8: mandatory `X-Idempotency-Key` on `POST /v1/media/upload` and `POST /v1/admin/pg`; PostgreSQL dedupe tables in `media` / `pg`; fingerprint mismatch → `409 IDEMPOTENCY_KEY_REUSE`; §7.5.1, §8.4.1, §17.3 aligned with §2.3. | **Fixed** (TRD v1.11) |
| **Redis-down behavior** (design) | §4.9 per-feature policy: OTP/rate limits/SMS caps/JWT blacklist → fail-closed (`503`); search cache → bypass PostgreSQL; refresh unaffected; Auth readiness requires Redis, PG readiness does not; metrics + P1 alert. | **Fixed** (TRD v1.12) |
| **SMS/abuse observability** (design, partial) | `otp_send_total`, `captcha_verify_total`, `sms_global_budget_blocked_total`; Auth Grafana dashboard + P1 alerts for SMS spike and global cap (§15.1–§15.3). | **Partial** |
| **`image/mp4` typo in §7.4** | Allowed VIDEO MIME corrected to `video/mp4` (§7.4). | **Fixed** (TRD v1.15) |
| **`minRent > maxRent` unvalidated** | Search rejects inverted rent range with `400 VALIDATION_ERROR` (§8.5.5, §11.3). Wrong `FULL` filter, `startingRent`, and `totalElements` on filtered search fixed in §11.1 (TRD v1.25). | **Fixed** (TRD v1.15, v1.25) |
| **Pagination bounds unspecified** | §4.5 defines `size` min/max per endpoint (§4.5.2): PG list/search max **20**; admin users max **100**; non-integer handling; `200` empty `content` when `page` is past end. | **Fixed** (TRD v1.15, v1.24) |
| **`GET /v1/media/{mediaId}` IDOR** | §7.5.2: `CUSTOMER` may read own uploads only; `ADMIN` may read any; PG images via batch on detail, not public GET by UUID. | **Fixed** (TRD v1.15) |
| **Phone input contract** | §4.3 / §5.4: India-only; client sends bare 10 digits; server prepends `+91` for storage; rejects `+91` / `0`-prefix / formatted variants. | **Fixed** (TRD v1.15) |
| **Thumbnail generation** | V1 serves `original.{ext}` only; no `thumb.jpg`; list `thumbnailUrl` / `profilePhotoUrl` use original URLs. Async thumbs deferred to V2 (§7.2, §19). | **Fixed** (TRD v1.16) |
| **Zero-downtime migration discipline** | V1 uses maintenance-window deploys for schema changes (drain → migrate → deploy → restore); expand/contract rolling-deploy policy deferred to V2 (§10.2, §19). | **Fixed** (TRD v1.17) |
| **Connection-pool math / RDS exhaustion** | §10.1.1: AWS RDS Proxy (one per database); runtime `DATABASE_URL` → proxy; migrations via `DATABASE_URL_DIRECT`; connection budget table with autoscale max caps (§13.3). | **Fixed** (TRD v1.18) |
| **Admin bootstrapping** | §5.7.1: one-time `bootstrap-admin` CLI against `DATABASE_URL_DIRECT`; user must sign up first; promote + `BOOTSTRAP_PROMOTE` audit row in same transaction; staging seed uses `SEED_ADMIN` rows (§16.3). | **Fixed** (TRD v1.19) |
| **`admin_audit_log` optional in V1** | §5.3 / §5.7 / §12.9: mandatory table in `auth`; Auth Service writes on every successful admin proxy mutation; metrics + P2 alert on write failures. | **Fixed** (TRD v1.19) |
| **Search cache invalidation on PG write** | V1: TTL-only (`search:cache:{hash}`, 5 min fixed from `SET`; no invalidation on admin writes; document ≤ 5 min staleness — §4.9, §8.5.5, §11.5, §12.1). V2: version namespace (`INCR search:cache:version` — §19). | **Fixed** (TRD v1.21) |
| **Refresh-token reuse detection unspecified** | §5.4.3: mandatory reuse detection — replay of revoked `token_hash` revokes all active sessions for `user_id`; returns `401 TOKEN_REUSE_DETECTED`; metric `refresh_token_reuse_detected_total`. Aligned with §16.2 tests and §12.1. | **Fixed** (TRD v1.22) |
| **List thumbnail resolution / batch cap mismatch** | §4.5.2 caps `GET /v1/pgs` and `GET /v1/pgs/search` at `size` max **20** (default 20); §8.5.3 defines one Media batch call per page for first-image `thumbnailUrl`s; §3.1.2 client obligation; §7.5.3 performance contract updated. **V2**: chunked batch or denormalized `thumbnail_url` on `pg` to raise cap. | **Fixed** (TRD v1.24) |
| **Search correctness (`FULL` filter, `startingRent`, `totalElements`)** | §11.1 CTE pattern (`pg_agg` → `filtered_pgs`); `availability=FULL` at PG level via `BOOL_OR(available_rooms > 0) = FALSE`; `startingRent` = `MIN(rent)` over all room types regardless of rent filter; `totalElements` = `COUNT(*)` over `filtered_pgs` (§11.1.1); §8.3 / §11.3 semantics updated. | **Fixed** (TRD v1.25) |
| **`GET /v1/users/{userId}` profile IDOR** | §6.3.2 / §6.3.4: `CUSTOMER` may read/update own profile only (`{userId} === X-User-Id`); `ADMIN` may read/update any; `403 FORBIDDEN` before row load. Optional `GET /v1/users/me` alias (§6.3.3). | **Fixed** (TRD v1.23) |
| **Per-IP rate limits behind ALB** | §12.7.1: Auth inbound only from ALB SG; Fastify `trustProxy` via `TRUST_PROXY_HOPS` (prod `1`); `getClientIp(req)` for all IP limits and CAPTCHA `remoteip`; strip `X-Real-IP` / `True-Client-IP`; health endpoints excluded; anti-patterns documented. | **Fixed** (TRD v1.23) |
| **Admin role stale on token refresh** | §5.4.3: on every refresh, lookup `user_auth` and set JWT `role` from current `user_auth.role` — never copy from prior access token; promoted admin gets `ADMIN` on next refresh; demoted user loses `ADMIN` on next refresh. Aligned with §5.2.1, §12.1, §16.2. | **Fixed** (TRD v1.26) |
| **PG detail 503 on missing batch media** | §8.5.4: omit missing linked images, return `200`, increment `pg_detail_media_missing_total` (aligned with list §8.5.3). PG service + e2e updated. | **Fixed** (TRD v1.33) |
| **Search `amenityIds` unvalidated** | §8.5.5: max 10, no duplicates, positive integers, active FK check; PG search service validates. | **Fixed** (TRD v1.33) |
| **Auth multipart proxy 10s timeout** | §9.4: JSON proxy 10s read; **multipart upload 120s read** for `POST /v1/media/upload`. Auth `proxy.service.ts` updated. | **Fixed** (TRD v1.33) |
| **OTP `remainingAttempts` in message only** | §5.4.2: structured `details[].remainingAttempts` on `INVALID_OTP`. Auth service updated. | **Fixed** (TRD v1.33) |
| **`users/TRD.md` age CHECK 13–120** | Sub-doc aligned to **16–100** matching §6.2 migration. | **Fixed** (2026-06-30) |

**Frontend tracker:** see [frontend/Flaws in TRD.md](../frontend/Flaws%20in%20TRD.md) for mobile-specific flaws and v1.1 TRD fixes.

**Residual watch items** (not blockers, but implement carefully):
- Missed **`unlink`** after detach (network blip) may inflate `link_count` — log/retry; storage leak only, not broken images (§4.7, §7.6).
- Parallel SPA refresh is partially addressed (DB transaction ensures one refresh wins); strict reuse detection may log out all devices if a losing tab replays a just-revoked token — optional short grace window on recently revoked tokens is an implementation tuning item (§5.4.3 step 7).
- CAPTCHA is not a silver bullet — tune `SMS_HOURLY_CAP` / `SMS_DAILY_CAP` from real traffic; keep provider-side billing hard cap as backstop.
- Anti-enumeration on `otp/send` still has a minor timing side channel (SMS API latency vs skip path) — optional constant-time delay if threat model requires it.

---

## To Be Fixed in V2

The following architectural flaws are **accepted for V1** (TRD §9.3 explicitly defers mTLS/signed S2S tokens to V2). They remain real production risks and should be planned before scale or a security audit.

| # | Flaw | Why It Matters | V2 Recommendation |
|---|---|---|---|
| 1 | **A single static `INTERNAL_SERVICE_KEY` shared by every service = full user/admin impersonation** for anyone who reaches the private network or leaks the key from any one service. | Every internal service holds the same static secret and fully trusts `X-User-Id` / `X-User-Role`. One compromised service, leaked env var, SSRF, or mis-scoped security group → set `X-User-Role: ADMIN` and do anything. No per-caller scoping or rotation. | **mTLS** between services, or **short-lived signed S2S tokens** with per-caller keys; sign identity headers so they cannot be forged by a network peer; secret rotation runbook. |
| 2 | **Auth Service is a single point of failure and throughput bottleneck** — terminates TLS, validates JWT, enforces roles, AND streams 10 MB media uploads as a reverse proxy. When it degrades, the entire platform is down. | Auth CPU/network saturates under upload load; one bad deploy or OOM takes down auth, browse, search, media, and admin. Blast radius = 100%. Every request double-hops through Auth. | Split concerns: thin **API gateway / ALB routing** for path-based proxy; keep Auth for token issuance/validation only; **presigned S3 PUT** for media so large payloads never traverse Auth; cached read path for browse/search. |
| 3 | **Contact-phone harvesting.** Any authenticated customer can enumerate `pgId`s via list/search and scrape every owner's phone from `GET /v1/pgs/{pgId}`. No click-to-reveal, per-user reveal quotas, or audit trail. | Owner PII exposed to bulk scraping; DPDP/compliance and spam risk; competitors can harvest entire catalog. | **Click-to-reveal**: omit `contactPhone` from detail; add `POST /v1/pgs/{pgId}/contact/reveal` with per-user/day quotas (fail-closed Redis); **`contact_reveal_log`** audit table; `contact_reveal_*` metrics and abuse alerts. See TRD §19. |
| 4 | **Phone number recycling.** Indian mobile numbers are reassigned by carriers. Person B who receives Person A's recycled number can `LOGIN` with OTP sent to their own handset and inherit A's account. | Account takeover without attacker tricks; wrong user's profile, browse history, and session access. | Track `last_login_at`; **step-up on stale accounts** (e.g. inactive > 180 days → email OTP or recovery flow before full session); optional **recovery email** on profile; **`DELETE /v1/users/me`** so users can release a number before porting; admin runbook to reassign/release numbers. See TRD §19. |
| 5 | **[Fixed in V1, 2026-12-13: `DELETE /v1/users/me`]** **Account / data deletion (DPDP Act 2023).** No self-service or documented flow to erase user PII across Auth, User, and Media services. | Regulatory exposure; users cannot exercise erasure rights; orphaned profile/media after auth row removed. | **`DELETE /v1/users/me`** (or deletion-request + grace period): revoke all `refresh_sessions`, delete `user` profile, unlink/delete profile media, delete or anonymize `user_auth`; document retention for audit/legal holds; export-before-delete optional. See TRD §19. |
| 6 | **Image thumbnail generation.** V1 list cards and profile avatars would benefit from smaller `thumb.jpg` assets; serving full originals in grids increases bandwidth and load time at scale. | Slower browse/search on mobile networks; higher CloudFront egress cost as catalog grows. | Async resize job on upload → `images/{mediaId}/thumb.jpg`; `thumbnailUrl` / `profilePhotoUrl` MAY point at thumb; keep `url` on detail as original or add explicit `originalUrl`. See TRD §7.2, §19. **V1**: all public image URLs use `original.{ext}` only. |
| 7 | **Zero-downtime schema migrations (expand/contract).** V1 drains traffic before `migrate deploy`, so rolling deploys never run old + new pods against an incompatible schema. At scale or with frequent releases, brief maintenance windows become costly. | V1: acceptable planned downtime (≤ 5 min) per schema-changing release. V2: need rolling deploys without downtime as traffic and release cadence grow. | Expand/contract checklist per migration (add nullable → backfill → enforce → remove old); no breaking renames/drops in the same release as dependent code; multi-release migration plans; staging overlap tests with old + new pods. See TRD §10.2, §19. **V1**: maintenance-window deploy (§10.2). |
| 8 | **Search cache version-namespace invalidation.** V1 uses TTL-only cache; list/search can show stale data for up to 5 minutes after admin edits because hashed keys cannot be targeted for `DEL` without extra bookkeeping. | Admins may believe a listing update is live in browse/search when it is not; support confusion; brief incorrect availability/rent in cached pages. | **`INCR search:cache:version`** on PG create/update/delete and room PATCH; include version in cache key (`search:cache:v{version}:{hash}`). See TRD §11.5, §19. **V1**: TTL-only + documented staleness (§4.9). |
| 9 | **Access-token revocation latency on logout / device revoke.** `logout` blacklists only the presented token's `jti` and `DELETE /v1/auth/sessions/{id}` blacklists none; refresh sessions are revoked but other devices' access tokens stay valid until expiry (≤ 15 min). No per-session `jti` or revocation epoch. | "Log out everywhere" / per-device revoke do not immediately stop a stolen or revoked device — it keeps full access for up to one access-token TTL (admin actions included). | **Revocation epoch** (`token_version` on `user_auth`, checked per request) or per-session `jti` blacklist on logout-all / per-device revoke. See TRD §12.1, §19. **V1**: refresh sessions revoked immediately; accept ≤ 15-min access-token window; keep access TTL short. |
| 10 | **Private media served via public CDN (no signed URLs).** Media objects — including profile photos — are public on CloudFront/S3; the §7.5.2 owner-only *metadata* check does not protect the bytes. | The media-IDOR "fix" is moot for the actual file: anyone with the URL (no JWT) can fetch a profile photo indefinitely, even after unlink/delete (until orphan cleanup + CDN cache expiry). | **Signed URLs / signed cookies** with short TTL for private media; split public (PG images) vs private (profile photos) buckets/prefixes. See TRD §12.1, §19. **V1**: rely on unguessable UUID keys + OAC + blocked public ACLs; document profile photos as effectively public; never embed in unauthenticated pages. |
| 11 | **Stuck `PROCESSING` idempotency rows.** A process crash between insert-`PROCESSING` and `COMPLETED`/`FAILED` leaves the row; retries with the same key return `409 IDEMPOTENCY_IN_PROGRESS` until the 24h cleanup (§4.8). | A crash mid-upload / mid-PG-create blocks that exact operation for up to 24h — worst during incidents that cause restarts; clients cannot retry without a new key. | **Short `PROCESSING` lease** (`processing_expires_at`, ~60–120 s) with safe stale-takeover (S3 is content-addressed; PG insert is transactional). See TRD §4.8, §19. **V1**: bounded ≤ 24h via cleanup; alert on `PROCESSING` rows older than a few minutes. |
| 12 | **Cron jobs run on every instance (no single-runner).** `@nestjs/schedule` fires orphan/idempotency/session cleanup in every replica (≥ 2, autoscaled) — concurrent runs, duplicate work, S3-delete races on the same `link_count = 0` rows. | Wasted S3 API spend and error noise at 02:00; the "delete S3 then delete DB" steps interleave across replicas. Low correctness impact at V1 scale but grows with instance count. | **Distributed lock** (Redis `SET NX` lease / Postgres advisory lock) or a dedicated singleton scheduled task (ECS Scheduled Task / K8s CronJob). See TRD §7.6, §19. **V1**: deletes target `link_count = 0` (collisions are mostly wasted effort); monitor cleanup errors. |

**V1 mitigations** (implement now, replace in V2):
- Run Auth Service with ≥ 2 instances, circuit breakers, and bulkheads (TRD §9.4).
- Strict security groups: deny inbound to User/Media/PG from `0.0.0.0/0`; limit who can reach the private subnet.
- Store `INTERNAL_SERVICE_KEY` in Secrets Manager; never log or expose in client responses.
- Monitor Auth Service error rate, latency, and event-loop lag; alert before total outage.
- Contact phone: JWT required to browse (§8.5); general API rate limits (§12.7); **never log `contactPhone`** in access or app logs; alert on anomalous PG-detail volume per user (ops dashboard — no hard block in V1).
- Phone recycling: document known risk in privacy policy / ops runbook; **manual admin phone update** via support ticket if user reports number change; no automated recycle detection in V1.
- DPDP deletion: **manual deletion via admin/support** in V1 (admin soft-deletes user, revokes sessions); minimize PII collected; publish privacy policy stating erasure request process until self-service ships.
- Schema migrations: **maintenance-window deploy** for any prod release with DB changes (drain → migrate → deploy → verify → restore); prefer §13.2 Sunday window when practical; target ≤ 5 min downtime.
- Search cache: **TTL-only in V1** — no invalidation on admin writes; document ≤ 5 min staleness in admin/ops runbook; detail endpoint uncached.
- Access-token revocation: refresh sessions are revoked immediately on logout; **document the ≤ 15-min access-token window** as accepted; keep the access TTL short; per-session `jti` / revocation epoch deferred to V2.
- Private media: keep S3 public ACLs blocked + CloudFront OAC; treat UUID keys as the only obscurity; **never embed profile-photo URLs in unauthenticated pages**; signed URLs deferred to V2.
- Idempotency `PROCESSING`: rely on the 24h cleanup as the backstop; **alert on `PROCESSING` rows older than a few minutes**; lease/TTL stale-takeover deferred to V2.
- Cron single-runner: accept duplicate runs at V1 scale (idempotent `link_count = 0` deletes); **alert on cleanup-job errors / S3 delete failures**; distributed lock deferred to V2.

---

## Executive Summary

**Overall quality score: 7.5 / 10**

An above-average, well-structured TRD with real schemas, sequence diagrams, error catalogs, and a coherent "single auth checkpoint" security narrative. Refresh-token storage, **refresh-token reuse detection**, **role re-read from `user_auth` on token refresh**, **HMAC-SHA256 OTP storage**, media orphan cleanup, `sort` whitelisting, **SIGNUP anti-enumeration**, **SMS abuse defenses (CAPTCHA + global caps)**, **trusted client IP behind ALB (§12.7.1)**, **PG detail batch media fetch**, **PG list thumbnail resolution (§4.5.2, §8.5.3)**, **search correctness (PG-level availability, `startingRent`, `totalElements` — §11.1)**, link-before-commit media consistency, **city/amenity lookup tables**, **write idempotency keys**, **Redis degradation policy**, **search/pagination validation**, **media GET access control**, **user profile GET/PUT access control**, **phone input contract**, **V1 original-only image URLs**, **V1 maintenance-window schema migrations**, **RDS Proxy connection pooling**, **admin bootstrap script**, **mandatory `admin_audit_log`**, and **V1 TTL-only search cache (documented staleness)** are **fixed** — see [Fixed in TRD](#fixed-in-trd). Twelve items (shared internal key, Auth-as-gateway SPOF, contact-phone reveal-gating, phone recycling, DPDP account deletion, **image thumbnails**, **zero-downtime expand/contract migrations**, **search cache version-namespace invalidation**, **access-token revocation latency**, **private-media signed URLs**, **stuck idempotency `PROCESSING` rows**, **single-runner cron**) are **deferred to V2** — see [To Be Fixed in V2](#to-be-fixed-in-v2).

**Major risks for V1 (must fix before ship):** None of the original TRD design blockers remain open — see [Missing Requirements](#missing-requirements) and [To Be Fixed in V2](#to-be-fixed-in-v2) for accepted gaps.

**Readiness assessment:** Auth abuse defenses, token storage, PG detail/list media resolution, search filter semantics, and cross-service media link/unlink consistency are implementable as specified. V1 can proceed with V2-deferred architecture items mitigated as documented.

---

## Missing Requirements

| # | Missing / Unclear | Impact |
|---|---|---|
| 1 | **Feature flags.** Not mentioned. No way to dark-launch or kill a misbehaving path without redeploy. | Medium |
| 2 | **Content safety.** No NSFW/illegal-image moderation or virus scanning on uploads — only MIME magic-byte checks. | Medium |
| 3 | **Secret rotation.** No rotation strategy for `JWT_SECRET` (HS256, no `kid`/overlap → rotating logs everyone out) or `INTERNAL_SERVICE_KEY`. | Medium |
| 4 | **Cron timezone.** Cleanup runs "02:00 UTC" but maintenance window is "02:00–04:00 IST." Inconsistent. | Low |

---

## Critical Issues (Must Fix Before Coding)

All items previously listed here are resolved — see [Fixed in TRD](#fixed-in-trd) and [Resolved in TRD](#resolved-in-trd) below.

### Resolved in TRD

| Severity | Area | Issue | TRD resolution |
|---|---|---|---|
| **High** | Security | Account-existence enumeration on SIGNUP (`409` on `otp/send`) | Uniform `200` on send; `409` only on SIGNUP verify after OTP (§5.4.1, §5.4.2) |
| **High** | Security / Cost | SMS pumping / toll fraud | CAPTCHA on `otp/send`, global SMS caps, per-IP daily limits, metrics/alerts (§5.2.4, §12.1, §15.3) |
| **High** | Security / Cost | Per-IP rate limits ineffective behind ALB (shared ALB IP or spoofed `X-Forwarded-For`) | §12.7.1 trusted client IP: ALB-only inbound, `trustProxy`, `getClientIp(req)`; §9.2 SG; §16.2 tests (TRD v1.23) |
| **High** | Performance | N+1 media fetch on PG detail (per-image `GET /v1/media/{mediaId}`) | Batch endpoint `GET /internal/v1/media/batch?ids=...`; PG detail uses one S2S call (§7.5.3, §8.5.4, §18.3) |
| **High** | Scalability | Connection pool exhaustion — autoscaled instances × `connection_limit` overrun RDS | §10.1.1 RDS Proxy (one per DB); connection budget; runtime `DATABASE_URL` → proxy; migrations via `DATABASE_URL_DIRECT` (TRD v1.18) |
| **Medium** | Media consistency | Link/unlink best-effort across services (commit before link → orphan cleanup deletes referenced files) | §4.7 link-before-commit on attach with compensating unlink; unlink-after-commit on detach; updated §6.3, §8.4, §7.6, sequence diagrams |
| **High** | Write idempotency | §2.3 vs §7.5.1/§17.3 contradicted on upload; no admin PG dedupe | §4.8 mandatory `X-Idempotency-Key`; `media_idempotency_keys` / `pg_idempotency_keys`; §7.5.1, §8.4.1, §17.3 aligned (TRD v1.11) |
| **High** | Redis degradation | Fail-open vs fail-closed unspecified for OTP, rate limits, blacklist, cache | §4.9 per-feature policy; Auth/PG health probes; metrics/alerts (TRD v1.12) |
| **Medium** | Search / pagination | Inverted rent range silent empty results; `size`/`page` bounds undefined; wrong `FULL` filter; wrong `startingRent` / `totalElements` on filtered search | `minRent ≤ maxRent` validation; §4.5 / §4.5.2 pagination; §11.1 CTE query (`pg_agg` → `filtered_pgs`); PG-level availability (TRD v1.15, v1.24, v1.25) |
| **Medium** | Security | IDOR on `GET /v1/media/{mediaId}` | Owner-only for `CUSTOMER`; ADMIN override; PG images via batch on detail (§7.5.2, TRD v1.15) |
| **Medium** | Security | IDOR on `GET /v1/users/{userId}` / `PUT` (profile PII scraping) | Owner-only for `CUSTOMER`; ADMIN override; `403` before row load; `GET /v1/users/me` alias (§6.3.2–§6.3.4, TRD v1.23) |
| **High** | Database / deploy | Zero-downtime migration discipline unspecified | V1 maintenance-window deploy for schema changes (§10.2); expand/contract deferred to V2 (§19, TRD v1.17) |
| **Medium** | Security / ops | Admin bootstrapping undefined; `admin_audit_log` optional | §5.7 bootstrap CLI + mandatory `admin_audit_log` in `auth`; Auth proxy audit interceptor (TRD v1.19) |
| **Medium** | Security | JWT `role` claim copied from prior access token on refresh — demoted admin keeps `ADMIN` indefinitely | §5.4.3 re-reads `user_auth.role` on every refresh; never copies from prior token (TRD v1.26) |

---

## Design Improvements

Still open — see [Fixed in TRD](#fixed-in-trd) for items already addressed (media attach ordering §4.7; write idempotency §4.8; Redis degradation §4.9; partial SMS/CAPTCHA metrics §15.1–§15.3; city/amenity lookup tables §8.2; HMAC-SHA256 OTP storage §5.2.4; admin bootstrap + audit log §5.7).

| Area | Recommendation | Benefit |
|---|---|---|
| Media upload transport | Presigned S3 PUT + async confirm (V2 gateway split). Idempotency keys (§4.8) fix retry safety in V1; presigned PUT still removes large payloads from Auth proxy path. | Lower Auth CPU/network load at scale. |
| Search pagination | Keyset/cursor pagination for deep pages; cache or approximate `totalElements`. | `OFFSET` + `COUNT(*)` over multi-join queries degrades badly past a few pages (§11). |
| Cache invalidation | **V1 resolved** — TTL-only with documented ≤ 5 min staleness (§4.9, §11.5). **V2:** version namespace (`INCR search:cache:version` on PG write). | Hashed-param keys need version prefix or key tracking for targeted invalidation; V1 avoids blind `DEL` or broken invalidation claims. |
| Concurrency | Add `version` column (optimistic locking) to `pg`/`pg_rooms`; support `If-Match`/ETag. | Prevents lost updates when two admins edit the same listing. |
| Observability (remainder) | Add refresh-failure rate, contact-reveal rate, signup funnel metrics; explicit SMS spend tracking beyond the cap-block counter. | §15.1–§15.3 cover OTP send, CAPTCHA, and global SMS cap — not full funnel or contact-scrape detection. |

---

## Edge Cases Not Covered

1. **Abandoned signup, then deleted photo.** Photo uploaded at signup (`link_count = 0`), profile not finished for >24h → cleanup deletes media → later `POST /v1/users` fails media validation. *Expected:* extend grace for uploads with pending profile intent, or require link at upload time for profile flow.
2. **Soft-deleted PG storage leak.** `DELETE` sets `is_active=false`; media still linked (`link_count > 0`), so cleanup never reclaims it. *Expected:* deletion path that unlinks/GCs media, or document intentional retention.
3. **Hard-delete cascade leaves S3 objects.** `ON DELETE CASCADE` removes `pg_media` rows but caller must call `unlink` — if missed, `link_count` stays > 0 and storage leaks. *Expected:* unlink on cascade or periodic reconciliation job.
4. **Parallel refresh from a SPA.** Two 401s → two refreshes; DB transaction limits double-refresh, but the losing tab may replay a just-revoked token and trigger §5.4.3 step 7 (revoke-all). *Mitigation (optional):* short grace window on recently revoked tokens.
5. **Concurrent `POST /v1/users`.** TOCTOU between "check no row" and insert; rely on PK conflict → `409`, not the SELECT.
6. **`size=0` / huge `amenities` list.** `size` bounds fixed in §4.5; amenity count cap (≤10) still applies on create — search `amenityIds` parse/count limits remain implementation detail.

---

## Failure Scenarios

| Scenario | What happens today | Recovery mechanism to add |
|---|---|---|
| **Redis down** | **Fixed (TRD v1.12):** OTP/rate limits/SMS caps/JWT blacklist → fail-closed `503`; search cache → PostgreSQL bypass; Auth readiness fails; PG readiness passes; `POST /auth/refresh` unaffected (§4.9). | Implement §4.9 guards; chaos test Kill Redis mid-traffic; P1 alert on `redis_operation_errors_total`. |
| **SMS provider down/slow** | OTP stored in Redis, send fails → `503`, attempt may still count toward quota; user stuck. | Don't persist/charge quota until send succeeds; secondary provider failover. |
| **Auth Service degraded/OOM** | Entire platform unreachable (SPOF — V2 fix). | V1: min 2 instances, circuit breakers, alerts. V2: gateway split + presigned uploads (see [To Be Fixed in V2](#to-be-fixed-in-v2)). |
| **DB insert fails after S3 PutObject** | **Fixed (TRD v1.11):** retry with same `X-Idempotency-Key` + file fingerprint returns cached response without second PutObject (§4.8, §7.5.1). Orphan `link_count = 0` objects still reclaimed after 24h (§7.6). | Implement §4.8 idempotency tables + integration tests for upload retry after partial failure. |
| **User/PG commits reference but `link` S2S fails** | **Fixed (TRD v1.8):** attach paths call `link` before DB commit; commit failure triggers compensating unlink (§4.7). | Implement §4.7 in User/PG services; integration tests for link-then-failed-commit. |
| **Missed `unlink` after detach** | `link_count` stays inflated; file retained (storage leak, not broken images). | Log/retry unlink; optional nightly reconciliation (V2). |
| **Bad Prisma migration during prod deploy** | **Fixed (TRD v1.17):** V1 drains traffic before `migrate deploy` — no old + new pods on incompatible schema (§10.2). | Implement maintenance-window runbook; rehearse rollback (app revert; migrations not auto-reversible). V2: expand/contract for rolling deploys. |
| **Refresh-token theft** | **Fixed (TRD v1.22):** rotation on every refresh; replay of revoked `token_hash` revokes all sessions → `401 TOKEN_REUSE_DETECTED` (§5.4.3 step 7). | Implement §5.4.3 steps 6–7; integration test in §16.2; alert on `refresh_token_reuse_detected_total` spikes. V2: device binding; anomaly alerts. |

---

## Scalability Concerns

**Breaks at 10× (≈10k concurrent, ~100k+ users, ~50k listings):**
- **Search `OFFSET` + `COUNT(*)`** over `pg ⋈ pg_rooms ⋈ pg_amenities` slows; deep pages + total counts blow the 400 ms p95.
- **Connection pool exhaustion** — mitigated by RDS Proxy + §10.1.1 connection budget; revalidate when RDS instance class or autoscale max changes.
- **PG detail media** — batch fetch (§7.5.3) limits Media S2S to one call per detail view (fixed in TRD v1.7).
- **`refresh_sessions` table growth** — mitigated by optional cleanup cron (§5.3); ensure index on `token_hash` stays hot under load.

**Breaks at 100×:**
- **Auth Service is the wall** *(V2 fix)* — every request double-hops; JWT verify + proxy + upload streaming saturate it before downstream services feel load. See [To Be Fixed in V2](#to-be-fixed-in-v2).
- **Single Redis namespace** for cache + rate-limit + OTP + blacklist → hot keys / noisy-neighbor.
- **PostgreSQL search** exceeds the doc's own ~50k threshold → mandatory OpenSearch/CDC migration, but the required event bus doesn't exist in V1.
- **Cache stampede** on popular search keys at 5-min TTL without request coalescing.

---

## Questions for the Author

1. What is the **V2 timeline** for mTLS/signed S2S tokens and Auth/gateway split? (Deferred — see [To Be Fixed in V2](#to-be-fixed-in-v2).)
2. ~~How are **contact phone numbers** protected from mass scraping?~~ **Deferred to V2** — click-to-reveal + audit (see [To Be Fixed in V2](#to-be-fixed-in-v2) #3, TRD §19).
3. ~~What is the **zero-downtime migration** strategy (expand/contract)?~~ **V1 resolved** — maintenance-window deploy for schema changes (§10.2). **Expand/contract deferred to V2** (§19, TRD v1.17). Are there feature flags?
4. ~~How is the **first admin** created, and is `admin_audit_log` mandatory?~~ **Fixed** — §5.7 bootstrap CLI + mandatory `admin_audit_log` in `auth` (TRD v1.19).
5. ~~Is **`image/mp4`** a typo for `video/mp4`?~~ **Fixed** — `video/mp4` in §7.4 (TRD v1.15).
6. ~~Are **thumbnails** in V1?~~ **Deferred to V2** — V1 uses `original.{ext}` for all image URLs; async `thumb.jpg` in §19 (TRD v1.16).
7. ~~What is the **DPDP-compliant account/data deletion** plan?~~ **Deferred to V2** — self-service `DELETE /v1/users/me` + cross-service cascade (see [To Be Fixed in V2](#to-be-fixed-in-v2) #5, TRD §19).
8. ~~Is **reuse detection** (revoke all sessions on replay of revoked refresh token) a hard requirement?~~ **Fixed** — mandatory in §5.4.3 step 7; `401 TOKEN_REUSE_DETECTED`; §16.2 test aligned (TRD v1.22).

---

## Testing Recommendations

**Unit**
- `sort` whitelist rejects non-allowed columns/directions and injection-like payloads (§4.5.1 guard — **fixed in TRD**).
- `@IsIndianPhone()`: accepts exactly `^[6-9]\d{9}$`; rejects `+91`, `0`-prefix, spaces (§4.3)
- OTP attempt counter + lockout transitions; quota not consumed on SMS provider failure.
- OTP verify uses HMAC-SHA256 + `timingSafeEqual` (not bcrypt or `===`).
- CAPTCHA verify failure → `400 CAPTCHA_FAILED`, no SMS sent; mock provider `test-pass` in dev.
- `getClientIp(req)` with `TRUST_PROXY_HOPS=1`: spoofed leftmost `X-Forwarded-For` ignored; ALB-appended IP used (§12.7.1).
- OTP/general IP rate limits: rotating fake `X-Forwarded-For` does not bypass bucket keyed on trusted IP.
- Global SMS cap → `503 SMS_TEMPORARILY_UNAVAILABLE`; counter increments only when SMS actually sent.
- SIGNUP send anti-enumeration: `200` for existing phone, no SMS; verify returns `409` after valid OTP.
- Refresh rotation + **reuse detection** (replaying a revoked token revokes all sessions → `401 TOKEN_REUSE_DETECTED` — **fixed in TRD §5.4.3**).
- Refresh **re-reads `user_auth.role`** for new access token: promoted user gets `ADMIN` on next refresh; demoted user gets `CUSTOMER` on next refresh (never copy role from prior access token — §5.4.3).
- `minRent > maxRent` → `400 VALIDATION_ERROR`; PG list/search pagination (`size` 1–20, `size=21` → `400`); admin users `size` 1–100; page past end → empty `200` (§4.5, §4.5.2)
- `availability=FULL`: mixed-availability PG excluded; all-zero PG included (§11.3)
- `startingRent` on filtered search = `MIN(rent)` over all room types (§11.1)
- `totalElements` = distinct filtered PG count, not joined row count (§11.1.1)
- `GET /v1/pgs` with `size=20`: exactly one Media batch S2S call for all `thumbnailUrl`s (§8.5.3)
- `GET /v1/media/{mediaId}`: non-owner `CUSTOMER` → `403`; owner and ADMIN succeed (§7.5.2)
- `GET /v1/users/{userId}` / `PUT`: non-owner `CUSTOMER` → `403`; owner and ADMIN succeed (§6.3.2, §6.3.4); `GET /v1/users/me` returns own profile (§6.3.3)
- SHA-256 refresh lookup by `token_hash` (no full-table scan).

**Integration (Testcontainers / LocalStack)**
- Refresh lookup performance: constant-time lookup independent of user count (100k sessions seeded).
- Media link/unlink → cleanup deletes only `link_count = 0` rows; linked profile/PG media retained.
- PG detail batch media: 20-image PG triggers exactly one `GET /internal/v1/media/batch` S2S call; missing linked ID → `503`.
- PG create: link before transaction; compensating unlink on transaction failure (§4.7); idempotent retry with same `X-Idempotency-Key` returns same PG (§4.8)
- Media upload retry: same idempotency key + same file → one S3 object; DB insert failure then retry → cached `201` (§4.8).
- User profile create: link before insert; compensating unlink on insert failure (§4.7).
- Search `availability=FULL`: seed PG with mixed room availability → excluded; all-zero → included (§11.3)
- Search with `minRent` filter: `startingRent` on card equals global `MIN(rent)`, not filter-scoped minimum (§11.1)
- Search `totalElements` matches `COUNT(*)` over `filtered_pgs`, not `pg_rooms` join row count (§11.1.1)
- `InternalRequestGuard` rejects missing/forged `X-Internal-Service-Key` (V1 baseline); forged `X-User-Role: ADMIN` rejected once V2 signed headers / mTLS land.
- Search cache **TTL-only (V1)**: after admin PG write, same search query returns cached (stale) results until entry expires (≤ 5 min); `GET /v1/pgs/{pgId}` reflects DB immediately. **V2:** version bump invalidates all search caches (§11.5).
- Multi-device: login on two devices → both refresh tokens valid; logout revokes all.

**Contract**
- OpenAPI 3.1 conformance for every public endpoint; error envelope (§17.1) + `code` catalog stability.
- Auth↔internal header contract (`X-User-Id`/`X-User-Role`/`X-Request-Id`) via Pact.
- Media internal link/unlink contract between User/PG and Media services.

**Load (k6)**
- Refresh endpoint at 1k concurrent with 100k seeded sessions (must stay O(1) per request).
- PG detail at max images (20): exactly one Media batch S2S call per request; p95 < 300 ms.
- Search at deep pagination + high-cardinality filters; p95 < 400 ms; DB connection ceiling not breached.
- Media upload throughput through Auth (or via presigned PUT) at the 10 MB limit.

**Resilience / Chaos**
- Kill Redis mid-traffic → §4.9 degradation: Auth OTP/proxy `503`; PG search bypasses cache; no silent fail-open on rate limits or blacklist (chaos test)
- Kill SMS provider → failover and quota correctness.
- Kill one downstream → circuit breaker opens, Auth returns 503, browse/search degrade gracefully.
- Prod deploy with schema change → maintenance window: drain → migrate → deploy → verify → restore; no traffic during schema transition (§10.2).
- SMS-pumping simulation → spend circuit breaker trips and alerts fire.
- Simulate failed DB commit after successful `link` → compensating unlink; `link_count` returns to prior state.
- Simulate failed `unlink` after detach → reference removed in User/PG DB; retry unlink; image still served until unlinked + 24h grace.

---

## Final Verdict

**Implement**

The TRD fixes refresh-token storage, **refresh-token reuse detection**, **role re-read from `user_auth` on token refresh**, HMAC-SHA256 OTP storage, media orphan cleanup, `sort` whitelisting, SIGNUP anti-enumeration, SMS abuse defenses, **trusted client IP for per-IP rate limits behind ALB (§12.7.1)**, PG detail batch media fetch, **PG list thumbnail resolution (`size` max 20 + one batch per page — §4.5.2, §8.5.3)**, **search correctness (PG-level `FULL`/`AVAILABLE`, `startingRent`, `totalElements` — §11.1)**, link-before-commit media consistency, city/amenity lookup tables, write idempotency keys, Redis degradation policy, search rent-range validation, pagination bounds, media GET access control, phone input contract, V1 original-only image URLs (thumbs deferred to V2), V1 maintenance-window schema migrations (expand/contract deferred to V2), RDS Proxy connection pooling, and **V1 TTL-only search cache with documented staleness** — see [Fixed in TRD](#fixed-in-trd). The overall structure (service boundaries, schemas, observability, testing strategy, deployment) is solid and ready to build.

**Still address for production quality** (not TRD design blockers): see [Missing Requirements](#missing-requirements) (feature flags, content safety, etc.).

**Planned for V2** (accepted architectural debt for V1 — see [To Be Fixed in V2](#to-be-fixed-in-v2)):

1. Internal-trust security model (single shared `INTERNAL_SERVICE_KEY` → impersonation)
2. Auth-Service-as-everything topology (SPOF + upload streaming bottleneck)
3. Contact-phone reveal-gating (click-to-reveal, quotas, audit log)
4. Phone number recycling policy (stale-account step-up, recovery email, self-release)
5. Account / data deletion (DPDP self-service erasure across services)
6. Image thumbnail generation (`thumb.jpg` async resize; smaller list/avatar URLs)
7. Zero-downtime schema migrations (expand/contract for rolling deploys without downtime)
8. Search cache version-namespace invalidation (`INCR search:cache:version` on PG writes)
9. Access-token revocation latency on logout-all / per-device revoke (per-session `jti` or revocation epoch)
10. Private media via public CDN (signed URLs / public-vs-private bucket split)
11. Stuck idempotency `PROCESSING` rows (short lease + safe stale-takeover)
12. Single-runner cron coordination (distributed lock / dedicated scheduled task)

Auth and media subsystems are **implementable** as specified including CAPTCHA, SMS caps, batch fetch, §4.7 link-before-commit, and V1 original-only image delivery.
