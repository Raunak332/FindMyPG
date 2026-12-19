# Deploy the backend on one free VM

This folder runs the whole FindMyPG backend on a single Ubuntu server with
Docker: the four NestJS services, one Postgres server (a database per
service), Redis, and Caddy for automatic HTTPS. Photos go to Cloudflare R2.

It is built for Oracle Cloud's Always Free ARM VM, but `setup.sh` works on any
Ubuntu 22.04/24.04 VM (AWS EC2, DigitalOcean, Hetzner...), ARM or x86.

```
internet ──443──> Caddy ──> auth :8080 (gateway) ──> users :8082
                                                 ├──> media :8083 ──> Cloudflare R2
                                                 └──> pg    :8084
                     postgres (auth, users, media, pg)  ·  redis
```

Only Caddy has open ports. Users, Media, PG, Postgres and Redis are on a
private Docker network.

| File | What it does |
| --- | --- |
| `setup.sh` | Installs Docker, opens ports 80/443, creates `.env` with fresh secrets, builds and starts everything. Run it again to update. |
| `docker-compose.yml` | The stack. Each service runs `prisma migrate deploy` before it starts. |
| `.env.example` | Every setting, with notes. `setup.sh` copies it to `.env`. |
| `backup.sh` | Daily database dump (cron, 03:00 IST) to `~/findmypg-backups`, optional copy to R2. |
| `restore.sh` | Restores all databases from a backup folder. |
| `make-admin.sh` | Makes a signed-up phone number an ADMIN. |

## First install

1. Create the VM (Ubuntu, ARM `VM.Standard.A1.Flex`, 2 OCPU / 12 GB is the
   Always Free maximum). In its subnet's **security list**, add ingress rules
   for TCP 80 and TCP 443 from `0.0.0.0/0`. (On AWS: the security group.)
2. Pick the API's address and put it in `.env` as `API_DOMAIN` (step 4):
   - **Recommended:** a free DuckDNS name such as `findmypg-api.duckdns.org`,
     or `api.yourdomain.com`, pointing at the VM's public IP. The app keeps
     this address if you ever move servers.
   - **Quickest:** leave it empty and `setup.sh` uses `<ip>.sslip.io`. Fine
     for a first test, but the address changes if the IP changes.
3. SSH in and run:
   ```bash
   sudo apt-get update && sudo apt-get install -y git
   git clone https://github.com/Raunak332/FindMyPG.git ~/findmypg
   bash ~/findmypg/deploy/setup.sh
   ```
4. The first run stops and lists what to fill in `~/findmypg/deploy/.env`
   (`nano ~/findmypg/deploy/.env`): R2 keys, `OTP_TEST_NUMBERS`, maybe
   `API_DOMAIN`. Then run `bash ~/findmypg/deploy/setup.sh` again. The first
   build takes 5 to 10 minutes. It ends by printing
   `FindMyPG API is live at https://...`.
5. Sign up in the app with your test number, then
   `bash ~/findmypg/deploy/make-admin.sh <your 10-digit number>`.

## Login codes before WhatsApp is ready

With `SMS_PROVIDER=none` (the default here) nothing is sent to anyone. Only the
numbers in `OTP_TEST_NUMBERS` can sign up or log in, each with the fixed code
you chose, for example `OTP_TEST_NUMBERS=9876543210:482913`. Any other number
gets "Login codes cannot be sent right now". Codes are never written to logs.

When WhatsApp works: set `SMS_PROVIDER=whatsapp`, fill `WHATSAPP_ACCESS_TOKEN`
and `WHATSAPP_PHONE_NUMBER_ID`, empty `OTP_TEST_NUMBERS` (or keep a single
Play Store reviewer number), and run `setup.sh` again.

## CAPTCHA while testing

Production only accepts Cloudflare Turnstile. `.env.example` uses Cloudflare's
official **test** secret, which accepts only the dummy token made by the test
site key. Build the app with
`EXPO_PUBLIC_TURNSTILE_SITE_KEY=1x00000000000000000000AA`. This is the same as
no CAPTCHA, which is fine while only test numbers can log in. Before a public
launch, create a real Turnstile widget and use its keys.

## Everyday commands

```bash
cd ~/findmypg/deploy
docker compose ps                     # status of every container
docker compose logs -f auth           # follow the gateway's logs
bash setup.sh                         # pull the latest code, rebuild, restart
docker compose restart auth           # restart one service after editing .env
```

`setup.sh` deploys whatever branch `~/findmypg` is on (`main` by default).

## Backups and restore

`backup.sh` runs every night and keeps `BACKUP_KEEP_DAYS` (14) days of dumps in
`~/findmypg-backups/<date>/`. A dump on the same VM does not survive losing
the VM, so also set the `BACKUP_R2_*` values to copy each dump to a private R2
bucket (with a 30-day lifecycle rule, as the privacy policy promises).

```bash
bash ~/findmypg/deploy/backup.sh                                  # back up now
bash ~/findmypg/deploy/restore.sh ~/findmypg-backups/<date>       # restore (asks first)
```

## Moving to another server (for example Oracle to AWS)

Everything that matters is in three places: the databases (backups),
`deploy/.env` (secrets and settings), and photos (already in R2, untouched by
a move). Expect 15 to 30 minutes of downtime.

1. Old server: `bash ~/findmypg/deploy/backup.sh`. Copy the newest
   `~/findmypg-backups/<date>` folder and `~/findmypg/deploy/.env` to your
   laptop (`scp -r ubuntu@OLD_IP:findmypg-backups/<date> .`).
2. New server (Ubuntu, ports 80/443 open in its security group):
   `git clone https://github.com/Raunak332/FindMyPG.git ~/findmypg`, copy the
   `.env` into `~/findmypg/deploy/` and the backup folder into `~`.
   Keeping the same `.env` keeps everyone's logins valid.
3. Point the domain (DuckDNS or your DNS) at the new server's IP.
4. `bash ~/findmypg/deploy/setup.sh`, then
   `bash ~/findmypg/deploy/restore.sh ~/<date>`.
5. Check `https://<API_DOMAIN>/health/ready`, then delete the old VM.

On AWS, a managed database (RDS) or Redis can replace the containers later:
point `DATABASE_URL`/`REDIS_URL` at them and restore the same dumps there.

## Oracle Always Free notes

- Always Free ARM is now 2 OCPU and 12 GB RAM in total (cut from 4/24 in June
  2026). This stack uses well under 1 GB when idle.
- Oracle may reclaim Always Free VMs that look idle for 7 days (CPU, network
  and memory all under 20%). A test server will look idle. Upgrading the
  account to Pay As You Go stops this; you are still not charged while you stay
  within Always Free limits, but FindMyPG stays on the Free Tier account (no
  Pay As You Go) so nothing can ever be billed. Set a budget alert to be safe.
- Nothing here auto-scales: one fixed VM, the default boot disk, no instance
  pools, no load balancer. If a limit is hit, the service slows or stops.
- If creating the ARM VM fails with "Out of capacity" (common in Mumbai, which
  has a single availability domain), let the CLI retry for you:

  ```bash
  brew install oci-cli                 # or Oracle's install.sh
  oci setup bootstrap                  # browser login, region ap-mumbai-1
  bash deploy/oci-create-server.sh ~/.ssh/findmypg.key.pub
  ```

  It asks Oracle once a minute until a free ARM server is available, never
  creates a second server, and prints the public IP when done.
