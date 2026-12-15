import {
  DeleteObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { Injectable, Logger } from '@nestjs/common';
import { getEnv } from '../common/config/env.schema';
import { s3UploadDuration } from '../common/metrics.interceptor';
import { MEDIA_CACHE_CONTROL, type MediaTypeValue } from '../common/constants';

/** Readiness probes run every few seconds; R2 bills each HeadBucket call. */
const BUCKET_PING_CACHE_MS = 10 * 60 * 1000;

@Injectable()
export class S3Service {
  private readonly logger = new Logger(S3Service.name);
  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly publicBaseUrl: string;

  constructor() {
    const env = getEnv();
    this.bucket = env.MEDIA_BUCKET;
    this.publicBaseUrl = env.MEDIA_PUBLIC_BASE_URL.replace(/\/$/, '');
    this.client = new S3Client({
      endpoint: env.S3_ENDPOINT,
      region: env.S3_REGION,
      credentials: {
        accessKeyId: env.S3_ACCESS_KEY_ID,
        secretAccessKey: env.S3_SECRET_ACCESS_KEY,
      },
      forcePathStyle: env.S3_FORCE_PATH_STYLE,
    });
  }

  buildPublicUrl(s3Key: string): string {
    return `${this.publicBaseUrl}/${s3Key}`;
  }

  async uploadObject(
    key: string,
    body: Buffer,
    contentType: string,
    mediaType: MediaTypeValue,
  ): Promise<void> {
    const end = s3UploadDuration.startTimer({ media_type: mediaType });
    try {
      // One PutObject is one Class A operation. (lib-storage's Upload splits
      // files over 5 MB into a multipart upload: 4+ operations per photo.)
      // Keys are never reused, so browsers and Cloudflare may cache forever,
      // which keeps repeat views from becoming billable reads.
      await this.client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Body: body,
          ContentType: contentType,
          ContentLength: body.length,
          CacheControl: MEDIA_CACHE_CONTROL,
        }),
      );
    } finally {
      end();
    }
  }

  async deleteObject(key: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }),
    );
  }

  private lastBucketPingOk = 0;

  async pingBucket(): Promise<void> {
    if (Date.now() - this.lastBucketPingOk < BUCKET_PING_CACHE_MS) {
      return;
    }
    await this.client.send(
      new HeadBucketCommand({
        Bucket: this.bucket,
      }),
    );
    this.lastBucketPingOk = Date.now();
  }

  getBucket(): string {
    return this.bucket;
  }

  logDeleteError(key: string, error: unknown): void {
    this.logger.error(
      `S3 delete failed for ${key}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}
