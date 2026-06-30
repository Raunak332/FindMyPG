import { HttpService } from '@nestjs/axios';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { AxiosError } from 'axios';
import { firstValueFrom } from 'rxjs';
import { getEnv } from '../common/config/env.schema';
import { ErrorCode } from '../common/error-codes';
import {
  INTERNAL_SERVICE_KEY_HEADER,
  REQUEST_ID_HEADER,
} from '../common/constants';

export interface MediaBatchItem {
  mediaId: string;
  mediaType: string;
  url: string;
  mimeType: string;
  fileSize: number;
  uploadedBy: string;
  createdAt: string;
}

interface MediaBatchResponse {
  items: MediaBatchItem[];
}

interface MediaLinkResponse {
  mediaId: string;
  linkCount: number;
}

@Injectable()
export class MediaClient {
  private readonly logger = new Logger(MediaClient.name);
  private readonly baseUrl: string;
  private readonly internalKey: string;

  constructor(private readonly http: HttpService) {
    const env = getEnv();
    this.baseUrl = env.MEDIA_SERVICE_URL.replace(/\/$/, '');
    this.internalKey = env.INTERNAL_SERVICE_KEY;
  }

  async validateOwnership(
    mediaId: string,
    userId: string,
    requestId?: string,
  ): Promise<MediaBatchItem> {
    const item = await this.fetchBatchItem(mediaId, requestId);
    if (!item) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'profilePhotoMediaId does not exist',
        details: [
          { field: 'profilePhotoMediaId', message: 'Media not found' },
        ],
      });
    }
    if (item.uploadedBy !== userId) {
      throw new ForbiddenException({
        code: ErrorCode.FORBIDDEN,
        message: 'Media does not belong to the requesting user',
      });
    }
    return item;
  }

  async resolveUrl(
    mediaId: string | null | undefined,
    requestId?: string,
  ): Promise<string | undefined> {
    if (!mediaId) {
      return undefined;
    }
    try {
      const item = await this.fetchBatchItem(mediaId, requestId);
      if (!item) {
        this.logger.warn(
          `profilePhotoMediaId ${mediaId} missing from media batch response`,
        );
        return undefined;
      }
      return item.url;
    } catch (error) {
      this.logger.warn(
        `Failed to resolve media URL for ${mediaId}: ${error instanceof Error ? error.message : String(error)}`,
      );
      return undefined;
    }
  }

  async link(mediaId: string, requestId?: string): Promise<void> {
    await this.postLinkUnlink('link', mediaId, requestId);
  }

  async unlink(mediaId: string, requestId?: string): Promise<void> {
    try {
      await this.postLinkUnlink('unlink', mediaId, requestId);
    } catch (error) {
      this.logger.error(
        `Failed to unlink mediaId ${mediaId}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private async fetchBatchItem(
    mediaId: string,
    requestId?: string,
  ): Promise<MediaBatchItem | undefined> {
    try {
      const response = await firstValueFrom(
        this.http.get<MediaBatchResponse>(
          `${this.baseUrl}/internal/v1/media/batch`,
          {
            params: { ids: mediaId },
            headers: this.buildHeaders(requestId),
            timeout: 5000,
          },
        ),
      );
      return response.data.items.find((item) => item.mediaId === mediaId);
    } catch (error) {
      this.throwServiceUnavailable(error);
    }
  }

  private async postLinkUnlink(
    action: 'link' | 'unlink',
    mediaId: string,
    requestId?: string,
  ): Promise<MediaLinkResponse> {
    try {
      const response = await firstValueFrom(
        this.http.post<MediaLinkResponse>(
          `${this.baseUrl}/internal/v1/media/${mediaId}/${action}`,
          {},
          {
            headers: this.buildHeaders(requestId),
            timeout: 5000,
          },
        ),
      );
      return response.data;
    } catch (error) {
      this.throwServiceUnavailable(error);
    }
  }

  private buildHeaders(requestId?: string): Record<string, string> {
    const headers: Record<string, string> = {
      [INTERNAL_SERVICE_KEY_HEADER]: this.internalKey,
    };
    if (requestId) {
      headers[REQUEST_ID_HEADER] = requestId;
    }
    return headers;
  }

  private throwServiceUnavailable(error: unknown): never {
    const message =
      error instanceof AxiosError
        ? error.message
        : error instanceof Error
          ? error.message
          : 'Media service unavailable';
    throw new ServiceUnavailableException({
      code: ErrorCode.SERVICE_UNAVAILABLE,
      message,
    });
  }
}
