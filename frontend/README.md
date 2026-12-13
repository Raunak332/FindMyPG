# FindMyPG Mobile (V1)

React Native (Expo) customer app for Android and iOS.

## Prerequisites

- Node.js 22.13+ (or 24.3+) — required by Expo SDK 58
- A development build (`npx expo run:android` / `npx expo run:ios`, or an EAS development build). Expo Go for SDK 58 may lag the SDK release.
- Backend running at `http://localhost:8080` (see `../backend/README.md`)

## Setup

```bash
cp .env.example .env
npm install
npm start
```

### Environment

| Variable | Description |
|---|---|
| `EXPO_PUBLIC_API_URL` | Auth gateway URL (default `http://localhost:8080`) |
| `EXPO_PUBLIC_TURNSTILE_SITE_KEY` | Cloudflare Turnstile site key |
| `EXPO_PUBLIC_CAPTCHA_MOCK` | Set to `test-pass` for local dev without Turnstile |
| `EXPO_PUBLIC_BIOMETRIC_MOCK` | Set to `true` to skip biometric prompts in dev |

## Platform targets

- Expo SDK 58 / React Native 0.88 / React 19.3 (New Architecture).
- Android builds target API 36 (Android 16), as required by Google Play since 31 Aug 2026 (Expo's default `targetSdkVersion`).
- Filters sheet uses `@expo/ui/community/bottom-sheet` (native, `@gorhom/bottom-sheet`-compatible API).

## Scripts

- `npm start` — Expo dev server
- `npm run android` — Open on Android emulator/device
- `npm run ios` — Open on iOS simulator/device
- `npm run typecheck` — TypeScript check
- `npm run generate:api` — Regenerate types from `contracts/openapi.json`

## V1 Scope

**Included:** Auth (OTP + profile), Browse, Search, PG Detail, Account, Sessions, biometrics, deep links.

**Deferred:** Admin Manage tab and listing CRUD (Phase 2).

## Architecture

- `src/api/` — Axios client + API modules
- `src/pages/` — Screens
- `src/navigation/` — React Navigation stacks
- `src/store/` — Zustand client state
- TanStack Query for server state
- SecureStore for tokens

Specification: [Frontend TRD (Mobile V1).md](./FindMyPG%20-%20Frontend%20TRD%20(Mobile%20V1).md)
