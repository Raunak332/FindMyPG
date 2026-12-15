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
| `EXPO_PUBLIC_TURNSTILE_BASE_URL` | Page address the CAPTCHA runs under (default `https://findmypg.com`). Its host must be allowed in the Turnstile widget settings. |
| `EXPO_PUBLIC_CAPTCHA_MOCK` | Set to `test-pass` for local dev without Turnstile |
| `EXPO_PUBLIC_BIOMETRIC_MOCK` | Set to `true` to skip biometric prompts in dev |

## Android test build (APK)

Builds an APK you install straight on a phone, no Play Store. Builds run in
Expo's cloud (free plan is enough).

1. Make a free account at https://expo.dev/signup.
2. In `frontend/`: `npm install -g eas-cli`, then `eas login` and `eas init`
   (links the app to your account and adds its project id to `app.json`; commit that change).
3. Tell the build where the backend is (the `https://` domain from the deploy guide, no trailing slash):

   ```bash
   eas env:create --environment preview --name EXPO_PUBLIC_API_URL \
     --value https://<your-domain> --visibility plaintext
   ```

   Change it later with `eas env:update`. The build refuses to start without an
   `https://` address, so a test build can never point at `localhost`.
4. `eas build --platform android --profile preview`. Say yes when it offers to
   create an Android keystore. After 10 to 20 minutes it prints a link and a QR code.
5. Open the link on the phone, download the APK and install it (allow
   "Install unknown apps" for your browser when Android asks).

The `preview` profile uses Cloudflare's Turnstile **test** site key, which
matches the test secret in `deploy/.env.example`. Login works only for numbers
in the server's `OTP_TEST_NUMBERS`, with their fixed codes, until WhatsApp OTP
is set up. Before a public launch, put a real Turnstile site key in `eas.json`
(and the matching secret on the server).

Builds can also start from GitHub: in the Expo dashboard, open the project,
then Project settings > GitHub, connect the repo with base directory `frontend`.

Without Expo's cloud, `eas build --platform android --profile preview --local`
builds on your own computer (needs Java 17 and the Android SDK).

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
