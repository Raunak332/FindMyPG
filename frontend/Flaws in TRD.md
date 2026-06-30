# Flaws in TRD — FindMyPG Frontend TRD (Mobile V1)

> Pre-implementation design review of `FindMyPG - Frontend TRD (Mobile V1).md` against Backend TRD v1.33.
> This document tracks flaws, fixes, and open items — it does not replace the TRD.
>
> **Companion:** [Backend flaws tracker](../backend/Flaws%20in%20TRD.md)
>
> **Last reviewed:** 2026-06-30

---

## Fixed in TRD

| Original flaw | TRD / code fix | Status |
|---|---|---|
| **Admin Create PG missing required fields** | Frontend §3.15–§3.16: `pgName`, `address`, `contactName`, `contactPhone`, optional `pgDescription`, `latitude`/`longitude` aligned with Backend §8.4.1 | **Fixed** (Frontend TRD v1.1) |
| **`profileComplete` local flag vs server** | §4.6, §5.1, §5.4: `GET /v1/users/me` is source of truth; no persisted `profileComplete` flag | **Fixed** (Frontend TRD v1.1) |
| **Deep links lost on app kill** | §2.5: persist `pendingDeepLink` in SecureStore with 24h TTL | **Fixed** (Frontend TRD v1.1) |
| **Age validation doc drift (`users/TRD.md` 13–120)** | Backend `users/TRD.md` + Frontend §8.1: **16–100** only | **Fixed** |
| **OTP remaining attempts in message only** | Backend §5.4.2 `details[].remainingAttempts`; Frontend §3.4 maps structured field | **Fixed** (Backend v1.33 + Frontend v1.1) |
| **Upload timeout mismatch (10s proxy vs mobile)** | Backend §9.4: multipart proxy **120s**; Frontend §15 #4 client timeout **120s** | **Fixed** (Backend v1.33 + Frontend v1.1) |
| **PG detail hard-503 on missing media** | Backend §8.5.4: omit missing images, `200`; metric `pg_detail_media_missing_total`; PG service implemented | **Fixed** (Backend v1.33) |
| **Search `amenityIds` unbounded** | Backend §8.5.5: max 10, no duplicates, active FK; PG search service validates | **Fixed** (Backend v1.33) |
| **Admin "Browse/Edit" undefined** | Frontend §3.14: uses customer browse/search (no admin-only list in V1) | **Fixed** (Frontend TRD v1.1) |
| **Image reorder on edit undocumented** | Frontend §3.16: V1 `add` appends only; no reorder API | **Fixed** (Frontend TRD v1.1) |
| **PG detail 503 for missing media (frontend doc)** | §2.4, §3.8, §6.1: `200` with partial images; `503` only on service failure | **Fixed** (Frontend TRD v1.2) |
| **`tel:+91` double prefix on Call** | §3.8, J3, §14.3, §15 #25: use E.164 `contactPhone` as-is | **Fixed** (Frontend TRD v1.2) |
| **`pendingRoute` vs `pendingDeepLink` mismatch** | §5.1: SecureStore is source of truth; in-memory mirror only | **Fixed** (Frontend TRD v1.2) |
| **`ApiError.details` missing `remainingAttempts`** | §6.2 typed envelope aligned with Backend §5.4.2 | **Fixed** (Frontend TRD v1.2) |
| **Search `amenityIds` not documented on frontend** | §3.7, §8.1: max 10, no duplicates | **Fixed** (Frontend TRD v1.2) |
| **Room repeater fields unspecified** | §3.15, §8.1: `roomType`, `totalRooms`, `availableRooms`, `monthlyRent` | **Fixed** (Frontend TRD v1.2) |
| **Browse sort incomplete (2 of 4 values)** | §3.6: all four sort options documented | **Fixed** (Frontend TRD v1.2) |
| **Pagination off-by-one** | §6.1: stop when `(page + 1) >= totalPages` | **Fixed** (Frontend TRD v1.2) |
| **CAPTCHA "no re-waste on 503" contradiction** | §2.4: reset Turnstile; new `captchaToken` each resend | **Fixed** (Frontend TRD v1.2) |
| **Sessions `deviceLabel` null on mobile** | §3.12: fallback to `userAgent` | **Fixed** (Frontend TRD v1.2) |
| **Admin users list shows nonexistent `profilePhotoUrl`** | §3.18: list envelope has no photo URL | **Fixed** (Frontend TRD v1.2) |
| **Role stale after token refresh** | §4.7, §7.3: decode `role` from new JWT after refresh | **Fixed** (Frontend TRD v1.2) |
| **OpenAPI codegen from live `/docs-json`** | §6, §16.7: pin `contracts/openapi.json` per release | **Fixed** (Frontend TRD v1.2) |
| **Push permission prompt without backend** | §12.4: defer prompt V1; stub linking only | **Fixed** (Frontend TRD v1.2) |
| **Account deletion UI unspecified** | §3.10: "Request account deletion" mailto/support | **Fixed** (Frontend TRD v1.2) |
| **Maps/directions open question** | §3.8: optional `geo:` intent when lat/lng present | **Fixed** (Frontend TRD v1.2) |
| **`contactPhone` E.164 display rules missing** | §3.8, §14.3: dial vs display formatting | **Fixed** (Frontend TRD v1.2) |
| **Cities/amenities response envelope** | §6.1: `{ content: [] }` paginated shape | **Fixed** (Frontend TRD v1.2) |
| **Admin phone search** | Removed V1 — paginated user browse only; Auth rejects `?phoneNumber=` with `400` | **Removed** (Backend v1.34 + Frontend v1.3) |
| **Contact-phone display** | V1 show on PG detail on load; optional responsible-use footnote; click-to-reveal V2 | **Resolved** (Frontend TRD v1.4; Backend §8.5.4 / §19) |
| **Biometric app unlock** | §7.6: BiometricLock, protected refresh storage, Account toggle; client-only | **In scope V1** (Frontend TRD v1.5; Backend v1.35 — no API changes) |
| **Profile gate (dual enforcement)** | Client: splash + interceptor; Server: Auth `403 PROFILE_INCOMPLETE` on gated routes (§5.6.1) | **Fixed** (Frontend v1.6 + Backend v1.36 + Auth `UsersClient`) |
| **Turnstile WebView for OTP** | V1: Turnstile in WebView on OTP screen; `EXPO_PUBLIC_TURNSTILE_SITE_KEY` | **Resolved** (Frontend TRD v1.7) |

---

## Awaiting Product / Stakeholder Decision

| # | Flaw | Impact | Options |
|---|---|---|---|
| 1 | **Force update / min version** | Store compliance | Remote config vs hardcode |

---

## To Be Fixed in V2 (Accepted Debt)

| # | Flaw | Why It Matters |
|---|---|---|
| 1 | **Full-size images on list cards** | `original.{ext}` thumbnails on 4G — bandwidth/OOM (Frontend §1.4 #10) |
| 2 | **No admin PG list / soft-deleted restore** | Admins cannot find deleted listings |
| 3 | **No image reorder on edit** | Hero image change requires workaround |
| 4 | **15-min access token after session revoke** | Revoked device keeps access ≤15 min |
| 5 | **Search cache 5-min staleness** | Admin edits lag on list/search |
| 6 | **No maps / directions in app** | Optional `geo:` intent only (Open Question #9) |
| 7 | **English-only V1** | No Hindi/regional i18n |
| 8 | **Universal links config** | No `apple-app-site-association` / assetlinks spec in TRD |
| 9 | **Sessions `device_label` empty on mobile** | No API to send friendly device name at login |
| 10 | **Certificate pinning** | TLS only in V1 (Frontend §14.2) |
| 11 | **Contact-phone click-to-reveal** | V1 shows number on detail; V2 gated reveal + quotas (Backend §19) |

---

## Open — Implementation / Engineering

| Severity | Area | Issue | Owner |
|---|---|---|---|
| **High** | Security | Contact-phone harvesting — any authed user can scrape detail (Backend §19) | Product + Backend V2 |
| **High** | Security | Phone number recycling → account takeover | Product + Backend V2 |
| **High** | Resilience | Redis outage blocks all authenticated API (Backend §4.9) | Backend + Frontend offline UX |
| **High** | Auth | Parallel refresh → `TOKEN_REUSE_DETECTED` mass logout | Backend + Frontend |
| **Medium** | UX | OTP resend 30s UI vs 3/15min server cap — quota not shown | Frontend |
| **Medium** | API | No `Retry-After` on 429 responses | Backend |
| **Medium** | Profile | Orphan photo cleanup 24h vs delayed profile submit | Backend |
| **Medium** | Admin | Any ADMIN can edit any PG — no ownership | Product |
| **Medium** | Admin | User management read-only — no suspend/block | Product |
| **Medium** | Contract | OpenAPI merge when downstream down → incomplete codegen | CI + Backend |
| **Medium** | Mobile | Turnstile WebView iOS cookie/ITP failures | Frontend spike |
| **Low** | A11y | Dynamic Type 1.3× cap may clip OTP/rent UI | Design |
| **Low** | Ops | Cron 02:00 UTC vs maintenance 02:00–04:00 IST | DevOps |

---

## Missing Requirements (Frontend)

| # | Missing | Impact |
|---|---|---|
| 1 | **Universal links / App Links** asset files and host verification | Deep links from web broken until configured |
| 2 | **App Store privacy labels** mapping (phone, photos, contact data) | Store submission |
| 3 | **Maestro E2E scenarios** tied to error codes (not just happy paths) | QA |
| 4 | **Offline token refresh when Redis down** | Session loss during infra incidents |
| 5 | **`contactPhone` E.164 display parsing** rules | Formatting bugs on detail screen | **Fixed** (Frontend TRD v1.2 §14.3) |

---

## Critical Issues (Must Fix Before Mobile Sprint)

| Status | Issue |
|---|---|
| **Removed** | Admin phone search (out of scope V1) |
| **Resolved** | Turnstile WebView on OTP screen (V1 accepted) |
| **Resolved** | Contact-phone visible on detail (V1 show-as-is; product sign-off) |
| **Fixed** | Admin create form field spec (§3.15) |
| **Fixed** | Profile gate client + server (v1.6 / Backend v1.36) |
| **Fixed** | Deep link SecureStore persistence |
| **Fixed** | Upload/proxy timeout alignment (120s) |
| **Fixed** | PG detail partial images + E.164 dial (v1.2) |
| **Fixed** | Pagination, amenityIds, room repeater, OpenAPI pin (v1.2) |
| **In scope** | Biometric unlock (Frontend v1.5; no backend API) |

---

## Testing Recommendations (Mobile)

**E2E (Maestro)**
- Signup → profile → browse with airplane mode mid-upload (idempotency key resume)
- Deep link while logged out → OTP → lands on PG detail (kill app mid-flow, restore from SecureStore)
- Admin create PG with all required fields
- OTP wrong 3× → shows `remainingAttempts` from `details`
- Biometric unlock: manual device matrix (§7.6.8); CI uses `EXPO_PUBLIC_BIOMETRIC_MOCK=true`
- Session revoke on second device → access until token expiry (document expected)

**Contract**
- Regenerate types from pinned OpenAPI artifact (not live `/docs-json` during partial deploy)
- Verify Frontend §6.1 endpoint matrix vs Backend `/docs-json`

**Device matrix**
- Turnstile WebView: iOS 15, Android 8, low-memory device
- Image list scroll: 20 cards × full original URLs on 4G

---

## Executive Summary

**Overall quality score: 6.8 / 10** (up from ~4.5 pre-v1.1; v1.2 closes doc-only contract gaps)

Frontend TRD v1.7 — all launch-blocking product decisions are closed. **Mobile implementation can proceed.** Remaining: force update (can defer), store/infra checklist (universal links, privacy labels), and engineering spikes (Turnstile device QA).

**Readiness score: 80 / 100**

---

## Change Log (this tracker)

| Date | Notes |
|---|---|
| 2026-06-30 | Turnstile WebView accepted for V1 (Frontend v1.7) |
| 2026-06-30 | Dual profile gate (Frontend v1.6, Backend v1.36, Auth UsersClient) |
| 2026-06-30 | Biometric app unlock in scope (Frontend v1.5, Backend v1.35 client-only note) |
| 2026-06-30 | V1 contact-phone show-as-is on PG detail (Frontend v1.4) |
| 2026-06-30 | Removed admin phone search (Backend v1.34, Frontend v1.3) |
| 2026-06-30 | v1.2 TRD fixes: partial images, E.164, pagination, amenityIds, room repeater, JWT role refresh, OpenAPI pin, push defer |
| 2026-06-30 | Initial tracker from pre-implementation design review; v1.1 TRD fixes recorded |
