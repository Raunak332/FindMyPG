#!/usr/bin/env bash
# Makes a signed-up user an ADMIN (same as `pnpm bootstrap-admin`, but runs
# inside the running auth container). Sign up in the app with that number first.
#
#   bash ~/findmypg/deploy/make-admin.sh 9876543210
set -euo pipefail
DEPLOY_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PHONE="${1:-}"
[[ "$PHONE" =~ ^[6-9][0-9]{9}$ ]] || { echo "Usage: $0 <10-digit Indian mobile>"; exit 1; }

docker compose -f "$DEPLOY_DIR/docker-compose.yml" --env-file "$DEPLOY_DIR/.env" \
  exec -T -e PHONE="$PHONE" auth node - <<'JS'
const { PrismaClient } = require('./dist/generated/prisma');
const prisma = new PrismaClient();
(async () => {
  const e164 = `+91${process.env.PHONE}`;
  const user = await prisma.userAuth.findUnique({ where: { phoneNumber: e164 } });
  if (!user) { console.error(`${process.env.PHONE} has not signed up yet`); process.exit(1); }
  if (user.role === 'ADMIN') { console.log('Already ADMIN'); return; }
  await prisma.$transaction(async (tx) => {
    await tx.userAuth.update({ where: { userId: user.userId }, data: { role: 'ADMIN' } });
    await tx.adminAuditLog.create({ data: {
      adminId: user.userId, action: 'BOOTSTRAP_PROMOTE', entityType: 'user_auth',
      entityId: user.userId, payload: { source: 'deploy/make-admin.sh' } } });
  });
  console.log(`Promoted ${process.env.PHONE} to ADMIN`);
})().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
JS
