# FindMyPG public website

Static pages that Google Play requires, plus a simple home page:

| Path | What it is |
| --- | --- |
| `/privacy/` | Privacy policy (DPDP Act 2023). The app's Profile screen links to `https://findmypg.com/privacy`. |
| `/delete-account/` | Account deletion page for the Play Console "Delete account URL". Users can delete in the app, on this page with a phone OTP, or by email. |

Plain HTML, CSS and a little JavaScript. No framework, no dependencies. Styles follow `frontend/DESIGN.md` (pine green, Plus Jakarta Sans).

## Before you deploy

1. Fill in `site.config.json`. Every value is required except `API_BASE_URL` and `TURNSTILE_SITE_KEY`:
   - `OPERATOR_NAME`, `POSTAL_ADDRESS`: who runs FindMyPG (your name as sole proprietor, or the company) and a postal address.
   - `CONTACT_EMAIL`, `GRIEVANCE_OFFICER_NAME`, `GRIEVANCE_PHONE`: the Grievance Officer the IT Rules and DPDP Act ask for (you, at first).
   - `OTP_PROVIDER`: who delivers login codes. Prefilled with WhatsApp (Meta), the current provider; add the SMS gateway (for example `MSG91`) when you switch it on.
   - `HOSTING_PROVIDER`: where the backend and photos are hosted, for example `Railway (servers) and AWS S3 (photos)`.
   - `API_BASE_URL`: the public Auth gateway URL, for example `https://api.findmypg.com`. If empty, the online deletion form is hidden and the page shows only the in-app and email options (still enough for Google Play).
   - `TURNSTILE_SITE_KEY`: the same Cloudflare Turnstile site key as the app's `EXPO_PUBLIC_TURNSTILE_SITE_KEY`. Add the website's domain to the widget's allowed hostnames in Cloudflare.
   You can also set any of these as environment variables in Vercel or Netlify instead of committing them.
2. Check the promises the pages make and make sure they stay true: server logs and database backups kept at most 30 days, email deletion requests done within 7 days, owner listings removed within 72 hours, owner change history kept 3 years.
3. Have a lawyer review the privacy policy (see `docs/legal-and-compliance-checklist.md`).

`node build.mjs` copies the site into `dist/` and fills in the values. It fails if a required value is empty, so an unfinished policy can't go live. `node build.mjs --preview` builds anyway and leaves the gaps visible.

## Hosting for free

**Vercel**: New Project → import this repo → set **Root Directory** to `website`. `vercel.json` sets the build command and output folder. Add your domain (for example `findmypg.com`) under Domains.

**Netlify**: Add new site → import this repo → set **Base directory** to `website`. `netlify.toml` sets the rest.

**Cloudflare Pages**: root directory `website`, build command `node build.mjs`, output `dist`.

## Testing the deletion form locally

Run the backend (`backend/README.md`) with `CAPTCHA_PROVIDER=mock`, then:

```sh
cd website
API_BASE_URL=http://localhost:8080 node build.mjs --preview
npx serve dist   # any static server
```

The Auth gateway already allows cross-origin requests (`@fastify/cors` with `origin: true`). The page calls `POST /v1/auth/otp/send` and `POST /v1/auth/otp/verify` with intent `LOGIN`, then `DELETE /v1/users/me`. Cancel revokes only the session the page created (`DELETE /v1/auth/sessions/:id`). Tokens are kept in memory only.

## Play Console

- App content → Data safety → Data deletion: use `https://<your-domain>/delete-account/`.
- Store settings → Privacy policy: use `https://<your-domain>/privacy/`.
