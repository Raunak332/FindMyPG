import { PrismaClient } from '../src/generated/prisma';

function parsePhoneArg(): string {
  const idx = process.argv.indexOf('--phone');
  if (idx === -1 || !process.argv[idx + 1]) {
    console.error('Usage: pnpm bootstrap-admin -- --phone 9876543210');
    process.exit(1);
  }
  return process.argv[idx + 1]!;
}

async function main(): Promise<void> {
  const phone = parsePhoneArg();
  if (!/^[6-9]\d{9}$/.test(phone)) {
    console.error('Phone must be 10-digit Indian mobile (no +91 prefix)');
    process.exit(1);
  }

  const databaseUrl =
    process.env.DATABASE_URL_DIRECT ?? process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error('DATABASE_URL or DATABASE_URL_DIRECT required');
    process.exit(1);
  }

  const prisma = new PrismaClient({
    datasources: { db: { url: databaseUrl } },
  });

  await prisma.$connect();
  const e164 = `+91${phone}`;

  try {
    const user = await prisma.userAuth.findUnique({
      where: { phoneNumber: e164 },
    });

    if (!user) {
      console.error(`Phone ${phone} not found — user must sign up first`);
      process.exit(1);
    }

    if (user.role === 'ADMIN') {
      console.log(`User ${user.userId} is already ADMIN — no-op`);
      process.exit(0);
    }

    await prisma.$transaction(async (tx) => {
      await tx.userAuth.update({
        where: { userId: user.userId },
        data: { role: 'ADMIN' },
      });
      await tx.adminAuditLog.create({
        data: {
          adminId: user.userId,
          action: 'BOOTSTRAP_PROMOTE',
          entityType: 'user_auth',
          entityId: user.userId,
          payload: { source: 'bootstrap-script' },
        },
      });
    });

    console.log(`Promoted ${phone} to ADMIN (${user.userId})`);
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch((error) => {
  console.error(error);
  process.exit(1);
});
