import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { getEnv } from '../common/config/env.schema';
import { USER_ROLE } from '../common/constants';
import { ErrorCode } from '../common/error-codes';
import { PrismaService } from '../prisma/prisma.module';
import type { AuthenticatedUser } from '../common/auth/current-user.decorator';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Spending guard for Cloudflare R2. Every upload is a paid operation once the
 * free tier is used up, and every stored byte counts toward the 10 GB free
 * storage. Limits come from env (see env.schema.ts) and are counted from the
 * `media` table, so they hold across restarts and need no extra store.
 *
 * - Kill switch: MEDIA_UPLOADS_ENABLED=false refuses every upload.
 * - Per user, rolling 24 h: count and bytes (admins exempt).
 * - Everyone, rolling 24 h: count and bytes.
 * - Total stored bytes: hard cap below the free tier.
 *
 * The gateway also rate-limits uploads per user and per IP, which bounds how
 * many uploads can race past these checks at the same moment.
 */
@Injectable()
export class UploadQuotaService {
  private readonly logger = new Logger(UploadQuotaService.name);

  constructor(private readonly prisma: PrismaService) {}

  async assertCanUpload(
    user: AuthenticatedUser,
    incomingBytes: number,
  ): Promise<void> {
    const env = getEnv();
    if (!env.MEDIA_UPLOADS_ENABLED) {
      throw this.paused('Photo uploads are paused');
    }

    const since = new Date(Date.now() - DAY_MS);

    if (user.role !== USER_ROLE.ADMIN) {
      const mine = await this.prisma.media.aggregate({
        where: { uploadedBy: user.userId, createdAt: { gte: since } },
        _count: { _all: true },
        _sum: { fileSize: true },
      });
      const count = mine._count._all;
      const bytes = Number(mine._sum.fileSize ?? 0n);
      if (
        count + 1 > env.MEDIA_USER_DAILY_UPLOADS ||
        bytes + incomingBytes > env.MEDIA_USER_DAILY_BYTES
      ) {
        throw new HttpException(
          {
            code: ErrorCode.UPLOAD_QUOTA_EXCEEDED,
            message: 'Daily upload limit reached. Try again tomorrow.',
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    const [today, total] = await Promise.all([
      this.prisma.media.aggregate({
        where: { createdAt: { gte: since } },
        _count: { _all: true },
        _sum: { fileSize: true },
      }),
      this.prisma.media.aggregate({ _sum: { fileSize: true } }),
    ]);

    const todayBytes = Number(today._sum.fileSize ?? 0n);
    if (
      today._count._all + 1 > env.MEDIA_GLOBAL_DAILY_UPLOADS ||
      todayBytes + incomingBytes > env.MEDIA_GLOBAL_DAILY_BYTES
    ) {
      this.logger.warn(
        `Global daily upload budget reached (${today._count._all} files, ${todayBytes} bytes); refusing uploads`,
      );
      throw this.paused('Photo uploads are paused for today');
    }

    const storedBytes = Number(total._sum.fileSize ?? 0n);
    if (storedBytes + incomingBytes > env.MEDIA_STORAGE_CAP_BYTES) {
      this.logger.error(
        `Storage cap reached (${storedBytes} of ${env.MEDIA_STORAGE_CAP_BYTES} bytes); refusing uploads`,
      );
      throw this.paused('Photo storage is full');
    }
  }

  private paused(message: string): HttpException {
    return new ServiceUnavailableException({
      code: ErrorCode.UPLOADS_PAUSED,
      message,
    });
  }
}
