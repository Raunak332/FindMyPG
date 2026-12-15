#!/usr/bin/env bash
# Emergency stop for the two things that can cost money, without a restart:
#   otp      WhatsApp/SMS login messages (paid per message)
#   uploads  photo uploads to Cloudflare R2 (paid past the free tier)
#
#   bash ~/findmypg/deploy/kill-switch.sh on all        # stop both now
#   bash ~/findmypg/deploy/kill-switch.sh off uploads   # resume uploads
#   bash ~/findmypg/deploy/kill-switch.sh status
#
# While "otp" is on, only the OTP_TEST_NUMBERS can log in (they cost nothing),
# so you can still get into the admin account. Existing sessions keep working,
# and people can still browse listings and see photos.
set -euo pipefail

DEPLOY_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
redis() {
  docker compose -f "$DEPLOY_DIR/docker-compose.yml" --env-file "$DEPLOY_DIR/.env" \
    exec -T redis redis-cli "$@"
}

action="${1:-status}"
target="${2:-all}"
case "$target" in
  otp|uploads) features=("$target") ;;
  all) features=(otp uploads) ;;
  *) echo "Unknown feature '$target' (use otp, uploads or all)" >&2; exit 1 ;;
esac

case "$action" in
  on)  for f in "${features[@]}"; do redis SET "killswitch:$f" "$(date -u +%FT%TZ)" >/dev/null; echo "$f: STOPPED"; done ;;
  off) for f in "${features[@]}"; do redis DEL "killswitch:$f" >/dev/null; echo "$f: running"; done ;;
  status)
    for f in otp uploads; do
      since="$(redis GET "killswitch:$f")"
      if [ -n "$since" ]; then echo "$f: STOPPED (since $since)"; else echo "$f: running"; fi
    done
    day="$(date -u +%Y%m%d)"
    echo "login messages sent today (UTC): $(redis GET "sms:count:day:$day" | grep -E '^[0-9]+$' || echo 0)"
    ;;
  *) echo "Usage: $0 on|off|status [otp|uploads|all]" >&2; exit 1 ;;
esac
