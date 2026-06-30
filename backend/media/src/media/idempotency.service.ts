import { createHash, randomUUID } from 'crypto';
import {
  ConflictException,
  Injectable,
  BadRequestException,
} from '@nestjs/common';
import { IdempotencyStatus, Prisma } from '../generated/prisma';
import { ErrorCode } from '../common/error-codes';
import { IDEMPOTENCY_KEY_MAX_LENGTH } from '../common/constants';
import { PrismaService } from '../prisma/prisma.module';

export interface CachedIdempotentResponse {
  httpStatus: number;
  body: Record<string, unknown>;
}

@Injectable()
export class IdempotencyService {
  constructor(private readonly prisma: PrismaService) {}

  static computeUploadFingerprint(
    mediaType: string,
    fileBytes: Buffer,
  ): string {
    return createHash('sha256')
      .update(mediaType)
      .update('\0')
      .update(fileBytes)
      .digest('hex');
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
    const existing = await this.prisma.mediaIdempotencyKey.findUnique({
      where: {
        userId_idempotencyKey: { userId, idempotencyKey },
      },
    });

    if (existing) {
      if (existing.requestFingerprint !== fingerprint) {
        throw new ConflictException({
          code: ErrorCode.IDEMPOTENCY_KEY_REUSE,
          message: 'Idempotency key reused with a different payload',
        });
      }

      if (existing.status === IdempotencyStatus.COMPLETED) {
        return {
          httpStatus: existing.httpStatus ?? 201,
          body: (existing.responseBody as Record<string, unknown>) ?? {},
        };
      }

      if (existing.status === IdempotencyStatus.PROCESSING) {
        throw new ConflictException({
          code: ErrorCode.IDEMPOTENCY_IN_PROGRESS,
          message: 'Request with this idempotency key is still processing',
        });
      }
    }

    try {
      await this.prisma.mediaIdempotencyKey.create({
        data: {
          userId,
          idempotencyKey,
          requestFingerprint: fingerprint,
          status: IdempotencyStatus.PROCESSING,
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
    mediaId: string,
    httpStatus: number,
    responseBody: Record<string, unknown>,
  ): Promise<void> {
    await this.prisma.mediaIdempotencyKey.update({
      where: {
        userId_idempotencyKey: { userId, idempotencyKey },
      },
      data: {
        status: IdempotencyStatus.COMPLETED,
        mediaId,
        httpStatus,
        responseBody: responseBody as Prisma.InputJsonValue,
        completedAt: new Date(),
      },
    });
  }

  async fail(userId: string, idempotencyKey: string): Promise<void> {
    await this.prisma.mediaIdempotencyKey.deleteMany({
      where: { userId, idempotencyKey },
    });
  }

  generateMediaId(): string {
    return randomUUID();
  }
}
