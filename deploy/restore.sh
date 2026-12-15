#!/usr/bin/env bash
# Restores all four databases from a backup.sh folder. Used to recover from a
# mistake, or to move to a new server (Oracle -> AWS etc., see README.md).
# The API is stopped while it runs (a minute or two of downtime).
#
#   bash ~/findmypg/deploy/restore.sh ~/findmypg-backups/2026-12-15T2130Z
set -euo pipefail

DEPLOY_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="$DEPLOY_DIR/.env"
SRC="${1:-}"
[ -n "$SRC" ] && [ -f "$SRC/auth.sql.gz" ] || { echo "Usage: $0 <backup folder containing auth.sql.gz, users.sql.gz, media.sql.gz, pg.sql.gz>"; exit 1; }
env_get() { grep -E "^$1=" "$ENV_FILE" | tail -1 | cut -d= -f2- | sed -E 's/[[:space:]]+#.*$//; s/^[[:space:]]+|[[:space:]]+$//g'; }
PGUSER="$(env_get POSTGRES_USER)"; PGUSER="${PGUSER:-findmypg}"
compose() { docker compose -f "$DEPLOY_DIR/docker-compose.yml" --env-file "$ENV_FILE" "$@"; }

read -r -p "This REPLACES all data on this server with $SRC. Type yes to continue: " answer
[ "$answer" = "yes" ] || { echo "Cancelled."; exit 1; }

compose stop caddy auth users media pg
compose up -d postgres redis
until compose exec -T postgres pg_isready -U "$PGUSER" -d auth >/dev/null 2>&1; do sleep 2; done
for db in auth users media pg; do
  echo "Restoring $db"
  gunzip -c "$SRC/$db.sql.gz" | compose exec -T postgres psql -q -v ON_ERROR_STOP=1 -U "$PGUSER" -d "$db" >/dev/null
done
# Clear cached search results and rate limits from before the restore.
compose exec -T redis redis-cli FLUSHALL >/dev/null
compose up -d
echo "Restored from $SRC."
