#!/usr/bin/env bash
# Dumps all four FindMyPG databases to ~/findmypg-backups, keeps
# BACKUP_KEEP_DAYS days, and optionally copies each dump to a private R2
# bucket. setup.sh runs this daily from /etc/cron.d/findmypg-backup.
#
# Restore one database (example: pg):
#   gunzip -c ~/findmypg-backups/<stamp>/pg.sql.gz | \
#     docker compose -f ~/findmypg/deploy/docker-compose.yml exec -T postgres \
#     psql -U findmypg -d pg
set -euo pipefail

DEPLOY_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="$DEPLOY_DIR/.env"
env_get() { grep -E "^$1=" "$ENV_FILE" | tail -1 | cut -d= -f2- | sed -E 's/[[:space:]]+#.*$//; s/^[[:space:]]+|[[:space:]]+$//g'; }

BACKUP_ROOT="$HOME/findmypg-backups"
STAMP="$(date -u +%Y-%m-%dT%H%MZ)"
OUT="$BACKUP_ROOT/$STAMP"
KEEP_DAYS="$(env_get BACKUP_KEEP_DAYS)"; KEEP_DAYS="${KEEP_DAYS:-14}"
PGUSER="$(env_get POSTGRES_USER)"; PGUSER="${PGUSER:-findmypg}"

compose() { docker compose -f "$DEPLOY_DIR/docker-compose.yml" --env-file "$ENV_FILE" "$@"; }

mkdir -p "$OUT"
chmod 700 "$BACKUP_ROOT"
for db in auth users media pg; do
  compose exec -T postgres pg_dump -U "$PGUSER" --no-owner --clean --if-exists "$db" | gzip > "$OUT/$db.sql.gz"
done
echo "$(date -u +%FT%TZ) backup ok: $OUT ($(du -sh "$OUT" | cut -f1))"

find "$BACKUP_ROOT" -mindepth 1 -maxdepth 1 -type d -mtime +"$KEEP_DAYS" -exec rm -rf {} +

BUCKET="$(env_get BACKUP_R2_BUCKET)"
if [ -n "$BUCKET" ]; then
  docker run --rm -v "$OUT:/backup:ro" \
    -e AWS_ACCESS_KEY_ID="$(env_get BACKUP_R2_ACCESS_KEY_ID)" \
    -e AWS_SECRET_ACCESS_KEY="$(env_get BACKUP_R2_SECRET_ACCESS_KEY)" \
    -e AWS_DEFAULT_REGION=auto \
    -e AWS_REQUEST_CHECKSUM_CALCULATION=when_required \
    -e AWS_RESPONSE_CHECKSUM_VALIDATION=when_required \
    amazon/aws-cli:latest s3 cp /backup "s3://$BUCKET/$STAMP/" --recursive \
    --endpoint-url "$(env_get S3_ENDPOINT)" --only-show-errors
  echo "$(date -u +%FT%TZ) copied to r2://$BUCKET/$STAMP/"
fi
