import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { Media, MediaType } from '../generated/prisma';
import FileType from 'file-type';
import type { FastifyRequest } from 'fastify';
import type { AuthenticatedUser } from '../common/auth/current-user.decorator';
import { assertOwnerOrAdmin } from '../common/auth/roles.guard';
import {
  EXT_BY_MIME,
  MAX_BATCH_IDS,
  MAX_FILE_SIZE_BYTES,
  MEDIA_TYPE,
  MIME_BY_MEDIA_TYPE,
  S3_PREFIX_BY_MEDIA_TYPE,
  type MediaTypeValue,
} from '../common/constants';
import { ErrorCode } from '../common/error-codes';
import { IDEMPOTENCY_KEY_HEADER, USER_ROLE } from '../common/constants';
import { parseUuidList } from '../common/uuid.pipe';
import { PrismaService } from '../prisma/prisma.module';
import { S3Service } from '../storage/s3.service';
import { IdempotencyService } from './idempotency.service';
import { stripImageMetadata } from './strip-metadata';
import { UploadQuotaService } from './upload-quota.service';

/** @fastify/multipart errors for requests with extra files or fields. */
const MULTIPART_LIMIT_CODES = new Set([
  'FST_FILES_LIMIT',
  'FST_PARTS_LIMIT',
  'FST_FIELDS_LIMIT',
]);

export interface MediaItemResponse {
  mediaId: string;
  mediaType: string;
  url: string;
  mimeType: string;
  fileSize: number;
  uploadedBy: string;
  createdAt: string;
}

export interface UploadResponse {
  mediaId: string;
  mediaType: string;
  url: string;
}

@Injectable()
export class MediaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly s3: S3Service,
    private readonly idempotency: IdempotencyService,
    private readonly quota: UploadQuotaService,
  ) {}

  async uploadFromRequest(
    request: FastifyRequest,
    user: AuthenticatedUser,
  ): Promise<UploadResponse> {
    const idempotencyKey = this.idempotency.validateKey(
      this.headerValue(request.headers[IDEMPOTENCY_KEY_HEADER]),
    );

    const { fileBuffer, mediaTypeField } = await this.parseMultipart(request);

    if (fileBuffer.length > MAX_FILE_SIZE_BYTES) {
      throw new PayloadTooLargeException({
        code: ErrorCode.PAYLOAD_TOO_LARGE,
        message: 'File exceeds 10 MB limit',
      });
    }

    const mediaType = this.parseMediaTypeField(mediaTypeField);
    // Customers and owners only ever upload photos. Videos and PDFs in a
    // public bucket would let anyone host arbitrary files on our domain.
    if (mediaType !== MEDIA_TYPE.IMAGE && user.role !== USER_ROLE.ADMIN) {
      throw new ForbiddenException({
        code: ErrorCode.FORBIDDEN,
        message: 'Only images can be uploaded',
      });
    }
    const fingerprint = IdempotencyService.computeUploadFingerprint(
      mediaType,
      fileBuffer,
    );

    const cached = await this.idempotency.begin(
      user.userId,
      idempotencyKey,
      fingerprint,
    );
    if (cached) {
      return cached.body as unknown as UploadResponse;
    }

    try {
      await this.quota.assertCanUpload(user, fileBuffer.length);
      const detectedMime = await this.detectMime(fileBuffer);
      this.assertMimeMatchesMediaType(mediaType, detectedMime);

      const mediaId = this.idempotency.generateMediaId();
      const ext = EXT_BY_MIME[detectedMime] ?? 'bin';
      const s3Key = `${S3_PREFIX_BY_MEDIA_TYPE[mediaType]}/${mediaId}/original.${ext}`;

      // Drop EXIF GPS location, camera details and other metadata.
      const stored =
        mediaType === MEDIA_TYPE.IMAGE
          ? stripImageMetadata(fileBuffer, detectedMime)
          : fileBuffer;
      await this.s3.uploadObject(s3Key, stored, detectedMime, mediaType);

      const s3Url = this.s3.buildPublicUrl(s3Key);
      const bucket = this.s3.getBucket();

      await this.prisma.media
        .create({
          data: {
            mediaId,
            s3Bucket: bucket,
            s3Key,
            s3Url,
            mediaType: mediaType as MediaType,
            mimeType: detectedMime,
            fileSize: BigInt(stored.length),
            uploadedBy: user.userId,
            linkCount: 0,
          },
        })
        .catch(async (error: unknown) => {
          // No row means the nightly cleanup would never find this object:
          // remove it now so it cannot sit in the bucket forever.
          await this.s3
            .deleteObject(s3Key)
            .catch((deleteError: unknown) =>
              this.s3.logDeleteError(s3Key, deleteError),
            );
          throw error;
        });

      const response: UploadResponse = {
        mediaId,
        mediaType,
        url: s3Url,
      };

      await this.idempotency.complete(
        user.userId,
        idempotencyKey,
        mediaId,
        201,
        response as unknown as Record<string, unknown>,
      );

      return response;
    } catch (error) {
      await this.idempotency.fail(user.userId, idempotencyKey);
      throw error;
    }
  }

  async getById(
    mediaId: string,
    user: AuthenticatedUser,
  ): Promise<MediaItemResponse> {
    const media = await this.findMediaOrThrow(mediaId);
    assertOwnerOrAdmin(media.uploadedBy, user);
    return this.toItemResponse(media);
  }

  async batchLookup(idsParam: string): Promise<{ items: MediaItemResponse[] }> {
    const ids = parseUuidList(idsParam);
    if (ids.length > MAX_BATCH_IDS) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: `Maximum ${MAX_BATCH_IDS} IDs per batch request`,
      });
    }

    const rows = await this.prisma.media.findMany({
      where: { mediaId: { in: ids } },
    });

    return {
      items: rows.map((row) => this.toItemResponse(row)),
    };
  }

  async link(mediaId: string): Promise<{ mediaId: string; linkCount: number }> {
    await this.findMediaOrThrow(mediaId);
    const updated = await this.prisma.media.update({
      where: { mediaId },
      data: { linkCount: { increment: 1 } },
    });
    return { mediaId, linkCount: updated.linkCount };
  }

  async unlink(
    mediaId: string,
  ): Promise<{ mediaId: string; linkCount: number }> {
    await this.findMediaOrThrow(mediaId);
    const current = await this.prisma.media.findUniqueOrThrow({
      where: { mediaId },
    });
    const next = Math.max(current.linkCount - 1, 0);
    const updated = await this.prisma.media.update({
      where: { mediaId },
      data: { linkCount: next },
    });
    return { mediaId, linkCount: updated.linkCount };
  }

  async findOrphansOlderThanHours(
    hours: number,
    batchSize: number,
    offset: number,
  ): Promise<Media[]> {
    const cutoff = new Date(Date.now() - hours * 60 * 60 * 1000);
    return this.prisma.media.findMany({
      where: {
        linkCount: 0,
        createdAt: { lt: cutoff },
      },
      orderBy: { createdAt: 'asc' },
      take: batchSize,
      skip: offset,
    });
  }

  async deleteMediaRow(media: Media): Promise<void> {
    try {
      await this.s3.deleteObject(media.s3Key);
    } catch (error) {
      this.s3.logDeleteError(media.s3Key, error);
      throw error;
    }
    await this.prisma.media.delete({ where: { mediaId: media.mediaId } });
  }

  async purgeOldIdempotencyKeys(hours: number): Promise<number> {
    const cutoff = new Date(Date.now() - hours * 60 * 60 * 1000);
    const result = await this.prisma.mediaIdempotencyKey.deleteMany({
      where: { createdAt: { lt: cutoff } },
    });
    return result.count;
  }

  private async findMediaOrThrow(mediaId: string): Promise<Media> {
    const media = await this.prisma.media.findUnique({ where: { mediaId } });
    if (!media) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'Media not found',
      });
    }
    return media;
  }

  private toItemResponse(media: Media): MediaItemResponse {
    return {
      mediaId: media.mediaId,
      mediaType: media.mediaType,
      url: media.s3Url,
      mimeType: media.mimeType,
      fileSize: Number(media.fileSize),
      uploadedBy: media.uploadedBy,
      createdAt: media.createdAt.toISOString(),
    };
  }

  private headerValue(
    value: string | string[] | undefined,
  ): string | undefined {
    if (Array.isArray(value)) {
      return value[0];
    }
    return value;
  }

  private async parseMultipart(
    request: FastifyRequest,
  ): Promise<{ fileBuffer: Buffer; mediaTypeField: string }> {
    let fileBuffer: Buffer | undefined;
    let mediaTypeField: string | undefined;

    try {
      const parts = request.parts();
      for await (const part of parts) {
        if (part.type === 'file' && part.fieldname === 'file') {
          try {
            fileBuffer = await part.toBuffer();
          } catch (error) {
            const message =
              error instanceof Error ? error.message : String(error);
            if (message.toLowerCase().includes('file too large')) {
              throw new PayloadTooLargeException({
                code: ErrorCode.PAYLOAD_TOO_LARGE,
                message: 'File exceeds 10 MB limit',
              });
            }
            throw error;
          }
        } else if (part.type === 'field' && part.fieldname === 'mediaType') {
          mediaTypeField = String(part.value);
        }
      }
    } catch (error) {
      const code = (error as { code?: string } | null)?.code;
      if (code && MULTIPART_LIMIT_CODES.has(code)) {
        throw new BadRequestException({
          code: ErrorCode.VALIDATION_ERROR,
          message: 'Send exactly one file and the mediaType field',
        });
      }
      throw error;
    }

    if (!fileBuffer || fileBuffer.length === 0) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'file is required',
        details: [{ field: 'file', message: 'Required' }],
      });
    }

    if (!mediaTypeField) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'mediaType is required',
        details: [{ field: 'mediaType', message: 'Required' }],
      });
    }

    return { fileBuffer, mediaTypeField };
  }

  private parseMediaTypeField(value: string): MediaTypeValue {
    const upper = value.trim().toUpperCase();
    if (
      upper !== MEDIA_TYPE.IMAGE &&
      upper !== MEDIA_TYPE.VIDEO &&
      upper !== MEDIA_TYPE.DOCUMENT
    ) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'mediaType must be IMAGE, VIDEO, or DOCUMENT',
      });
    }
    return upper as MediaTypeValue;
  }

  private async detectMime(fileBuffer: Buffer): Promise<string> {
    const detected = await FileType.fromBuffer(fileBuffer);
    if (!detected?.mime) {
      throw new UnsupportedMediaTypeException({
        code: ErrorCode.UNSUPPORTED_MEDIA_TYPE,
        message: 'Could not detect file MIME type',
      });
    }
    return detected.mime;
  }

  private assertMimeMatchesMediaType(
    mediaType: MediaTypeValue,
    mime: string,
  ): void {
    const allowed = MIME_BY_MEDIA_TYPE[mediaType];
    if (!allowed.includes(mime)) {
      throw new UnsupportedMediaTypeException({
        code: ErrorCode.UNSUPPORTED_MEDIA_TYPE,
        message: `MIME ${mime} is not allowed for mediaType ${mediaType}`,
      });
    }
  }
}
