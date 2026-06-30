import { createHash } from 'crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { PgIdempotencyStatus, Prisma } from '../generated/prisma';
import { canonicalJson } from '../common/canonical-json';
import { IDEMPOTENCY_KEY_MAX_LENGTH } from '../common/constants';
import { ErrorCode } from '../common/error-codes';
import { PrismaService } from '../prisma/prisma.module';

export interface CachedIdempotentResponse {
  httpStatus: number;
  body: Record<string, unknown>;
}

@Injectable()
export class PgIdempotencyService {
  constructor(private readonly prisma: PrismaService) {}

  static computeFingerprint(body: unknown): string {
    return createHash('sha256').update(canonicalJson(body)).digest('hex');
  }

  validateKey(idempotencyKey: string | undefined): string {
    const key = idempotencyKey?.trim();
    if (!key || key.length === 0 || key.length > IDEMPOTENCY_KEY_MAX_LENGTH) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'X-Idempotency-Key is required (1–128 characters)',
        details: [{ field: 'X-Idempotency-Key', message: 'Required' }],
      });
    }
    return key;
  }

  async begin(
    userId: string,
    idempotencyKey: string,
    fingerprint: string,
  ): Promise<CachedIdempotentResponse | null> {
    const existing = await this.prisma.pgIdempotencyKey.findUnique({
      where: { userId_idempotencyKey: { userId, idempotencyKey } },
    });

    if (existing) {
      if (existing.requestFingerprint !== fingerprint) {
        throw new ConflictException({
          code: ErrorCode.IDEMPOTENCY_KEY_REUSE,
          message: 'Idempotency key reused with a different payload',
        });
      }
      if (existing.status === PgIdempotencyStatus.COMPLETED) {
        return {
          httpStatus: existing.httpStatus ?? 201,
          body: (existing.responseBody as Record<string, unknown>) ?? {},
        };
      }
      if (existing.status === PgIdempotencyStatus.PROCESSING) {
        throw new ConflictException({
          code: ErrorCode.IDEMPOTENCY_IN_PROGRESS,
          message: 'Request with this idempotency key is still processing',
        });
      }
    }

    try {
      await this.prisma.pgIdempotencyKey.create({
        data: {
          userId,
          idempotencyKey,
          requestFingerprint: fingerprint,
          status: PgIdempotencyStatus.PROCESSING,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException({
          code: ErrorCode.IDEMPOTENCY_IN_PROGRESS,
          message: 'Request with this idempotency key is still processing',
        });
      }
      throw error;
    }

    return null;
  }

  async complete(
    userId: string,
    idempotencyKey: string,
    pgId: string,
    httpStatus: number,
    responseBody: Record<string, unknown>,
  ): Promise<void> {
    await this.prisma.pgIdempotencyKey.update({
      where: { userId_idempotencyKey: { userId, idempotencyKey } },
      data: {
        status: PgIdempotencyStatus.COMPLETED,
        pgId,
        httpStatus,
        responseBody: responseBody as Prisma.InputJsonValue,
        completedAt: new Date(),
      },
    });
  }

  async fail(userId: string, idempotencyKey: string): Promise<void> {
    await this.prisma.pgIdempotencyKey.deleteMany({
      where: { userId, idempotencyKey },
    });
  }

  async purgeOlderThanHours(hours: number): Promise<number> {
    const cutoff = new Date(Date.now() - hours * 60 * 60 * 1000);
    const result = await this.prisma.pgIdempotencyKey.deleteMany({
      where: { createdAt: { lt: cutoff } },
    });
    return result.count;
  }
}
