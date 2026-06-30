import { HttpService } from '@nestjs/axios';
import {
  BadRequestException,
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

  async validateAllExist(
    mediaIds: string[],
    requestId?: string,
  ): Promise<Map<string, MediaBatchItem>> {
    if (mediaIds.length === 0) {
      return new Map();
    }
    const unique = [...new Set(mediaIds)];
    const items = await this.fetchBatch(unique, requestId);
    const map = new Map(items.map((item) => [item.mediaId, item]));
    for (const id of unique) {
      if (!map.has(id)) {
        throw new BadRequestException({
          code: ErrorCode.VALIDATION_ERROR,
          message: `mediaId ${id} does not exist`,
          details: [{ field: 'mediaIds', message: 'Media not found' }],
        });
      }
    }
    return map;
  }

  async fetchBatch(
    mediaIds: string[],
    requestId?: string,
  ): Promise<MediaBatchItem[]> {
    if (mediaIds.length === 0) {
      return [];
    }
    try {
      const response = await firstValueFrom(
        this.http.get<MediaBatchResponse>(
          `${this.baseUrl}/internal/v1/media/batch`,
          {
            params: { ids: mediaIds.join(',') },
            headers: this.buildHeaders(requestId),
            timeout: 5000,
          },
        ),
      );
      return response.data.items;
    } catch (error) {
      this.throwServiceUnavailable(error);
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

  private async postLinkUnlink(
    action: 'link' | 'unlink',
    mediaId: string,
    requestId?: string,
  ): Promise<void> {
    try {
      await firstValueFrom(
        this.http.post(
          `${this.baseUrl}/internal/v1/media/${mediaId}/${action}`,
          {},
          {
            headers: this.buildHeaders(requestId),
            timeout: 5000,
          },
        ),
      );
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
