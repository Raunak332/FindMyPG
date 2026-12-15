# Production checklist

What must be true before FindMyPG takes real users. Planned hosting: Railway
(backend, Postgres, Redis), Vercel (owner dashboard, website), Expo EAS (app).

**Free test hosting:** `deploy/` runs the whole backend on one Ubuntu VM
(Oracle Cloud Always Free, or any VM such as AWS EC2) with docker-compose and
Caddy for HTTPS. See `deploy/README.md`. It sets the gateway and proxy values
below for you; `deploy/.env.example` lists the rest.

## Backend services (Railway)

Each service builds from the `backend/` folder (the pnpm workspace root):
set the Railway root directory to `backend` and the Dockerfile path to
`<service>/Dockerfile`. Set the pre-deploy command to
`npx prisma migrate deploy` so migrations run before every release.

Only the Auth gateway gets a public domain. Users, Media and PG must stay on
Railway's private network: they trust `X-User-Id` / `X-User-Role` from
anyone holding the internal service key.

### Every service

| Variable | Value |
| --- | --- |
| `NODE_ENV` | `production` (the Dockerfiles set it) |
| `DATABASE_URL` | that service's own database |
| `INTERNAL_SERVICE_KEY` | the same random value in all four, 32+ characters (`openssl rand -hex 32`). Services refuse to start with a shorter key. |
| `LOG_LEVEL` | `info` |

### Auth gateway

| Variable | Value |
| --- | --- |
| `JWT_SECRET`, `OTP_HMAC_SECRET` | random, 32+ characters each |
| `OWNER_JWT_SECRET` | random, 32+ characters, different from `JWT_SECRET` (enforced) |
| `SMS_PROVIDER` | `whatsapp` (+ `WHATSAPP_*`, see `whatsapp-otp-setup.md`). `mock` is refused in production. `none` sends nothing (only `OTP_TEST_NUMBERS` can log in), for testing before WhatsApp is set up. |
| `OTP_TEST_NUMBERS` | optional `9876543210:482913,...`: these numbers get no message and log in with their fixed code. Keep it empty at launch, except a Play Store reviewer number. Codes are never logged. |
| `CAPTCHA_PROVIDER` | `turnstile` (+ `TURNSTILE_SECRET_KEY`). Anything else is refused in production. |
| `TRUST_PROXY_HOPS` | `1` on Railway. With `0`, every user shares the proxy's IP and one person can rate-limit everyone. |
| `CORS_ORIGINS` | the owner dashboard and website origins, e.g. `https://owners.findmypg.com,https://findmypg.com`. Native apps need nothing here. |
| `METRICS_TOKEN` | optional; set it to scrape `/metrics` with header `x-metrics-token`. Unset = `/metrics` returns 404. |
| `ENABLE_API_DOCS` | leave unset (Swagger is off in production) |
| `SMS_HOURLY_CAP`, `SMS_DAILY_CAP` | caps on OTP messages across all numbers (default 100/hour, 500/day); size them to your WhatsApp budget. See [spending-protection.md](spending-protection.md). |

### Media

`S3_*`, `MEDIA_BUCKET`, `MEDIA_PUBLIC_BASE_URL`. The bucket must allow public
read of objects (images are served by URL) but not listing. Upload quotas and
the storage cap (`MEDIA_*`, defaults keep R2 inside its free tier) are in
[spending-protection.md](spending-protection.md).

## Owner dashboard (Vercel)

- `VITE_API_BASE_URL` = the gateway URL, and add the dashboard origin to
  `CORS_ORIGINS` on the gateway.
- `VITE_TURNSTILE_SITE_KEY` = the Turnstile site key (login needs it once the
  gateway runs with `CAPTCHA_PROVIDER=turnstile`). Add the dashboard domain to
  the Turnstile widget's allowed hostnames.
- `vercel.json` sets security headers. If the API or image host is not
  `*.findmypg.com`, update `connect-src` / `img-src` in its
  Content-Security-Policy.

## Mobile app (EAS)

- `EXPO_PUBLIC_API_URL` = the gateway URL (https).
- `EXPO_PUBLIC_TURNSTILE_SITE_KEY` set, and `EXPO_PUBLIC_CAPTCHA_MOCK` unset.

## After the first deploy

1. Sign up in the app with the admin's phone, then run
   `pnpm bootstrap-admin -- --phone <number>` against the Auth database.
2. Check `https://<gateway>/health/ready` returns `ok` for database and Redis.
3. Send an OTP from the app and from the owner dashboard.
4. Check `https://<gateway>/docs` and `/metrics` return 404.
