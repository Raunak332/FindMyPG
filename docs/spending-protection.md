# Spending protection

FindMyPG has a card on two accounts. This page says what can cost money, what
the code does to stop someone running up a bill, and the alerts to set by hand.

## What can cost money

| Where | Free | What would cost money | Can someone else trigger it? |
| --- | --- | --- | --- |
| Cloudflare R2 (photos, backups) | 10 GB stored, 1M writes (Class A) and 10M reads (Class B) a month; downloads (egress) are free | Storage past 10 GB ($0.0185/GB-month), writes past 1M ($4.50 per million), reads past 10M ($0.36 per million) | Yes: by uploading lots of photos, or by requesting photo URLs millions of times |
| WhatsApp Cloud API (login codes, once live) | none | Each login message | Yes: by requesting codes for many numbers |
| Oracle Cloud | Always Free VM, 10 TB/month outbound traffic | Nothing while the account stays on the **Free Tier**: Oracle cannot charge a Free Tier account. Only a Pay As You Go upgrade makes it billable. | No bill. The worst an attacker can do is fill the disk or slow the server. |

So the money risks are R2 and WhatsApp. Oracle is a "keep it running" risk.
**Do not upgrade Oracle to Pay As You Go** without deciding it on purpose.

## What the code does

### Photo uploads (R2)

- Only signed-in users can upload. Customers and owners can only upload
  JPEG, PNG or WebP photos (checked from the file's bytes, not its name), at
  most 10 MB, one file per request. Extra files in a request are refused.
- **Rate limit** at the gateway: 10 uploads a minute and 60 an hour per user,
  20 a minute per network.
- **Daily quota per user** (rolling 24 hours, admins exempt): 30 photos or
  150 MB. Answer: 429 "Daily upload limit reached".
- **Daily budget for everyone**: 1,000 photos or 2 GB a day. Past it, uploads
  pause for everyone (503) until older uploads leave the 24-hour window.
- **Storage cap**: uploads stop at 8 GB of stored photos, leaving room under the
  free 10 GB for backups.
- **Unused uploads are deleted**: a photo not attached to a profile or listing
  within 24 hours is removed from R2 (checked every hour). Photos waiting on an
  owner change request are kept until it is approved, rejected or cancelled.
  (This fixed a bug where only the first 500 unused photos were removed each
  night, and another where photos on a pending request could be deleted.)
- **One write per photo**: uploads use a single PutObject (before, photos over
  5 MB used a 4-step multipart upload = 4 billed writes).
- **Reads**: photos are stored with `Cache-Control: immutable, 1 year`, so
  phones and browsers keep them and don't re-download. The server's health
  check now pings R2 once every 10 minutes instead of every 15 seconds.

### Login codes (WhatsApp)

- Cloudflare Turnstile CAPTCHA on every code request (the server refuses to
  start in production without it).
- Per number: 3 codes per 15 minutes and 10 per day. Per network: 10 a minute
  and 30 a day (IPv6 networks are counted per /64, so rotating addresses
  doesn't help).
- **Global budget**: 100 messages an hour and 500 a day (`SMS_HOURLY_CAP`,
  `SMS_DAILY_CAP`). Each message is counted *before* it is sent, atomically,
  so a burst of parallel requests can't slip past the cap.
- Owner login codes go through the same limits.

### Emergency stop (kill switch)

On the server, no restart needed:

```bash
bash ~/findmypg/deploy/kill-switch.sh on all       # stop uploads and login messages
bash ~/findmypg/deploy/kill-switch.sh status       # what's stopped, messages sent today
bash ~/findmypg/deploy/kill-switch.sh off all      # resume
```

While login messages are stopped, the test numbers in `OTP_TEST_NUMBERS` can
still log in (they send nothing), so the admin is never locked out. Everyone
already logged in keeps working, and browsing and photos keep working.
`MEDIA_UPLOADS_ENABLED=false` in `deploy/.env` is a permanent off switch for
uploads.

### Oracle server

- Container logs are capped (10 MB x 5 files per container).
- `disk-guard.sh` runs hourly: above 80% disk it clears Docker build cache and
  unused images; above 90% it deletes the oldest local backups (keeps 3).
- `backup.sh` skips a backup if less than 2 GB is free, and deletes R2 backup
  copies older than `BACKUP_KEEP_DAYS` (backups share R2's free 10 GB).
- Redis is capped at 256 MB. Only Caddy (ports 80/443) is reachable from the
  internet; the database and services are not.

## Alerts to set by hand (free)

1. **Cloudflare budget alert** (emails you; does not stop anything):
   Cloudflare dashboard > Manage Account > Billing > Billable Usage >
   **Create budget alert**. Suggested threshold: **$1**, recipient: your email.
2. **Cloudflare R2 usage check**: R2 > Overview shows storage and Class A/B
   operations for the month. Look at it weekly while testing.
3. **R2 API token**: the token in `deploy/.env` should have **Object Read &
   Write** on the photos bucket only (not Admin), so a leaked key can't create
   buckets or touch other data. Use a separate token for the backups bucket.
4. **Backups bucket lifecycle rule**: R2 > findmypg-backups > Settings >
   Object lifecycle rules > delete after 30 days (backup.sh also prunes).
5. **Oracle**: stay on Free Tier. Optionally Billing & Cost Management >
   Budgets > Create Budget ($1) for an email if anything ever shows a cost.

## Before public launch

- The photos bucket's public link is the `r2.dev` address. Cloudflare
  rate-limits r2.dev and says it is for testing, which caps how many billable
  reads an attacker can cause, but can also slow real users. When FindMyPG has
  its own domain on Cloudflare, connect `img.<domain>` as the bucket's custom
  domain: Cloudflare's cache then serves repeat views, and you can add a free
  rate-limiting rule and hotlink protection there. (A domain costs money: ask
  first.)
- Switch Turnstile from the test keys to real keys (already required in
  `docs/production-checklist.md`).
- Revisit the caps above as real traffic grows; they are deliberately low.
