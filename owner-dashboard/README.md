# FindMyPG owner dashboard

A separate, multi-tenant web app for PG owners, plus the admin screens for managing owners. It talks only to the Auth gateway (`backend/auth`, port 8080).

## Who sees what

| Signed in as | How | Sees |
|---|---|---|
| **PG owner** | Mobile number + OTP via `/v1/owner-auth`. Only numbers an admin registered get an OTP. | Only the PGs assigned to them (`pg_owners`). Empty state until a PG is assigned. |
| **Admin** | The normal app login (`/v1/auth`, role must be `ADMIN`) on the **Admin** tab. | Owners, PG assignment, approvals. |

Owner tokens use their own JWT audience, so they don't work on customer APIs, and customer/admin tokens don't work on `/v1/owner/*`.

## Flows

**Admin**
1. **Owners → Add owner**: enter the mobile number (name optional). No PG needed; the number can sign in right away.
2. **Owners → search → open owner → Assign PG**: search PGs by name/address and assign or remove them. Turning **Dashboard access** off signs the owner out on their next request.
3. **Approvals**: review owner changes (before → after, new photos) and approve or reject with a note.

**Owner**
- **My PGs**: cards with starting rent, free rooms, live/paused and "change in review".
- **Rooms & pricing** (live): rent, deposit, total rooms, +/− rooms available, add a room type.
- **Amenities** (live) and the **Live / Paused** switch (paused PGs are hidden from tenants).
- **Details & photos** (needs approval): name, description, address, city, location, contact, photos.
- **History**: every change, who made it and when. **Requests**: status of everything sent for review. **Submit a new PG** (needs approval).

## Run locally

```bash
# backend running on :8080 (see backend/README.md)
cd owner-dashboard
npm install
npm run dev        # http://localhost:5174, proxies /v1 to API_PROXY_TARGET (default http://localhost:8080)
npm run build      # type-check + production build to dist/
```

For production set `VITE_API_BASE_URL` to the gateway URL (e.g. `https://api.findmypg.in`) and `VITE_TURNSTILE_SITE_KEY` to the Cloudflare Turnstile site key, and serve `dist/` as a static site with SPA fallback to `index.html` (e.g. `owner.findmypg.in`). `vercel.json` sets the SPA fallback and security headers (CSP, no framing). Add the dashboard origin to `CORS_ORIGINS` on the gateway, which only allows listed browser origins in production. See `docs/production-checklist.md`.

SMS is still mocked: the OTP is printed in the Auth Service log (`[MOCK SMS] OTP for +91…`).

## Stack

React 19 + Vite + TypeScript, React Router, Feather icons (`react-feather`) and Plus Jakarta Sans. Colours, type scale and radii mirror `frontend/src/styles/theme.ts` (see `frontend/DESIGN.md`) in `src/styles/global.css`.

Tokens are kept in `localStorage`; access tokens last 15 minutes and are refreshed automatically. Moving the refresh token to an httpOnly cookie is a sensible hardening step before launch.
