import {
  DeleteObjectCommand,
  HeadBucketCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { Injectable, Logger } from '@nestjs/common';
import { getEnv } from '../common/config/env.schema';
import { s3UploadDuration } from '../common/metrics.interceptor';
import type { MediaTypeValue } from '../common/constants';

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
      const upload = new Upload({
        client: this.client,
        params: {
          Bucket: this.bucket,
          Key: key,
          Body: body,
          ContentType: contentType,
        },
      });
      await upload.done();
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

  async pingBucket(): Promise<void> {
    await this.client.send(
      new HeadBucketCommand({
        Bucket: this.bucket,
      }),
    );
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
