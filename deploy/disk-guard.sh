#!/usr/bin/env bash
# Keeps the VM's disk from filling up (a full disk stops Postgres and the
# whole API). setup.sh runs this hourly from /etc/cron.d/findmypg-disk-guard.
#
# Above 80% used: removes Docker build cache and unused images.
# Above 90% used: also deletes the oldest local backups, keeping the newest 3.
# Container logs are already capped (10 MB x 5 files each, docker-compose.yml).
set -euo pipefail

BACKUP_ROOT="$HOME/findmypg-backups"
used() { df --output=pcent / | tail -1 | tr -dc '0-9'; }
log() { echo "$(date -u +%FT%TZ) disk-guard: $*"; }

pct="$(used)"
[ "$pct" -lt 80 ] && exit 0

log "disk ${pct}% used; pruning Docker build cache and unused images"
docker builder prune -af >/dev/null 2>&1 || true
docker image prune -af >/dev/null 2>&1 || true

pct="$(used)"
if [ "$pct" -ge 90 ] && [ -d "$BACKUP_ROOT" ]; then
  log "disk still ${pct}% used; deleting old local backups (keeping newest 3)"
  find "$BACKUP_ROOT" -mindepth 1 -maxdepth 1 -type d -printf '%f\n' | sort | head -n -3 |
    while read -r dir; do rm -rf "${BACKUP_ROOT:?}/$dir"; log "deleted backup $dir"; done
fi

# Keep the cron logs themselves small.
for f in "$BACKUP_ROOT"/*.log; do
  [ -f "$f" ] && [ "$(stat -c %s "$f")" -gt 5242880 ] && tail -c 1048576 "$f" > "$f.tmp" && mv "$f.tmp" "$f"
done
log "disk now $(used)% used"
