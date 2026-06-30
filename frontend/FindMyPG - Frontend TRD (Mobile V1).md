# FindMyPG — Frontend TRD (Mobile V1)

| Field | Value |
|---|---|
| **Document Version** | 1.7 |
| **Status** | Draft |
| **Source** | Backend TRD v1.36 (`backend/FindMyPG - Technical Requirements Document (V1).md`) |
| **Platforms** | Android 8+ (API 26+), iOS 15+ |
| **Recommended Stack** | React Native 0.76+ (Expo SDK 52+) — Flutter notes in §16 |
| **API Entry Point** | Auth Service only — `https://api.findmypg.com` (prod), `http://localhost:8080` (dev) |
| **Last Updated** | 2026-06-30 |
| **Audience** | Mobile engineers, designers, QA, product |

> **Flaws tracker:** [Flaws in TRD.md](./Flaws%20in%20TRD.md) — open issues, fixes, and product decisions (mirrors backend tracker).

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [User Flows](#2-user-flows)
3. [Screen Inventory](#3-screen-inventory)
4. [Navigation Architecture](#4-navigation-architecture)
5. [State Management](#5-state-management)
6. [API Integration](#6-api-integration)
7. [Authentication](#7-authentication)
8. [Forms & Validation](#8-forms--validation)
9. [Design System](#9-design-system)
10. [Performance](#10-performance)
11. [Offline Support](#11-offline-support)
12. [Push Notifications](#12-push-notifications)
13. [Analytics](#13-analytics)
14. [Security](#14-security)
15. [Edge Cases](#15-edge-cases)
16. [Technical Architecture](#16-technical-architecture)
17. [Open Questions](#17-open-questions)
18. [Risks & Recommendations](#18-risks--recommendations)

---

## 1. Executive Summary

### 1.1 App Purpose

FindMyPG is a cross-platform mobile application that helps students and working professionals in Indian metro cities discover, search, filter, and contact Paying Guest (PG) accommodation owners. V1 delivers phone-OTP authentication with optional **biometric app unlock**, authenticated browse/search, rich PG detail with photo galleries and owner contact, profile management, and a full admin toolkit for listing CRUD, image uploads, room availability, and user browse.

The mobile client is a **production consumer** of the Auth Service gateway — it never talks to internal services (User, Media, PG) directly.

### 1.2 User Personas

| Persona | Goals | V1 Capabilities |
|---|---|---|
| **Priya — Student (Customer)** | Find affordable PG near college; compare rent, amenities, availability; call owner | Signup/login, browse, search/filter, PG detail, tap-to-call |
| **Rahul — Working Professional (Customer)** | Quick search by city and budget on mobile data; save time vs brokers | Same as Priya; optimized list cards and image loading |
| **Ramesh — PG Owner / Ops (Admin)** | Create and maintain listings, upload photos, update availability, remove fraud | Admin flows gated by `role: ADMIN` in JWT; no self-service promote |
| **Support Agent (Admin)** | Browse registered users, view profiles | `GET /v1/admin/users` (paginated list) → `GET /v1/users/{userId}` |

### 1.3 Supported Platforms

| Platform | Min Version | Target | Notes |
|---|---|---|---|
| **Android** | API 26 (Android 8.0) | API 34+ | Material-aligned components; edge-to-edge on API 35+ |
| **iOS** | 15.0 | 17+ | Safe area, Dynamic Type, SF Symbols where applicable |

Single codebase via **React Native + Expo** (recommended). App Store and Play Store distribution. Tablet: phone-first layout; basic tablet scaling in V1 (no dedicated tablet UX).

### 1.4 Assumptions

1. **India-only phones**: Users enter exactly 10 digits (`^[6-9]\d{9}$`); app displays `+91` prefix in UI only — API receives bare digits.
2. **Login required to browse**: All PG list/search/detail endpoints require a valid JWT. There is no guest mode in V1.
3. **Single API base URL**: All traffic to Auth Service (`/v1/*`). OpenAPI at `/docs-json` for type generation.
4. **CAPTCHA on OTP send**: Cloudflare Turnstile embedded in **WebView** for V1 (**product decision: accepted**). Native attestation deferred to V2.
5. **No maps in V1**: `latitude`/`longitude` on PG detail are display-only (copy coordinates / future deep link); no in-app map.
6. **Admin role assignment**: Out-of-band (`bootstrap-admin` CLI). App reads `role` from JWT; admin UI hidden for `CUSTOMER`.
7. **Currency**: INR only; format as `₹8,000/mo` using `en-IN` locale.
8. **Push notifications**: Not backed by V1 APIs — client may register for local/reminder UX only; server push is V2 (§12).
9. **Search cache staleness**: List/search may lag admin edits by up to 5 minutes; detail is always fresh. UI should not imply real-time inventory on list cards.
10. **Original images only**: No CDN thumbnails in V1 — list cards load full `original.{ext}` URLs; client-side image caching and sizing are critical.
11. **Biometric app unlock**: Face ID / Touch ID / fingerprint unlocks an **existing** session on this device after OTP login. **Not** a server auth method — no backend biometric API in V1 (§7.6). First login on a device always requires OTP + CAPTCHA.
12. **Profile gate (dual enforcement)**: Incomplete signup users MUST complete Profile Setup before browse/PG/admin. **Client**: splash routing via `GET /v1/users/me` (`404` → Profile Setup). **Server**: gated API routes return `403 PROFILE_INCOMPLETE` until `POST /v1/users` succeeds (Backend §5.6.1).

---

## 2. User Flows

### 2.1 End-to-End Journeys

#### J1 — New Customer Signup

```
Launch → Splash (session check) → Welcome → Sign Up
  → Phone Entry → CAPTCHA → Send OTP → OTP Verify (SIGNUP)
  → Profile Setup (name, age, optional photo) → POST /v1/users
  → Main App (Browse tab)
```

#### J2 — Returning Customer Login

```
Launch → Splash → Welcome → Log In
  → Phone Entry → CAPTCHA → Send OTP → OTP Verify (LOGIN)
  → GET /v1/users/me
      → 404 PROFILE_NOT_FOUND → Profile Setup
      → 200 → Main App
```

#### J3 — Discover & Contact PG

```
Browse tab (GET /v1/pgs page 0) OR Search tab (filters → GET /v1/pgs/search)
  → Tap card → PG Detail (GET /v1/pgs/{pgId})
  → Swipe photos → Tap Call → native dialer (`tel:` + E.164 `contactPhone` from API — do not prepend `+91` again)
```

#### J4 — Admin Create Listing

```
Admin tab (role=ADMIN) → Create PG (multi-step)
  → Upload images (POST /v1/media/upload × N, each with idempotency key)
  → Fill metadata, rooms, amenities → POST /v1/admin/pg (idempotency key)
  → Success → PG Detail (or Browse tab)
```

#### J5 — Admin Update Availability

```
Admin → Browse or Search tab → PG Detail (admin mode)
  → Edit Rooms → PATCH /v1/admin/pg/{pgId}/rooms
  → Success toast; note list may show stale availability ≤5 min
```

#### J6 — Admin User Browse

```
Admin → Manage → Users → GET /v1/admin/users (paginated, sortable)
  → tap row → User profile (GET /v1/users/{userId})
```

#### J7 — Return Visit (Biometric Unlock)

```
Launch → Splash → BiometricLock (if enabled + valid session in storage)
  → success → read tokens → refresh if needed → GET /users/me → Main
  → fail/cancel → Auth stack (OTP login)
```

#### J8 — Logout

```
Account → Log out → confirm → POST /v1/auth/logout (phone + Bearer)
  → clear secure storage → Auth stack
```

### 2.2 Navigation Flow (High Level)

```mermaid
flowchart TD
    Splash[Splash / Bootstrap]
    Auth{Authenticated?}
  Profile{Profile complete?}
    AuthStack[Auth Stack]
    ProfileStack[Profile Setup Stack]
    Main[Main Tab Navigator]
    CustomerTabs[Browse | Search | Account]
    AdminTab[Manage Tab - ADMIN only]

    Splash --> Auth
    Auth -->|No| AuthStack
    Auth -->|Yes| Profile
    Profile -->|No| ProfileStack
    Profile -->|Yes| Main
    Main --> CustomerTabs
    Main --> AdminTab
```

### 2.3 Happy Paths

| Flow | Success Criteria |
|---|---|
| Signup OTP | `201` verify → tokens stored → Profile Setup shown |
| Profile create | `201` from `POST /v1/users` → `GET /users/me` confirms → Main |
| Browse | First page loads ≤20 cards with skeleton → images fade in |
| Search | Filters applied → results match; empty state if `totalElements=0` |
| PG detail | Full object with images, rooms, `contactPhone`; Call works |
| Token refresh | Silent refresh before expiry; no user interruption |
| Admin create PG | Idempotent retry safe; `201` with `pgId` |
| Photo upload | Progress indicator → `mediaId` returned → preview shown |

### 2.4 Alternate & Error Flows

| Scenario | UX |
|---|---|
| Wrong OTP | Inline error + attempts remaining; after 5 → lockout screen (15 min) |
| SIGNUP verify, phone exists | `409 PHONE_ALREADY_REGISTERED` → prompt to use Login |
| LOGIN verify, not registered | `401 USER_NOT_FOUND` → prompt to Sign Up |
| OTP send anti-enumeration | Always show "OTP sent" — user may not receive SMS if wrong intent |
| `503 SMS_TEMPORARILY_UNAVAILABLE` | Full-screen retry with explanation; **reset Turnstile** and obtain new `captchaToken` before resend |
| `503 SERVICE_UNAVAILABLE` (Redis) | Block authenticated features; OTP send/verify may fail |
| `401` on API | Attempt refresh once → on failure → force re-login |
| `TOKEN_REUSE_DETECTED` | Clear all sessions locally → security message → Login |
| `PROFILE_ALREADY_EXISTS` on create | Navigate to Main (race/double-tap) |
| `403 PROFILE_INCOMPLETE` | Navigate to Profile Setup; toast "Complete your profile to continue" |
| PG detail load failure (`503`) | Retry (transient downstream); listing metadata may still load with fewer images if backend omits broken media URLs |
| PG detail `404` | "Listing removed" + back to list |
| Upload `413` | "File must be under 10 MB" |
| Upload `415` | "Unsupported format — use JPEG, PNG, or WebP" |
| `IDEMPOTENCY_IN_PROGRESS` | Show "Still processing…" + auto-retry with same key (max 3, backoff) |
| Network offline | See §11 |
| Maintenance window | Optional remote config banner (if added); generic 503 handling |

### 2.5 Deep Links

| URI | Handler | Auth |
|---|---|---|
| `findmypg://pg/{pgId}` | PG Detail screen | Requires login; stash `pgId` until auth completes |
| `findmypg://search?cityId=1` | Search tab with pre-filled city | Requires login |
| `findmypg://login` | Auth → Login | — |
| `findmypg://signup` | Auth → Sign Up | — |
| `https://findmypg.com/pg/{pgId}` | Universal link → same as above | Requires login |

**Deferred deep link**: If user is logged out, persist pending route in **SecureStore** (`pendingDeepLink` JSON: `{ route, params, capturedAt }`) until consumed or **24h TTL**. Clear after successful navigation. Do **not** rely on in-memory state alone — app kill must not lose the link.

---

## 3. Screen Inventory

### 3.1 Splash / Bootstrap

| Attribute | Specification |
|---|---|
| **Purpose** | Initialize app, load fonts, read secure tokens, prefetch reference data if authed |
| **Components** | Logo, optional subtle loader |
| **Layout** | Centered brand mark; full-screen brand color |
| **Interactions** | None (auto-advance ≤1.5s or when bootstrap completes) |
| **Validation** | — |
| **Empty** | — |
| **Loading** | Full-screen splash |
| **Error** | If secure storage corrupt → clear and route to Welcome |
| **Success** | Route to BiometricLock (§3.1.1), Auth, Profile Setup, or Main |
| **A11y** | `accessibilityLabel`: "FindMyPG loading" |

#### 3.1.1 Biometric Lock

| Attribute | Specification |
|---|---|
| **Purpose** | Gate access to stored session when `biometricUnlockEnabled` (§7.6) |
| **Components** | App logo, "Unlock FindMyPG" copy, system biometric prompt, **Use OTP instead** link |
| **Layout** | Full-screen; no PII |
| **Interactions** | Success → continue bootstrap (§4.6); fail 3× or cancel → Auth stack with phone pre-fill |
| **Loading** | Spinner while reading protected refresh token after success |
| **Error** | Biometry unavailable → disable preference; route to Auth or standard storage path |
| **A11y** | Announce "Biometric unlock required" |

### 3.2 Welcome

| Attribute | Specification |
|---|---|
| **Purpose** | Entry point for new vs returning users |
| **Components** | Hero illustration, headline, `Sign Up` (primary), `Log In` (secondary), terms/privacy links |
| **Layout** | Top 40% hero, bottom CTA stack with safe-area padding |
| **Interactions** | Navigate to Phone Entry with `intent` param |
| **A11y** | Large tap targets (min 44×44 pt); buttons have clear labels |

### 3.3 Phone Entry

| Attribute | Specification |
|---|---|
| **Purpose** | Collect 10-digit mobile number |
| **Components** | `+91` prefix (static), numeric `TextInput`, Continue CTA, back |
| **Layout** | Single column; input centered; keyboard numeric |
| **Validation** | Live: `^[6-9]\d{0,9}$`; max 10 digits; Continue disabled until valid |
| **Empty** | Placeholder `9876543210` |
| **Loading** | — |
| **Error** | Field error on blur if invalid |
| **Success** | Navigate to OTP + CAPTCHA screen |
| **A11y** | `keyboardType="phone-pad"`, `textContentType="telephoneNumber"`, autofill |

### 3.4 OTP Verification (+ CAPTCHA)

| Attribute | Specification |
|---|---|
| **Purpose** | CAPTCHA gate, send OTP, verify 6-digit code |
| **Components** | Phone display (masked `******3210`), Turnstile WebView, 6-box OTP input, Resend timer, Verify CTA |
| **Layout** | WebView height ~80dp below phone; OTP boxes horizontal |
| **Interactions** | Complete CAPTCHA → enable Send OTP → auto-focus OTP after send; Resend after 30s (client) respecting server **3 sends per 15 min** — show send quota in UI when possible |
| **Validation** | OTP: exactly 6 digits |
| **Empty** | Before send: disabled OTP input |
| **Loading** | Send/verify button spinner; disable inputs |
| **Error** | Map `INVALID_OTP` using `details[0].remainingAttempts` when present (Backend §5.4.2); fallback to message parse only if absent |
| **Success** | Store tokens; branch on intent + `GET /users/me` (or verify `profileComplete` hint for signup only) |
| **A11y** | OTP boxes announce digit position; WebView fallback link for CAPTCHA issues |

### 3.5 Profile Setup

| Attribute | Specification |
|---|---|
| **Purpose** | Complete signup — `POST /v1/users` |
| **Components** | Avatar picker, `fullName` input, `age` stepper/picker (16–100), Continue |
| **Layout** | ScrollView; avatar top-center |
| **Interactions** | Pick photo → crop (1:1) → upload with idempotency key → store `mediaId` |
| **Validation** | `fullName`: 1–100 chars, `^[a-zA-Z0-9 ]+$`; `age`: required 16–100 |
| **Empty** | Default avatar placeholder |
| **Loading** | Upload progress bar; submit overlay |
| **Error** | `PROFILE_ALREADY_EXISTS` → go Main; upload errors inline |
| **Success** | Navigate to Main after `GET /users/me` returns `200` |
| **A11y** | Required fields announced; age picker accessible on both platforms |

**Non-skippable** on first signup (`profileComplete: false` from verify response).

### 3.6 Browse (Home Tab)

| Attribute | Specification |
|---|---|
| **Purpose** | Paginated PG discovery — `GET /v1/pgs` |
| **Components** | `FlatList` of `PGCard`, sort chip row, pull-to-refresh, infinite scroll footer |
| **Layout** | 1-column cards; thumbnail 16:9; rent + city + amenity chips |
| **Interactions** | Tap card → Detail; sort → `createdAt,desc` (default), `createdAt,asc`, `startingRent,asc`, `startingRent,desc`; pull refresh resets page 0 |
| **Validation** | — |
| **Empty** | Illustration + "No PGs listed yet" |
| **Loading** | Skeleton cards ×3; footer spinner on page>0 |
| **Error** | Inline banner + retry; 401 → re-auth |
| **Success** | Cards with `thumbnailUrl` or placeholder if null |
| **A11y** | Each card: "{name}, {city}, from ₹{rent}, {availability}" |

**Display note**: `startingRent` is global minimum rent, not filter-scoped. `hasAvailability` badge.

### 3.7 Search Tab

| Attribute | Specification |
|---|---|
| **Purpose** | Filtered search — `GET /v1/pgs/search` |
| **Components** | Filter sheet (city, room type, rent range, amenities multi-select, availability), active filter chips, results list (reuse `PGCard`) |
| **Layout** | Sticky "Filters" button; chips below header |
| **Interactions** | Apply filters → reset page 0; clear all; rent sliders with min≤max validation before API |
| **Validation** | Client: `minRent <= maxRent`; `amenityIds` max **10**, no duplicates (Backend §8.5.5); AND semantics (UI explains) |
| **Empty** | "No PGs match your filters" + adjust CTA |
| **Loading** | Skeleton on filter apply |
| **Error** | `400 VALIDATION_ERROR` on bad range → inline fix |
| **Success** | Same list envelope as Browse |
| **A11y** | Filter sheet focus trap; announce result count |

### 3.8 PG Detail

| Attribute | Specification |
|---|---|
| **Purpose** | Full listing — `GET /v1/pgs/{pgId}` |
| **Components** | Image carousel (pinch zoom), name, address, city, description, amenity grid, rooms table, **owner contact phone** (visible on load — V1), optional **Directions** (if `latitude`/`longitude` present — `geo:{lat},{lng}`), sticky Call CTA, share (native) |
| **Layout** | Collapsing header carousel; sections in cards |
| **Interactions** | Call → `Linking.openURL('tel:' + contactPhone)` where API returns E.164 (e.g. `+919876543210`); tap image → fullscreen gallery; admin: Edit/Delete if ADMIN |
| **Empty** | No images → placeholder gallery (backend may omit broken image URLs and still return `200`) |
| **Loading** | Skeleton layout matching structure |
| **Error** | `404` removed; `503` retry (service failure only) |
| **Success** | **V1 (product decision)**: show formatted `contactPhone` immediately on detail — no click-to-reveal. Optional subtle footnote: "Contact owners responsibly." Format display `+919876543210` → `+91 98765 43210`; dial using raw API E.164 value |
| **A11y** | Carousel accessibility actions; Call button prominent |

### 3.9 Image Gallery (Modal)

| Attribute | Specification |
|---|---|
| **Purpose** | Fullscreen photo viewing |
| **Components** | `FlatList` horizontal paging, pinch-zoom, index indicator, close |
| **Layout** | Black background, edge-to-edge |
| **A11y** | "Image {n} of {total}" |

### 3.10 Account / Profile

| Attribute | Specification |
|---|---|
| **Purpose** | View profile — `GET /v1/users/me` |
| **Components** | Avatar, name, age, Edit button, Sessions, **Biometric unlock** toggle, Log out, Privacy policy link, **Request account deletion** (mailto/support — V1), app version |
| **Layout** | Header with avatar; list rows below |
| **Admin** | Show "Admin" badge if `role===ADMIN` |
| **Empty** | Should not occur if gating correct |
| **Loading** | Skeleton header |
| **Error** | `404` → redirect Profile Setup |
| **Biometrics** | Toggle **Unlock with Face ID / fingerprint** (§7.6). If device has no biometry, hide toggle and show one-time explanation. Enabling requires successful biometric prompt in-session |
| **A11y** | Profile summary in one focusable block |

| Attribute | Specification |
|---|---|
| **Purpose** | `PUT /v1/users/{userId}` |
| **Components** | Same as Profile Setup + Remove photo |
| **Validation** | Same as create; `profilePhotoMediaId: null` clears photo |
| **Success** | Toast + pop to Account |

### 3.12 Active Sessions

| Attribute | Specification |
|---|---|
| **Purpose** | `GET /v1/auth/sessions`, revoke — `DELETE /v1/auth/sessions/{id}` |
| **Components** | Session list rows (device label or `userAgent` fallback, last used), Revoke swipe/button, "This device" badge (compare `sessionId` to stored value) |
| **Error** | `404 SESSION_NOT_FOUND` → refresh list |
| **Note** | Backend may leave `deviceLabel` null on mobile — show truncated `userAgent` or "This device" / "Other device". Revoked device access token may work ≤15 min (V1 backend limitation) — optional info footnote |

### 3.13 Logout Confirmation (Modal)

| Attribute | Specification |
|---|---|
| **Purpose** | Confirm logout; collect phone for `POST /v1/auth/logout` |
| **Components** | Dialog, phone field (pre-filled from stored phone), Confirm/Cancel |
| **Error** | `PHONE_MISMATCH`, `503` on blacklist |

### 3.14 Admin — Manage Tab (Hub)

| Attribute | Specification |
|---|---|
| **Purpose** | Admin entry; visible only when JWT `role===ADMIN` |
| **Components** | Tiles: Create PG, Browse Listings (customer `GET /v1/pgs` + search — no admin-only list in V1), Manage Users |
| **Gating** | Hide tab entirely for CUSTOMER; re-check role on refresh |

### 3.15 Admin — Create PG (Multi-Step)

| Attribute | Specification |
|---|---|
| **Purpose** | `POST /v1/admin/pg` |
| **Steps** | 1) Photos (optional, up to 20) 2) Basic info 3) Rooms (≥1 required) 4) Amenities (≤10) 5) Review & Submit |
| **Components** | Image grid with reorder (client sort → `mediaIds` order), form fields, room type repeater |
| **Basic info fields** | `pgName` (required), `address` (required), `cityId` (picker), `contactName` (required), `contactPhone` (10-digit), `pgDescription` (optional multiline), `latitude`/`longitude` (optional — manual entry or "Use current location") |
| **Room repeater** | Per row: `roomType` (`SINGLE` \| `DOUBLE` \| `TRIPLE`), `totalRooms`, `availableRooms`, `monthlyRent` (positive integer INR); at least **one** room row required |
| **Validation** | ≥1 room; ≤20 images; ≤10 amenities; `pgName` 1–200 chars; `address` 1–500 chars; `contactName` 1–100 chars; `contactPhone` same as phoneNumber; `availableRooms <= totalRooms` per row; city/amenity from reference APIs |
| **Loading** | Per-image upload progress; submit with idempotency key persisted until success |
| **Error** | `IDEMPOTENCY_*` handling; preserve draft locally on failure |
| **Success** | Navigate to new PG detail |

### 3.16 Admin — Edit PG

| Attribute | Specification |
|---|---|
| **Purpose** | `PUT /v1/admin/pg/{pgId}` |
| **Components** | Pre-filled form (same fields as Create §3.15); image add/remove; soft delete button |
| **Note** | Image **reorder after create** is not supported in V1 — `add` appends only; document in UI |
| **Delete** | Confirm → `DELETE /v1/admin/pg/{pgId}` → `204` → pop to list |
| **Rooms quick edit** | Link to Manage Rooms screen |

### 3.17 Admin — Manage Rooms

| Attribute | Specification |
|---|---|
| **Purpose** | `PATCH /v1/admin/pg/{pgId}/rooms` |
| **Components** | Per room type: `availableRooms` stepper (max `totalRooms`) |
| **Validation** | `availableRooms <= totalRooms` |
| **Success** | Toast; show staleness hint for search list |

### 3.18 Admin — Users List

| Attribute | Specification |
|---|---|
| **Purpose** | Paginated user list — `GET /v1/admin/users` |
| **Components** | Paginated list (name, age, created — **no** `profilePhotoUrl` in list envelope), sort options |
| **Empty** | No users yet |
| **Pagination** | `size` default 20, max 100 |

### 3.19 Admin — User Detail

| Attribute | Specification |
|---|---|
| **Purpose** | `GET /v1/users/{userId}` (admin read any) |
| **Components** | Profile fields read-only; `userId` copyable |
| **Note** | No phone shown (User service doesn't store phone) |

### 3.20 Global — Error / Offline Banner

| Attribute | Specification |
|---|---|
| **Purpose** | Network status, API degradation |
| **Components** | Top snackbar; persistent offline strip |
| **Interactions** | Tap retry on applicable screen |

### 3.21 Global — Force Update (Optional V1)

| Attribute | Specification |
|---|---|
| **Purpose** | Block ancient clients if min version enforced later |
| **Note** | No backend endpoint in V1 — implement via remote config or hardcode before store policy |

---

## 4. Navigation Architecture

### 4.1 Library

**React Navigation 7** — `@react-navigation/native`, `native-stack`, `bottom-tabs`, `material-top-tabs` (if needed).

### 4.2 Structure

```
RootNavigator (Native Stack)
├── BiometricLock (shown when §7.6 applies; not in back stack after success)
├── AuthStack
│   ├── Welcome
│   ├── PhoneEntry ({ intent })
│   └── OtpVerify ({ intent, phone })
├── ProfileSetupStack
│   └── ProfileSetup
└── MainTabs (Bottom Tabs)
    ├── BrowseStack
    │   ├── BrowseList
    │   ├── PgDetail ({ pgId })
    │   └── ImageGallery (modal)
    ├── SearchStack
    │   ├── SearchHome
    │   ├── PgDetail
    │   └── ImageGallery (modal)
    ├── AccountStack
    │   ├── Account
    │   ├── EditProfile
    │   ├── Sessions
    │   └── LogoutModal
    └── ManageStack (ADMIN only, conditional tab)
        ├── AdminHub
        ├── CreatePg (stack of steps)
        ├── EditPg ({ pgId })
        ├── ManageRooms ({ pgId })
        ├── UsersList
        └── UserDetail ({ userId })
```

### 4.3 Tab Navigation

| Tab | Icon | Visible |
|---|---|---|
| Browse | Home | All authenticated users |
| Search | Search | All |
| Account | User | All |
| Manage | Shield/Settings | `role === ADMIN` only |

### 4.4 Stack Navigation

- Each tab owns its stack to preserve scroll position.
- `PgDetail` registered in both Browse and Search stacks (or shared via nested navigator pattern).

### 4.5 Modal Flows

| Modal | Presentation |
|---|---|
| Image Gallery | `fullScreenModal` |
| Filter Sheet | Bottom sheet (`@gorhom/bottom-sheet`) |
| Logout Confirm | Native dialog / bottom sheet |
| Create PG steps | Stack push (not modal) for hardware back consistency |

### 4.6 Authentication Flow

```
Splash → read SecureStore
  → if no refreshToken → AuthStack
  → if biometricUnlockEnabled → BiometricLock screen
       → success → continue bootstrap below
       → fail (3 attempts) or cancel → AuthStack (offer OTP; do not delete tokens until explicit logout)
  → if accessToken valid → GET /v1/users/me → Main or Profile Setup
  → else POST /v1/auth/refresh
       → 200 → GET /v1/users/me → Main or Profile Setup
       → 401 / TOKEN_REUSE_DETECTED → clear storage → AuthStack
```

**Foreground re-lock (optional V1)**: When app returns from background, re-prompt biometrics if `biometricUnlockEnabled` and app was backgrounded **> 60s** (`AppState` listener). Skip re-lock during active OTP WebView or image upload.

Profile gate (**dual enforcement** — client + server):

1. **Client (navigation)**: **`GET /v1/users/me` is the source of truth** on cold start (`200` → Main, `404 PROFILE_NOT_FOUND` → Profile Setup). Do **not** rely on a persisted `profileComplete` flag when it disagrees with the server — refresh server state after profile create and on every splash bootstrap.
2. **Client (API interceptor)**: On `403` with `code: PROFILE_INCOMPLETE` from any gated route → reset to Profile Setup stack (clear in-flight browse/search queries); allow retry after successful `POST /v1/users`.
3. **Server (Backend §5.6.1)**: Browse, PG detail, cities, amenities, and admin routes return `403 PROFILE_INCOMPLETE` without a profile row. **Allowed during setup**: `POST /v1/users`, `GET /v1/users/me`, `POST /v1/media/upload`, `GET /v1/media/{mediaId}` (own uploads).
4. **Profile Setup stack**: hardware back disabled (§4.8); user cannot reach Main tabs until `GET /v1/users/me` returns `200`.

### 4.7 Protected Routes

- **Navigation guard**: `MainTabs` mounts only when `authState === 'authenticated'` **and** `GET /v1/users/me` returns `200` (profile exists). Interceptor enforces same rule on `403 PROFILE_INCOMPLETE`.
- **API guard**: Axios/fetch interceptor attaches `Authorization`; on `401` triggers refresh pipeline (§7).
- **Admin guard**: `Manage` tab + admin actions check JWT `role` (decode for UI after verify/refresh); server enforces `403`. On token refresh, re-decode `role` from new access token — do not cache stale role across refresh.

### 4.8 Back Navigation

| Context | Android Back | iOS Back |
|---|---|---|
| Auth | Welcome → exit app (double-tap to exit on Welcome) | Swipe back |
| Profile Setup | **Disabled** — cannot skip | Disable gesture |
| Tab root | Exit app on Browse/Search/Account | Stay on tab |
| Modal gallery | Close modal | Swipe down/close |
| Create PG multi-step | Previous step; confirm discard on step 1 |

---

## 5. State Management

### 5.1 Global State (Zustand or Redux Toolkit)

| Slice | Contents |
|---|---|
| `auth` | `accessToken`, `refreshToken`, `sessionId`, `userId`, `role`, `phone`, `expiresAt` — **`profileComplete` is derived at runtime from `GET /users/me`, not persisted** |
| `reference` | `cities[]`, `amenities[]`, `fetchedAt` |
| `network` | `isConnected`, `isInternetReachable` |
| `deepLink` | In-memory mirror of SecureStore `pendingDeepLink` (§2.5) — `{ route, params, capturedAt }`; SecureStore is source of truth |

**Do not** store tokens in Zustand persist without encryption — use secure storage as source of truth; Zustand mirrors in memory only.

### 5.2 Local State

- Form fields: React Hook Form per screen
- List pagination: TanStack Query cache keys `['pgs', page, sort]` / `['pgs','search', filters, page]`
- Filter sheet draft state until "Apply"
- Image picker / upload queue per screen

### 5.3 Cached State (TanStack Query v5)

| Query Key | Stale Time | GC |
|---|---|---|
| `cities` | 24h | 7d |
| `amenities` | 24h | 7d |
| `pgs.list` | 2min | 10min |
| `pgs.search` | 2min | 10min |
| `pg.detail` | 5min | 30min |
| `users.me` | 5min | — |
| `admin.users` | 1min | — |

Align client stale time with backend search cache TTL (5 min) — treat list as eventually consistent.

### 5.4 Persistent State

| Data | Storage | Library |
|---|---|---|
| Access token | Secure | `expo-secure-store` / `react-native-keychain` |
| Refresh token | Secure | Same; when biometrics enabled, use **biometric-protected** storage (§7.6) |
| `sessionId`, `userId`, `phone` | Secure | Same |
| `biometricUnlockEnabled` | SecureStore | `'true'` \| absent; cleared on logout |
| `pendingDeepLink` | SecureStore | Until consumed or 24h TTL (§2.5) |
| Draft admin PG form | AsyncStorage | Optional; encrypt PII fields |
| Idempotency keys (in-flight uploads) | AsyncStorage | Until terminal state |

### 5.5 Session Management

- **Proactive refresh**: Schedule refresh at `expiresIn - 120s`.
- **Reactive refresh**: On `401` with non-auth endpoints, single-flight refresh mutex.
- **Multi-device**: Store `sessionId`; pass to sessions screen for `current` badge.
- **Logout**: Clear secure storage (including `biometricUnlockEnabled`) + QueryClient.clear() + reset navigators.

---

## 6. API Integration

**Base URL**: `EXPO_PUBLIC_API_URL` (e.g. `http://localhost:8080` dev, `https://api.findmypg.com` prod).

**OpenAPI**: Generate types from a **pinned artifact** in CI (`openapi-typescript`). Pin `docs-json` from the matching backend release tag in the repo (e.g. `contracts/openapi.json`); do **not** codegen from live `/docs-json` during partial deploys.

**Headers (all authenticated)**:
```
Authorization: Bearer <accessToken>
Accept: application/json
X-Request-Id: <uuid> (optional, recommended)
```

### 6.1 Endpoint Matrix

#### `POST /v1/auth/otp/send`

| Attribute | Value |
|---|---|
| **Screens** | OtpVerify |
| **Lifecycle** | User completes CAPTCHA → tap Send → await 200 |
| **Loading UX** | Button spinner; disable CAPTCHA resubmit |
| **Retry** | Manual; respect 429; new CAPTCHA token each attempt |
| **Errors** | `CAPTCHA_FAILED`, `INVALID_PHONE_NUMBER`, `OTP_RATE_LIMIT_EXCEEDED`, `OTP_LOCKOUT`, `503` SMS/Redis |
| **Offline** | Block with "No connection" |
| **Pagination** | — |

#### `POST /v1/auth/otp/verify`

| Screens | OtpVerify |
| **Retry** | Not auto — user re-enters OTP |
| **Errors** | `INVALID_OTP`, `OTP_EXPIRED`, `USER_NOT_FOUND`, `PHONE_ALREADY_REGISTERED`, `OTP_LOCKOUT` |
| **Offline** | Block |

#### `POST /v1/auth/refresh`

| Screens | Background (interceptor) |
| **Lifecycle** | Single-flight; queue in-flight requests during refresh |
| **Retry** | Once; then logout on `TOKEN_REUSE_DETECTED` or `401` |
| **Offline** | Pause queue; resume on reconnect if refresh not expired |

#### `POST /v1/auth/logout`

| Screens | Logout modal |
| **Body** | `{ phoneNumber }` — 10 digits |
| **Success** | `204` → clear local state |

#### `GET /v1/auth/sessions`

| Screens | Sessions |
| **Loading** | Skeleton list |
| **Offline** | Show cached if implemented; else error |

#### `DELETE /v1/auth/sessions/{sessionId}`

| Screens | Sessions |
| **Success** | `204` → remove row; if current session revoked, logout locally |

#### `POST /v1/users`

| Screens | ProfileSetup |
| **Offline** | Queue not supported V1 — block submit |

#### `GET /v1/users/me`

| Screens | Splash bootstrap, Account, post-login routing |
| **Retry** | 2× exponential on 503 |

#### `PUT /v1/users/{userId}`

| Screens | EditProfile |
| **Note** | `userId` from JWT, not user-editable |

#### `GET /v1/admin/users`

| Screens | UsersList |
| **Query** | `page`, `size` (≤100), `sort` |
| **Pagination** | Infinite scroll or page buttons; show `totalElements` |

#### `POST /v1/media/upload`

| Screens | ProfileSetup, EditProfile, CreatePg, EditPg |
| **Headers** | `X-Idempotency-Key: <uuid v4>`, `multipart/form-data` |
| **Loading** | Per-file progress (XHR/fetch upload progress) |
| **Retry** | **Same idempotency key + same file** on network failure |
| **Errors** | `413`, `415`, `409 IDEMPOTENCY_*`, `503` |
| **Offline** | Hold in upload queue; retry on reconnect (same key) |

#### `GET /v1/media/{mediaId}`

| Screens | Rare — prefer URLs from profile/PG responses |
| **Note** | Owner-only for CUSTOMER |

#### `GET /v1/cities` / `GET /v1/amenities`

| Screens | Search filters, Admin create/edit |
| **Response** | `{ content: City[] }` / `{ content: Amenity[] }` (Backend paginated envelope; V1 seed fits one page) |
| **Cache** | 24h; prefetch after login |
| **Offline** | Serve from persisted cache |

#### `GET /v1/pgs`

| Screens | Browse |
| **Query** | `page`, `size=20`, `sort` |
| **Pagination** | Infinite scroll; stop when `(page + 1) >= totalPages` (0-based `page`) |
| **Loading** | Skeleton cards |
| **Offline** | Show last cached page with banner |

#### `GET /v1/pgs/search`

| Screens | Search |
| **Query** | filters + pagination |
| **Validation** | Client pre-check `minRent <= maxRent` |
| **Offline** | Last cached search results |

#### `GET /v1/pgs/{pgId}`

| Screens | PgDetail |
| **Response** | `200` with partial `images[]` if some media URLs fail batch resolve (Backend §8.5.4); `503` only on transient service failure |
| **Retry** | 3× on `503` only |
| **Offline** | Cached detail if visited before |

#### `POST /v1/admin/pg`

| Screens | CreatePg review step |
| **Headers** | `X-Idempotency-Key` — one per submit attempt; persist until `201` |
| **Retry** | Same key + same body on network error |
| **Errors** | `409 IDEMPOTENCY_IN_PROGRESS` → backoff retry |

#### `PUT /v1/admin/pg/{pgId}`

| Screens | EditPg |
| **Images** | `{ add: [], remove: [] }` semantics |

#### `DELETE /v1/admin/pg/{pgId}`

| Screens | EditPg |
| **Success** | `204` |

#### `PATCH /v1/admin/pg/{pgId}/rooms`

| Screens | ManageRooms |
| **Idempotent** | Safe to retry same payload |

### 6.2 Error Envelope Handling

Parse standard shape (§17.1):
```typescript
interface ApiError {
  status: number;
  code: string;
  message: string;
  requestId?: string;
  details?: { field: string; message: string; remainingAttempts?: number }[];
}
```

Map `code` → user-facing copy table in `src/shared/errors/errorMessages.ts`. Log `requestId` to crash reporting.

| Code | Client action |
|---|---|
| `PROFILE_INCOMPLETE` | Navigate to Profile Setup; optional toast |
| `PROFILE_NOT_FOUND` | Same as incomplete profile on `GET /users/me` |
| `PROFILE_ALREADY_EXISTS` | Navigate to Main |

### 6.3 Request Lifecycle (Interceptor)

```
Request → attach token → send
  → 401 → refresh (if not auth endpoint) → retry once
  → 403 → if `PROFILE_INCOMPLETE` → Profile Setup; else toast + optional navigate back
  → 429 → toast + respect Retry-After if present
  → 503 → retry GETs with backoff (max 2); no auto-retry POST except idempotent
```

---

## 7. Authentication

### 7.1 Login / Signup

- Single phone entry; `intent` discriminates API payload.
- **Sign Up**: verify returns `profileComplete: false` → Profile Setup.
- **Log In**: verify returns no `profileComplete` → `GET /v1/users/me` for routing.

### 7.2 OTP

- 6-digit input with SMS autofill (`autoComplete="sms-otp"` / iOS one-time code).
- Countdown from `expiresInSeconds` (300s) for UX; server is authoritative.
- Resend: new `otp/send` with **new** `captchaToken`.

### 7.3 Token Refresh

- Store `expiresIn` from verify/refresh responses; compute `expiresAt`.
- Refresh body: `{ refreshToken }` only.
- On success: replace **both** tokens and `sessionId` (rotation); **decode new access token JWT** for `role` (refresh response body does not include role).
- Serialize refresh calls with a module-level mutex.

### 7.4 Session Expiry

- Access token TTL: 15 min.
- On expired access + failed refresh → clear storage → Auth stack with toast "Session expired".
- `TOKEN_REUSE_DETECTED` → "Logged out for your security" (all devices revoked server-side).

### 7.5 Logout

- Requires valid access token + matching `phoneNumber`.
- Clear: secure storage (tokens, `biometricUnlockEnabled`, session metadata), query cache, in-memory auth slice.
- **Note**: Other devices' access tokens may live ≤15 min (backend V1).

### 7.6 Biometric App Unlock (V1 — in scope)

**Purpose**: After OTP login, let users reopen the app with Face ID / Touch ID / fingerprint instead of re-entering OTP — while the server refresh session is still valid (≤30 days, not revoked).

**Not in scope**: Biometrics are **never** sent to the backend. OTP + CAPTCHA remains the only way to **start** a session. No new Auth endpoints.

#### 7.6.1 Libraries & platform support

| Layer | Choice |
|---|---|
| Prompt UI | `expo-local-authentication` |
| Protected storage | `expo-secure-store` with `requireAuthentication` **or** `react-native-keychain` with `accessControl: BIOMETRY_CURRENT_SET` (iOS) / `BIOMETRIC_STRONG` (Android) |
| Min platforms | Same as §1.3 (Android 8+, iOS 15+) |

Use OS label in UI: "Face ID" (iOS), "Touch ID" (supported iOS), "Fingerprint" / "Biometric unlock" (Android).

#### 7.6.2 Storage model

| Key | Storage | When written | When cleared |
|---|---|---|---|
| `refreshToken` | Biometric-protected secure storage when unlock enabled; standard SecureStore when disabled | After successful OTP verify | Logout, refresh failure, `TOKEN_REUSE_DETECTED` |
| `accessToken`, `sessionId`, `userId`, `phone`, `expiresAt` | SecureStore (standard) | After verify / refresh | Logout, session expiry |
| `biometricUnlockEnabled` | SecureStore (`'true'` or delete) | User enables toggle in Account | Logout, user disables toggle, biometry enrollment change (§7.6.5) |

When user **enables** biometrics: migrate `refreshToken` into biometric-protected storage after a successful `LocalAuthentication.authenticateAsync` in Account settings.

When user **disables** biometrics: move `refreshToken` back to standard SecureStore; delete `biometricUnlockEnabled`.

#### 7.6.3 User flows

**First login (always OTP)**:
1. OTP verify → store tokens (standard SecureStore).
2. After landing on Main (profile complete), show **one-time** soft prompt: "Unlock faster next time with Face ID?" → Settings or Enable now.
3. If user enables → run biometric prompt → on success set `biometricUnlockEnabled` and migrate refresh token.

**Subsequent cold start** (see §4.6):
1. BiometricLock full-screen (app branding, no sensitive data visible).
2. `LocalAuthentication.authenticateAsync({ promptMessage: 'Unlock FindMyPG' })`.
3. On success → read refresh token from protected storage → normal token bootstrap + `GET /users/me`.

**Fallback chain** (after 3 failed biometric attempts or user taps "Use OTP instead"):
- Navigate to Auth stack → phone pre-filled if `phone` in storage → OTP send (new CAPTCHA) → verify.
- Do **not** auto-clear refresh token on biometric cancel alone (avoid lockout loops); clear only on explicit logout or auth failure.

#### 7.6.4 Account settings (§3.10)

| State | UI |
|---|---|
| Hardware available, not enrolled | Hide toggle; link to device Settings |
| Available, off | Toggle off; subtitle explains benefit |
| Available, on | Toggle on |
| User disables | Confirm dialog → migrate token to standard storage |

#### 7.6.5 Edge cases

| Case | Handling |
|---|---|
| OS biometry added/removed/changed | `LocalAuthentication.isEnrolledAsync()` false → disable toggle, clear `biometricUnlockEnabled`, keep session in standard storage until logout |
| Refresh returns `401` after unlock | Clear all auth storage → Auth stack → "Session expired" |
| Remote session revoke (Sessions screen) | Next API `401` → same as session expiry |
| New device | No prior tokens → skip BiometricLock → Auth stack |
| Dev / simulator | `EXPO_PUBLIC_BIOMETRIC_MOCK=true` bypasses prompt in development builds only |

#### 7.6.6 Backend contract (no changes)

Mobile continues to use existing endpoints only:

| Endpoint | Use after biometric unlock |
|---|---|
| `POST /v1/auth/refresh` | Issue new access + refresh tokens when access expired |
| `GET /v1/users/me` | Profile gate on bootstrap |
| `POST /v1/auth/logout` | User-initiated full sign-out |
| `POST /v1/auth/otp/send` + verify | Fallback when refresh invalid or user chooses OTP |

Server session rules unchanged: 15 min access TTL, 30 day refresh rotation, reuse detection, multi-device sessions (§7.3–§7.5).

#### 7.6.7 Security & privacy

- Never log biometric success/failure with user id or phone.
- BiometricLock screen must not render PII (no name, phone, listings).
- Document in App Store / Play privacy labels: "Biometric data stays on device; used only to unlock stored session."
- Optional Android `FLAG_SECURE` on BiometricLock screen — product choice (§14.4).

#### 7.6.8 Testing

| Layer | Scope |
|---|---|
| Unit | Bootstrap gating: enabled/disabled/no token/enrollment changed |
| Integration | Mock `expo-local-authentication`; refresh after mock unlock |
| Manual QA | iOS Face ID + Touch ID devices; Android fingerprint; fail/cancel/fallback OTP |
| E2E | Maestro: disable biometric path in CI; manual checklist for biometric matrix |

**Module layout** (suggested): `src/features/auth/biometric/` — `BiometricLockScreen.tsx`, `useBiometricUnlock.ts`, `biometricStorage.ts`.

### 7.7 CAPTCHA (Turnstile) — V1 accepted

**Product decision**: Ship Turnstile in `react-native-webview` on the OTP screen for V1 launch.

- Embed `react-native-webview` loading Turnstile managed widget (`EXPO_PUBLIC_TURNSTILE_SITE_KEY`).
- Bridge `captchaToken` to RN on success; reset widget after each `otp/send` (success or failure).
- Dev: `captchaToken: "test-pass"` when `EXPO_PUBLIC_CAPTCHA_MOCK=true`.
- Track OTP funnel drop-off at CAPTCHA step; spike iOS 15 / Android 8 if WebView load fails (§15 #20).
- **V2**: evaluate native attestation to replace WebView.

---

## 8. Forms & Validation

### 8.1 Client Validation Rules

| Field | Rule |
|---|---|
| `phoneNumber` | `^[6-9]\d{9}$` |
| `otp` | `^\d{6}$` |
| `fullName` | `^[a-zA-Z0-9 ]{1,100}$` |
| `age` | Integer 16–100 (matches Backend §6.3.1 and DB `chk_age_range`) |
| `pgName` | 1–200 chars (required on create) |
| `address` | 1–500 chars (required on create) |
| `contactName` | 1–100 chars (required on create) |
| `pgDescription` | Optional; max length per server |
| `contactPhone` | Same as phoneNumber |
| `roomType` | `SINGLE` \| `DOUBLE` \| `TRIPLE` |
| `totalRooms` | Positive integer |
| `monthlyRent` | Positive integer |
| `availableRooms` | ≤ `totalRooms` |
| `minRent` / `maxRent` | Non-negative; min ≤ max |
| `amenityIds` | Max 10 selections |
| `mediaIds` | Max 20 images |

### 8.2 Field-Level Errors

- Show below field on blur/submit.
- React Hook Form `errors` + server `details[]` merge on API `VALIDATION_ERROR`.

### 8.3 API Validation Errors

- Map `details[].field` to form paths.
- Generic toast if unmapped.

### 8.4 Keyboard Behavior

| Screen | Keyboard | CTA |
|---|---|---|
| Phone | `phone-pad` | `returnKeyType="done"` |
| OTP | `number-pad` | Auto-advance between boxes |
| Rent | `number-pad` | Dismiss on scroll (Android) |
| Description | Multiline | Keyboard avoiding view |

Use `KeyboardAvoidingView` (iOS) + `android:windowSoftInputMode="adjustResize"` (Expo config).

### 8.5 Autofill

- Phone: `textContentType="telephoneNumber"`, `autoComplete="tel"`
- OTP: iOS Security Code; Android SMS Retriever API (optional enhancement)
- Name: `textContentType="name"`

---

## 9. Design System

### 9.1 Typography

| Token | Size | Weight | Use |
|---|---|---|---|
| `display` | 28sp | Bold | Welcome headline |
| `title` | 20sp | Semibold | Screen titles |
| `body` | 16sp | Regular | Descriptions |
| `caption` | 12sp | Regular | Meta, timestamps |
| `price` | 18sp | Bold | Rent on cards |

**Fonts**: Inter or SF Pro / Roboto system stack for performance.

**Dynamic Type**: Scale body/title on iOS accessibility settings (max 1.3×).

### 9.2 Colors

| Token | Light | Dark | Use |
|---|---|---|---|
| `primary` | `#2563EB` | `#3B82F6` | CTAs, links |
| `primaryContainer` | `#DBEAFE` | `#1E3A5F` | Chips |
| `surface` | `#FFFFFF` | `#121212` | Backgrounds |
| `surfaceVariant` | `#F3F4F6` | `#1F1F1F` | Cards |
| `error` | `#DC2626` | `#F87171` | Errors |
| `success` | `#16A34A` | `#4ADE80` | Availability badge |
| `onSurface` | `#111827` | `#F9FAFB` | Text |

### 9.3 Spacing

4pt grid: `xs=4`, `sm=8`, `md=16`, `lg=24`, `xl=32`. Screen horizontal padding: `md`.

### 9.4 Icons

- `@expo/vector-icons` (MaterialCommunityIcons) or `react-native-svg` custom.
- Tab bar: 24dp; touch 44dp min.

### 9.5 Components

| Component | Notes |
|---|---|
| `Button` | Primary/secondary/text/destructive; loading state |
| `PGCard` | Thumbnail, title, city, rent, amenity chips (max 3 + overflow) |
| `OTPInput` | 6 cells, paste support |
| `FilterChip` | Removable active filters |
| `RoomRow` | Type, rent, availability fraction |
| `ImagePickerGrid` | Add/remove/reorder for admin |
| `EmptyState` | Illustration + title + CTA |
| `Skeleton` | Shimmer for list/detail |
| `Snackbar` | Errors, success toasts |

### 9.6 Dark Mode

- Support system preference (`useColorScheme`).
- Images: no inversion; use `surface` backgrounds.
- Test contrast WCAG AA for text on surfaces.

### 9.7 Responsive Layouts

- Min width 360dp; cards full-bleed with padding.
- Large phones: same single column.
- Tablet V1: centered column max-width 600dp (optional).

### 9.8 Platform-Specific UI

| Element | iOS | Android |
|---|---|---|
| Back | Swipe + chevron | Material back arrow |
| Action sheet | `ActionSheetIOS` | Bottom sheet |
| Date/age picker | Spinner | Material dialog |
| Haptics | Light on OTP success | Optional vibration |
| Status bar | `light`/`dark` content | Edge-to-edge insets |

---

## 10. Performance

### 10.1 Lazy Loading

- Code-split admin bundle: `React.lazy` for Manage stack (optional).
- Defer Turnstile WebView until OTP screen focused.

### 10.2 Image Optimization

| Concern | Mitigation |
|---|---|
| V1 serves full originals | Use `expo-image` with `cachePolicy="disk"`, explicit width/height, `contentFit="cover"` |
| List thumbnails | Request decoded size ~400px wide; memory cache limit |
| Gallery | Prefetch adjacent images only |
| Upload | Compress before upload: max 2048px long edge, JPEG 0.85 quality if >2MB (client-side; respect 10MB cap) |

### 10.3 Skeleton Loaders

- Browse/Search: 3 skeleton cards.
- Detail: hero + 4 text bars.
- Account: avatar circle + 2 lines.

### 10.4 Prefetching

- After profile complete (`GET /users/me` → `200`): prefetch `cities`, `amenities`.
- On list scroll: prefetch `pg.detail` for visible + next 2 cards (low priority).
- On Wi-Fi only for prefetch (respect user data).

### 10.5 Animation Guidelines

- List: fade-in 200ms; no layout shift when images load (fixed aspect ratio).
- Navigation: platform default stacks.
- Reduce motion: honor `AccessibilityInfo.isReduceMotionEnabled()` — skip parallax.

### 10.6 Memory

- Clear image memory cache on memory warning (iOS `memoryWarning`).
- Limit concurrent uploads to 2.
- `FlatList` tuning: `windowSize={5}`, `maxToRenderPerBatch={8}`, `removeClippedSubviews` on Android.

**Targets** (align with backend NFRs):
- Time to interactive after splash: <2s on mid-range 4G
- List scroll: 60fps
- Detail load p95: <1s perceived (skeleton immediately)

---

## 11. Offline Support

### 11.1 Cached Screens

| Screen | Offline Behavior |
|---|---|
| Browse | Last fetched page (read-only) + banner |
| Search | Last search results |
| PG Detail | If previously viewed |
| Cities/Amenities | Persisted reference data |
| Account | Cached profile snapshot |
| Auth/OTP | **Blocked** — require connectivity |
| Admin writes | **Blocked** — no queue V1 |

### 11.2 Queued Actions

**V1 scope**: Queue **media uploads** only (same idempotency key). Profile submit and admin PG create require online confirmation.

### 11.3 Sync Strategy

- On `NetInfo` reconnect: retry paused uploads; refresh stale queries (`refetchOnReconnect: true`).
- Pull-to-refresh always forces network fetch.

### 11.4 Network Recovery

- Show dismissible "Back online" snackbar.
- Re-run failed refresh if access token near expiry.

---

## 12. Push Notifications

### 12.1 V1 Status

**No backend push APIs in V1.** This section defines client readiness only.

### 12.2 Types (V2 Roadmap)

| Type | Trigger |
|---|---|
| New PG in saved city | Marketing / digest |
| Admin: listing approved | Ops |
| OTP fallback | Not applicable (SMS) |

### 12.3 Deep Links

Notification payload should include `pgId` → `findmypg://pg/{pgId}`.

### 12.4 Permission Flow

**V1 default**: Do **not** show push permission prompt — no backend device-token API (Open Question #5). Implement deep-link handling only (§12.3).

**V2** (when backend exists):

```
After first successful browse (not first launch)
  → soft prompt explaining value
  → system permission dialog
  → if denied, settings deep link in Account
```

### 12.5 Handling

- Foreground: in-app banner.
- Background: open linked screen via `expo-notifications` + React Navigation linking config.

**V1**: Implement linking config; defer FCM/APNs registration until backend device-token API exists.

---

## 13. Analytics

### 13.1 Provider

Recommend **PostHog** or **Firebase Analytics** + **Sentry** for errors. No PII in event properties (no phone, name, contactPhone).

### 13.2 Screen Events

`screen_view`: `{ screen_name, role }`

Screens: all §3 inventory names.

### 13.3 Click Events

| Event | Properties |
|---|---|
| `otp_send_tapped` | `intent` |
| `otp_verify_success` | `intent` |
| `pg_card_tapped` | `pg_id`, `source: browse\|search` |
| `pg_call_tapped` | `pg_id` (not phone) |
| `search_filters_applied` | `city_id`, `room_type`, `has_rent_filter`, `amenity_count` |
| `admin_pg_created` | `pg_id`, `image_count`, `room_types` |
| `logout` | — |

### 13.4 Funnel Tracking

1. `signup_started` → `otp_sent` → `otp_verified` → `profile_completed` → `first_pg_viewed`
2. `login_started` → `otp_verified` → `home_loaded`
3. Admin: `create_pg_started` → `images_uploaded` → `pg_published`

### 13.5 Error Events

`api_error`: `{ code, status, path, request_id }` — no response bodies.

### 13.6 Performance Metrics

- `app_cold_start_ms`
- `api_latency_ms`: `{ endpoint, percentile }` from client timer
- `image_load_ms` on PG cards

---

## 14. Security

### 14.1 Secure Storage

- **Refresh token** → Keychain (iOS) / EncryptedSharedPreferences (Android) via `expo-secure-store`.
- Never log tokens; never persist access token in AsyncStorage unencrypted.
- Clear on logout and `TOKEN_REUSE_DETECTED`.

### 14.2 Certificate Pinning

- **V1**: Rely on system TLS (ATS on iOS; Android network security config).
- **V1.1+**: Consider `react-native-ssl-pinning` for prod API cert/public key pin — coordinate with ops rotation.

### 14.3 Sensitive Data Handling

| Data | Rule |
|---|---|
| `contactPhone` | **V1**: show on PG Detail on load (from API); never log. Optional UI footnote re responsible use. **V2**: click-to-reveal (Backend §19). **Dial**: use API E.164 as-is in `tel:` URI. **Display**: format `+919876543210` → `+91 98765 43210` |
| Phone (user) | Mask in UI except logout confirm |
| Profile photos | URLs are public in V1 — warn in privacy policy |

### 14.4 Screenshot Prevention

- **Not required V1** for customer flows.
- Optional `FLAG_SECURE` on Android for admin screens — product decision (may hinder support screenshots).

### 14.5 Root / Jailbreak Detection

- **V1**: Soft warning only (optional `expo-device` heuristics); do not block — false positives harm legitimate users.
- Re-evaluate for payment flows in V2.

### 14.6 Other

- Disable JS debugging in prod builds.
- Obfuscate Hermes bytecode (release).
- No secrets in app bundle except Turnstile **site** key (public).
- Prohibit `X-User-Id` / `X-User-Role` headers in client code — backend strips anyway.

---

## 15. Edge Cases

Frontend-specific scenarios **not fully specified** in the Backend TRD:

| # | Edge Case | Handling |
|---|---|---|
| 1 | **Parallel refresh** | Single-flight mutex; queue requests; one retry after refresh |
| 2 | **Duplicate OTP verify tap** | Disable button after first tap; ignore duplicate responses |
| 3 | **Duplicate profile submit** | Disable CTA; handle `409 PROFILE_ALREADY_EXISTS` gracefully |
| 4 | **Slow 3G** | Client upload timeout **120s** (align with Auth multipart proxy §9.4); skeleton UI; upload progress; cancel upload |
| 5 | **Offline mid-upload** | Pause; resume with **same** `X-Idempotency-Key` and file URI |
| 6 | **App backgrounded during OTP** | OTP may expire — show expiry on resume; allow resend |
| 7 | **App killed during profile photo upload** | Orphan media (>24h cleanup server-side); user may need re-pick |
| 8 | **App killed during admin PG create** | Persist draft + idempotency key in AsyncStorage; offer resume |
| 9 | **Session expired on deep link** | Complete login → navigate to pending route from SecureStore (§2.5) |
| 10 | **Admin demoted while app open** | Decode `role` from refreshed JWT; until refresh, UI may show admin ≤15 min; `403` on admin API → hide Manage tab + message |
| 11 | **Admin promoted while app open** | `role` updates on next token refresh (decode new JWT) — pull-to-refresh on Account or foreground refresh |
| 12 | **Version mismatch** | Old app on new API — generic error; future: force update endpoint |
| 13 | **Camera/gallery permission denied** | Inline explanation + open Settings |
| 14 | **Incoming call during OTP** | Preserve OTP state; SMS retriever may still fill |
| 15 | **Low storage** | Catch image picker / cache errors; suggest freeing space |
| 16 | **Date/time wrong** | JWT expiry issues — detect clock skew via large `expiresIn` mismatch; show "Check device time" |
| 17 | **List thumbnail null** | Show placeholder image (backend omits on batch miss) |
| 18 | **Search stale after admin edit** | Detail correct; list wrong ≤5 min — optional "Refresh" hint for admins |
| 19 | **Double navigation to Profile Setup** | Idempotent routing guard in splash |
| 20 | **WebView CAPTCHA failure** | Retry load; fallback message to contact support |
| 21 | **Indian locale formatting** | `startingRent` integer — format with `en-IN`; no decimals |
| 22 | **Soft-deleted PG in cache** | Detail `404` after delete — remove from list cache locally |
| 23 | **Idempotency stuck 24h** | New key only after user confirms discard (rare) |
| 24 | **Redis outage** | Widespread `503` — global maintenance-style banner |
| 25 | **Double `+91` in dialer** | Use `contactPhone` from API directly in `tel:` — never prepend country code again |
| 26 | **Pagination off-by-one** | Stop infinite scroll when `(page + 1) >= totalPages` |
| 27 | **Detail with missing images** | Backend returns `200` with fewer images — show placeholder for empty carousel |
| 28 | **Biometric enrollment changed** | Disable `biometricUnlockEnabled`; migrate refresh token to standard SecureStore |
| 29 | **Biometric cancel** | Route to OTP; do not wipe tokens until logout or `401` |
| 30 | **App backgrounded > 60s with biometrics on** | Re-prompt BiometricLock on foreground (§4.6) |
| 31 | **API returns PROFILE_INCOMPLETE mid-session** | User skipped profile via deep link race → interceptor → Profile Setup |
| 32 | **Prefetch cities while incomplete** | Do not prefetch reference data until `GET /users/me` is `200` |

---

## 16. Technical Architecture

### 16.1 Recommended Stack

| Layer | React Native (Recommended) | Flutter (Alternative) |
|---|---|---|
| Framework | Expo SDK 52+, RN 0.76 | Flutter 3.24+ |
| Navigation | React Navigation 7 | go_router |
| Server state | TanStack Query 5 | riverpod + dio |
| Client state | Zustand | riverpod |
| Forms | React Hook Form + Zod | flutter_form_builder |
| HTTP | Axios or `fetch` + interceptors | dio |
| Images | expo-image | cached_network_image |
| Secure storage | expo-secure-store | flutter_secure_storage |
| Biometrics | expo-local-authentication | local_auth |
| Testing | Jest, RNTL, Maestro E2E | flutter_test, integration_test |

### 16.2 Architecture Pattern — Clean + MVVM

```
presentation/     # Screens, components, hooks (ViewModel logic in hooks)
├── features/
│   ├── auth/
│   ├── browse/
│   ├── search/
│   ├── pg-detail/
│   ├── profile/
│   └── admin/
domain/           # Entities, use-cases (pure TS)
data/             # API clients, DTOs, mappers, repositories
core/             # DI, network, storage, analytics, theme
```

**ViewModel** = custom hook per screen (e.g. `usePgDetail(pgId)`) wrapping use-cases + TanStack Query.

### 16.3 Folder Structure (React Native)

```
mobile/
├── app/                    # Expo Router optional; or src/App.tsx
├── src/
│   ├── core/
│   │   ├── api/            # client.ts, interceptors, generated types
│   │   ├── auth/           # tokenStorage, refreshMutex
│   │   ├── config/         # env
│   │   ├── navigation/
│   │   └── theme/
│   ├── domain/
│   │   ├── entities/
│   │   └── useCases/
│   ├── data/
│   │   ├── repositories/
│   │   └── mappers/
│   ├── presentation/
│   │   ├── components/
│   │   └── features/
│   └── shared/
│       └── errors/
├── assets/
├── app.json
├── eas.json
└── package.json
```

### 16.4 Networking Layer

- `ApiClient` class with injectable base URL.
- Request interceptor: attach JWT, `X-Request-Id`.
- Response interceptor: refresh + error mapping.
- Separate `AuthApi`, `UserApi`, `MediaApi`, `PgApi` modules (logical; same host).

### 16.5 Dependency Injection

- Lightweight: factory functions + React Context for test doubles.
- Avoid heavy DI frameworks in V1.

### 16.6 Local Database

- **V1**: No SQLite required.
- **Optional**: `expo-sqlite` or WatermelonDB for offline list cache in V1.1.
- Reference data: JSON in AsyncStorage acceptable.

### 16.7 Testing Strategy

| Layer | Tool | Coverage Target |
|---|---|---|
| Unit | Jest | Mappers, validators, refresh mutex, biometric bootstrap gating |
| Component | React Native Testing Library | Forms, PGCard, OTP |
| Integration | MSW mock API | Auth flow, search |
| E2E | Maestro | Signup, browse, admin create (staging) |
| Contract | `openapi-typescript` + snapshot | DTO drift vs pinned `contracts/openapi.json` |

**CI**: lint, typecheck, unit tests on PR; nightly E2E against staging.

### 16.8 Build & Release

- **Expo EAS Build** for signed artifacts.
- Channels: `development`, `preview`, `production`.
- OTA updates for JS-only fixes (Expo Updates) — not for native module changes.
- Environment: `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_TURNSTILE_SITE_KEY`, `EXPO_PUBLIC_BIOMETRIC_MOCK` (dev only).

---

## 17. Open Questions

| # | Question | Impact | Proposed Default |
|---|---|---|---|
| 1 | **Turnstile on mobile** — WebView UX acceptable for V1? | OTP conversion | **Resolved V1** — WebView on OTP screen; native attestation V2 (§7.7) |
| 2 | **Separate admin app vs role-gated tabs?** | Release scope | Single app, conditional Manage tab |
| 3 | **Force update / min version API?** | Store compliance | Remote config JSON on CDN V1.1 |
| 4 | **Push notification backend** | Engagement | **Resolved V1** — defer permission prompt; stub linking only (§12.4) |
| 5 | **Contact phone scraping mitigation** | Privacy | **Resolved V1** — show `contactPhone` on detail on load; optional "Contact owners responsibly" footnote; click-to-reveal deferred to V2 (Backend §19) |
| 6 | **Account deletion UI** | DPDP | **Resolved V1** — "Request account deletion" in Account (mailto/support); link privacy policy (§3.10) |
| 7 | **Wishlist / saved PGs** | Retention | Out of scope V1 — no UI |
| 8 | **Maps / directions** | UX | **Resolved V1** — optional `geo:{lat},{lng}` intent on PG Detail when coordinates present (§3.8) |
| 9 | **Image reorder on edit** | Admin | **Resolved V1** — no reorder API; `add` appends only (§3.16) |
| 10 | **Video upload in admin** | Scope | V1 UI: images only; video MIME supported but hide unless product wants |
| 11 | **Maintenance mode flag** | Ops | No backend endpoint — use static status page or Firebase Remote Config |
| 12 | **Rate limit UX** | 429 handling | Show `RATE_LIMIT_EXCEEDED` with wait time if server adds `Retry-After` |
| 13 | **OpenAPI codegen cadence** | Contract drift | **Resolved** — pin artifact per backend release tag; CI codegen from `contracts/openapi.json` (§6, §16.7) |
| 14 | **Biometric unlock** | Convenience | **Resolved V1** — Face ID / fingerprint app unlock after OTP; client-only (§7.6); no backend API |
| 15 | **Hindi/regional i18n** | Market | English-only V1; structure strings for i18n |
| 16 | **Age minimum 16 vs backend CHECK 13–120** | Validation | **Resolved** — use 16–100; `users/TRD.md` aligned with parent §6.2 |
| 17 | **JWT role for admin UI** | Security | Decode JWT for UI only; never trust for authorization (server enforces) |
| 18 | **Stuck `IDEMPOTENCY_IN_PROGRESS`** | Admin create | Backoff 3× then offer new key (creates duplicate risk — warn admin) |
| 19 | **Analytics provider final selection** | Compliance | PostHog self-host vs Firebase — legal review for India |

---

## 18. Risks & Recommendations

### 18.1 Frontend Implementation Risks

| Risk | Severity | Mitigation |
|---|---|---|
| Full-size images on 4G lists | **High** | Aggressive `expo-image` caching, resize-on-upload, placeholder dominants |
| Turnstile WebView friction | **Medium** | Optimize WebView load; track funnel drop-off |
| Token refresh races | **High** | Single-flight mutex; integration tests |
| Admin + customer role confusion | **Medium** | Clear tab separation; re-fetch role on refresh |
| Search/list staleness | **Low** | User education; pull-to-refresh; admin footnote |
| No offline writes | **Medium** | Clear offline banners; upload queue |
| 15-min access token after logout on other device | **Low** | Document in Sessions screen |
| Large admin create form state loss | **Medium** | Persist draft locally |

### 18.2 Scalability Concerns

- Infinite scroll with OFFSET pagination — deep pages may slow; monitor `page>5` latency; V2 cursor pagination.
- Image memory on long browse sessions — cache eviction policy.
- TanStack Query cache growth — `gcTime` limits per query key.

### 18.3 Backend Improvements (for Mobile)

| Recommendation | Benefit |
|---|---|
| **Thumbnails (`thumb.jpg`)** V2 | Faster list scroll, lower data usage |
| **Click-to-reveal contact** V2 | Reduce scraping; better compliance |
| **`GET /v1/app/config`** | Force update, maintenance, feature flags |
| **Device token registration API** | Push notifications |
| **Cursor-based pagination** | Smoother infinite scroll |
| **Presigned upload URLs** | Faster uploads; less Auth proxy load |
| **Search cache invalidation** V2 | Fresher list after admin edits |
| **`DELETE /v1/users/me`** V2 | Self-service account deletion |
| **Reduce access token TTL + refresh** or revocation epoch | Faster session kill |

### 18.4 Frontend Design Improvements

| Recommendation | Benefit |
|---|---|
| Map preview (V2) | Better location context |
| Wishlist (V2) | Retention |
| Compare PGs | Decision support |
| Recent searches (local) | Faster repeat search |
| Share listing deep link | Organic growth |
| In-app feedback | Qualitative signal |
| Haptic + sound on OTP success | Delight (optional) |

---

## Appendix A: API Base Paths (Client)

All paths relative to Auth Service. See `http://localhost:8080/docs` for OpenAPI.

## Appendix B: Reference Data (V1 Seed)

**Cities**: Bangalore, Pune, Hyderabad, Delhi, Mumbai, Chennai.

**Amenities**: WiFi, AC, Laundry, Food Included, Power Backup, Parking, CCTV, Gym, Housekeeping, RO Water.

## Appendix C: Document History

| Version | Date | Notes |
|---|---|---|
| 1.7 | 2026-06-30 | Product decision: Turnstile WebView accepted for V1 OTP (§7.7) |
| 1.6 | 2026-06-30 | Dual profile gate: client navigation + server `403 PROFILE_INCOMPLETE`; interceptor handling (Backend v1.36) |
| 1.5 | 2026-06-30 | Biometric app unlock in scope (§7.6): BiometricLock screen, protected refresh storage, Account toggle; no backend changes |
| 1.4 | 2026-06-30 | Product decision: V1 show owner contact phone on PG detail (no click-to-reveal) |
| 1.3 | 2026-06-30 | Removed admin phone search; users list is paginated browse only (Backend v1.34) |
| 1.2 | 2026-06-30 | PG detail partial images; E.164 dial/display; room repeater spec; browse sort options; pagination fix; amenityIds max 10; sessions deviceLabel fallback; admin users list envelope; JWT role on refresh; pinned OpenAPI; push permission deferred V1; open questions resolved |
| 1.1 | 2026-06-30 | Admin PG create fields; server-authoritative profile gate; SecureStore deep links; OTP `remainingAttempts`; upload timeout 120s; browse-listings admin note |
| 1.0 | 2026-06-30 | Initial mobile Frontend TRD from Backend TRD v1.32 |

---

*This document is the authoritative frontend specification for FindMyPG Mobile V1. Behavioral conflicts with the Backend TRD are resolved in favor of the Backend TRD.*
