import multipart from '@fastify/multipart';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaClient } from '../src/generated/prisma';
import FormData from 'form-data';
import { resetEnvCache } from '../src/common/config/env.schema';
import {
  IDEMPOTENCY_KEY_HEADER,
  INTERNAL_SERVICE_KEY_HEADER,
  MAX_FILE_SIZE_BYTES,
  MULTIPART_LIMITS,
  USER_ID_HEADER,
  USER_ROLE_HEADER,
} from '../src/common/constants';
import { MediaCleanupService } from '../src/media/media-cleanup.service';
import { setupOpenApi } from '../src/swagger/setup-openapi';

const INTERNAL_KEY = 'test-internal-key';

const USER_A = '550e8400-e29b-41d4-a716-446655440000';
const USER_B = '660e8400-e29b-41d4-a716-446655440001';
const ADMIN = '770e8400-e29b-41d4-a716-446655440002';

const MIN_JPEG = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01,
  0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0xff, 0xdb, 0x00, 0x43, 0x00, 0x08,
  0x06, 0x06, 0x07, 0x06, 0x05, 0x08, 0x07, 0x07, 0x07, 0x09, 0x09, 0x08, 0x0a,
  0x0c, 0x14, 0x0d, 0x0c, 0x0b, 0x0b, 0x0c, 0x19, 0x12, 0x13, 0x0f, 0x14, 0x1d,
  0x1a, 0x1f, 0x1e, 0x1d, 0x1a, 0x1c, 0x1c, 0x20, 0x24, 0x2e, 0x27, 0x20, 0x22,
  0x2c, 0x23, 0x1c, 0x1c, 0x28, 0x37, 0x29, 0x2c, 0x30, 0x31, 0x34, 0x34, 0x34,
  0x1f, 0x27, 0x39, 0x3d, 0x38, 0x32, 0x3c, 0x2e, 0x33, 0x34, 0x32, 0xff, 0xc0,
  0x00, 0x0b, 0x08, 0x00, 0x01, 0x00, 0x01, 0x01, 0x01, 0x11, 0x00, 0xff, 0xc4,
  0x00, 0x1f, 0x00, 0x00, 0x01, 0x05, 0x01, 0x01, 0x01, 0x01, 0x01, 0x01, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06,
  0x07, 0x08, 0x09, 0x0a, 0x0b, 0xff, 0xc4, 0x00, 0xb5, 0x10, 0x00, 0x02, 0x01,
  0x03, 0x03, 0x02, 0x04, 0x03, 0x05, 0x05, 0x04, 0x04, 0x00, 0x00, 0x01, 0x7d,
  0x01, 0x02, 0x03, 0x00, 0x04, 0x11, 0x05, 0x12, 0x21, 0x31, 0x41, 0x06, 0x13,
  0x51, 0x61, 0x07, 0x22, 0x71, 0x14, 0x32, 0x81, 0x91, 0xa1, 0x08, 0x23, 0x42,
  0xb1, 0xc1, 0x15, 0x52, 0xd1, 0xf0, 0x24, 0x33, 0x62, 0x72, 0x82, 0x09, 0x0a,
  0x16, 0x17, 0x18, 0x19, 0x1a, 0x25, 0x26, 0x27, 0x28, 0x29, 0x2a, 0x34, 0x35,
  0x36, 0x37, 0x38, 0x39, 0x3a, 0x43, 0x44, 0x45, 0x46, 0x47, 0x48, 0x49, 0x4a,
  0x53, 0x54, 0x55, 0x56, 0x57, 0x58, 0x59, 0x5a, 0x63, 0x64, 0x65, 0x66, 0x67,
  0x68, 0x69, 0x6a, 0x73, 0x74, 0x75, 0x76, 0x77, 0x78, 0x79, 0x7a, 0x83, 0x84,
  0x85, 0x86, 0x87, 0x88, 0x89, 0x8a, 0x92, 0x93, 0x94, 0x95, 0x96, 0x97, 0x98,
  0x99, 0x9a, 0xa2, 0xa3, 0xa4, 0xa5, 0xa6, 0xa7, 0xa8, 0xa9, 0xaa, 0xb2, 0xb3,
  0xb4, 0xb5, 0xb6, 0xb7, 0xb8, 0xb9, 0xba, 0xc2, 0xc3, 0xc4, 0xc5, 0xc6, 0xc7,
  0xc8, 0xc9, 0xca, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7, 0xd8, 0xd9, 0xda, 0xe1,
  0xe2, 0xe3, 0xe4, 0xe5, 0xe6, 0xe7, 0xe8, 0xe9, 0xea, 0xf1, 0xf2, 0xf3, 0xf4,
  0xf5, 0xf6, 0xf7, 0xf8, 0xf9, 0xfa, 0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00,
  0x00, 0x3f, 0x00, 0x7b, 0x94, 0x11, 0x00, 0x00, 0x00, 0xff, 0xd9,
]);

const MIN_MP4 = Buffer.from([
  0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32, 0x00,
  0x00, 0x00, 0x00, 0x6d, 0x70, 0x34, 0x32, 0x69, 0x73, 0x6f, 0x6d, 0x00, 0x00,
  0x00, 0x08, 0x66, 0x72, 0x65, 0x65,
]);

function authHeaders(
  userId: string,
  role: 'CUSTOMER' | 'ADMIN',
): Record<string, string> {
  return {
    [INTERNAL_SERVICE_KEY_HEADER]: INTERNAL_KEY,
    [USER_ID_HEADER]: userId,
    [USER_ROLE_HEADER]: role,
  };
}

function internalHeaders(): Record<string, string> {
  return {
    [INTERNAL_SERVICE_KEY_HEADER]: INTERNAL_KEY,
  };
}

function buildUploadForm(
  fileBuffer: Buffer,
  filename: string,
  mediaType: string,
): FormData {
  const form = new FormData();
  form.append('file', fileBuffer, { filename, contentType: 'application/octet-stream' });
  form.append('mediaType', mediaType);
  return form;
}

async function uploadMedia(
  app: NestFastifyApplication,
  userId: string,
  role: 'CUSTOMER' | 'ADMIN',
  idempotencyKey: string,
  fileBuffer: Buffer,
  filename: string,
  mediaType: string,
) {
  const form = buildUploadForm(fileBuffer, filename, mediaType);
  return app.inject({
    method: 'POST',
    url: '/v1/media/upload',
    headers: {
      ...authHeaders(userId, role),
      [IDEMPOTENCY_KEY_HEADER]: idempotencyKey,
      ...form.getHeaders(),
    },
    payload: form,
  });
}

describe('Media Service (e2e)', () => {
  let app: NestFastifyApplication;
  let prisma: PrismaClient;
  let cleanup: MediaCleanupService;

  beforeAll(async () => {
    process.env.PORT = '8083';
    process.env.DATABASE_URL =
      process.env.DATABASE_URL ??
      'postgresql://findmypg:local-dev-password@localhost:5434/media';
    process.env.INTERNAL_SERVICE_KEY = INTERNAL_KEY;
    process.env.S3_ENDPOINT = process.env.S3_ENDPOINT ?? 'http://localhost:9000';
    process.env.S3_REGION = 'us-east-1';
    process.env.S3_ACCESS_KEY_ID = process.env.S3_ACCESS_KEY_ID ?? 'findmypg';
    process.env.S3_SECRET_ACCESS_KEY =
      process.env.S3_SECRET_ACCESS_KEY ?? 'local-dev-password';
    process.env.S3_FORCE_PATH_STYLE = 'true';
    process.env.MEDIA_BUCKET = process.env.MEDIA_BUCKET ?? 'findmypg-media';
    process.env.MEDIA_PUBLIC_BASE_URL =
      process.env.MEDIA_PUBLIC_BASE_URL ??
      'http://localhost:9000/findmypg-media';
    process.env.LOG_LEVEL = 'silent';
    process.env.NODE_ENV = 'test';
    resetEnvCache();

    const { AppModule } = await import('../src/app.module');
    const { getEnv } = await import('../src/common/config/env.schema');

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter({ bodyLimit: MAX_FILE_SIZE_BYTES }),
    );
    await app.getHttpAdapter().getInstance().register(multipart, {
      limits: MULTIPART_LIMITS,
    });
    await app.init();
    setupOpenApi(app);
    await app.getHttpAdapter().getInstance().ready();

    cleanup = moduleFixture.get(MediaCleanupService);
    prisma = new PrismaClient({
      datasources: { db: { url: getEnv().DATABASE_URL } },
    });
    await prisma.$connect();
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
  });

  beforeEach(async () => {
    await prisma.mediaIdempotencyKey.deleteMany();
    await prisma.media.deleteMany();
  });

  describe('POST /v1/media/upload', () => {
    it('uploads JPEG with 201 and link_count=0', async () => {
      const response = await uploadMedia(
        app,
        USER_A,
        'CUSTOMER',
        'upload-jpeg-1',
        MIN_JPEG,
        'photo.jpg',
        'IMAGE',
      );

      expect(response.statusCode).toBe(201);
      const body = JSON.parse(response.body);
      expect(body.mediaId).toBeDefined();
      expect(body.mediaType).toBe('IMAGE');
      expect(body.url).toContain('images/');

      const row = await prisma.media.findUnique({
        where: { mediaId: body.mediaId },
      });
      expect(row?.linkCount).toBe(0);
    });

    it('returns 400 when X-Idempotency-Key is missing', async () => {
      const form = buildUploadForm(MIN_JPEG, 'photo.jpg', 'IMAGE');
      const response = await app.inject({
        method: 'POST',
        url: '/v1/media/upload',
        headers: {
          ...authHeaders(USER_A, 'CUSTOMER'),
          ...form.getHeaders(),
        },
        payload: form,
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.code).toBe('VALIDATION_ERROR');
    });

    it('returns identical 201 on same key + same file retry', async () => {
      const key = 'idem-retry-same';
      const first = await uploadMedia(
        app,
        USER_A,
        'CUSTOMER',
        key,
        MIN_JPEG,
        'photo.jpg',
        'IMAGE',
      );
      const second = await uploadMedia(
        app,
        USER_A,
        'CUSTOMER',
        key,
        MIN_JPEG,
        'photo.jpg',
        'IMAGE',
      );

      expect(first.statusCode).toBe(201);
      expect(second.statusCode).toBe(201);
      const firstBody = JSON.parse(first.body);
      const secondBody = JSON.parse(second.body);
      expect(secondBody).toEqual(firstBody);

      const count = await prisma.media.count();
      expect(count).toBe(1);
    });

    it('returns 409 IDEMPOTENCY_KEY_REUSE for same key + different file', async () => {
      const key = 'idem-different-bytes';
      await uploadMedia(
        app,
        USER_A,
        'CUSTOMER',
        key,
        MIN_JPEG,
        'photo.jpg',
        'IMAGE',
      );

      const otherJpeg = Buffer.concat([MIN_JPEG, Buffer.from([0x00])]);
      const response = await uploadMedia(
        app,
        USER_A,
        'CUSTOMER',
        key,
        otherJpeg,
        'other.jpg',
        'IMAGE',
      );

      expect(response.statusCode).toBe(409);
      const body = JSON.parse(response.body);
      expect(body.code).toBe('IDEMPOTENCY_KEY_REUSE');
    });

    it('returns 413 for file larger than 10 MB', async () => {
      const oversized = Buffer.alloc(MAX_FILE_SIZE_BYTES + 1, 0xff);
      oversized[0] = 0xff;
      oversized[1] = 0xd8;
      oversized[2] = 0xff;

      const response = await uploadMedia(
        app,
        USER_A,
        'CUSTOMER',
        'oversized-file',
        oversized,
        'big.jpg',
        'IMAGE',
      );

      expect(response.statusCode).toBe(413);
      const body = JSON.parse(response.body);
      expect(body.code).toBe('PAYLOAD_TOO_LARGE');
    });

    it('returns 415 for invalid MIME type', async () => {
      const gif = Buffer.from('GIF89a', 'ascii');
      const response = await uploadMedia(
        app,
        USER_A,
        'CUSTOMER',
        'invalid-mime',
        gif,
        'anim.gif',
        'IMAGE',
      );

      expect(response.statusCode).toBe(415);
      const body = JSON.parse(response.body);
      expect(body.code).toBe('UNSUPPORTED_MEDIA_TYPE');
    });

    it('rejects VIDEO uploads from customers (403)', async () => {
      const response = await uploadMedia(
        app,
        USER_A,
        'CUSTOMER',
        'mp4-customer',
        MIN_MP4,
        'clip.mp4',
        'VIDEO',
      );

      expect(response.statusCode).toBe(403);
    });

    it('accepts video/mp4 for VIDEO uploads by an admin', async () => {
      const response = await uploadMedia(
        app,
        USER_A,
        'ADMIN',
        'mp4-upload',
        MIN_MP4,
        'clip.mp4',
        'VIDEO',
      );

      expect(response.statusCode).toBe(201);
      const body = JSON.parse(response.body);
      expect(body.mediaType).toBe('VIDEO');
      expect(body.url).toContain('videos/');
    });
  });

  describe('GET /v1/media/:mediaId', () => {
    it('allows owner read and blocks other CUSTOMER (403)', async () => {
      const upload = await uploadMedia(
        app,
        USER_A,
        'CUSTOMER',
        'get-idor',
        MIN_JPEG,
        'photo.jpg',
        'IMAGE',
      );
      const { mediaId } = JSON.parse(upload.body);

      const owner = await app.inject({
        method: 'GET',
        url: `/v1/media/${mediaId}`,
        headers: authHeaders(USER_A, 'CUSTOMER'),
      });
      expect(owner.statusCode).toBe(200);

      const other = await app.inject({
        method: 'GET',
        url: `/v1/media/${mediaId}`,
        headers: authHeaders(USER_B, 'CUSTOMER'),
      });
      expect(other.statusCode).toBe(403);
      expect(JSON.parse(other.body).code).toBe('FORBIDDEN');
    });

    it('allows ADMIN to read any media', async () => {
      const upload = await uploadMedia(
        app,
        USER_A,
        'CUSTOMER',
        'admin-read',
        MIN_JPEG,
        'photo.jpg',
        'IMAGE',
      );
      const { mediaId } = JSON.parse(upload.body);

      const response = await app.inject({
        method: 'GET',
        url: `/v1/media/${mediaId}`,
        headers: authHeaders(ADMIN, 'ADMIN'),
      });
      expect(response.statusCode).toBe(200);
    });
  });

  describe('GET /internal/v1/media/batch', () => {
    it('returns found items and omits unknown IDs', async () => {
      const upload = await uploadMedia(
        app,
        USER_A,
        'CUSTOMER',
        'batch-lookup',
        MIN_JPEG,
        'photo.jpg',
        'IMAGE',
      );
      const { mediaId } = JSON.parse(upload.body);
      const missing = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

      const response = await app.inject({
        method: 'GET',
        url: `/internal/v1/media/batch?ids=${mediaId},${missing}`,
        headers: internalHeaders(),
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.items).toHaveLength(1);
      expect(body.items[0].mediaId).toBe(mediaId);
      expect(body.items[0].mimeType).toBe('image/jpeg');
    });

    it('rejects more than 20 IDs', async () => {
      const ids = Array.from({ length: 21 }, (_, i) =>
        `550e8400-e29b-41d4-a716-${String(i).padStart(12, '0')}`,
      ).join(',');

      const response = await app.inject({
        method: 'GET',
        url: `/internal/v1/media/batch?ids=${ids}`,
        headers: internalHeaders(),
      });

      expect(response.statusCode).toBe(400);
    });

    it('rejects malformed UUIDs', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/internal/v1/media/batch?ids=not-a-uuid',
        headers: internalHeaders(),
      });

      expect(response.statusCode).toBe(400);
    });
  });

  describe('link / unlink', () => {
    it('increments and decrements link_count; unlink floors at 0', async () => {
      const upload = await uploadMedia(
        app,
        USER_A,
        'CUSTOMER',
        'link-unlink',
        MIN_JPEG,
        'photo.jpg',
        'IMAGE',
      );
      const { mediaId } = JSON.parse(upload.body);

      const link = await app.inject({
        method: 'POST',
        url: `/internal/v1/media/${mediaId}/link`,
        headers: internalHeaders(),
      });
      expect(link.statusCode).toBe(200);
      expect(JSON.parse(link.body).linkCount).toBe(1);

      const unlink = await app.inject({
        method: 'POST',
        url: `/internal/v1/media/${mediaId}/unlink`,
        headers: internalHeaders(),
      });
      expect(unlink.statusCode).toBe(200);
      expect(JSON.parse(unlink.body).linkCount).toBe(0);

      const unlinkAgain = await app.inject({
        method: 'POST',
        url: `/internal/v1/media/${mediaId}/unlink`,
        headers: internalHeaders(),
      });
      expect(unlinkAgain.statusCode).toBe(200);
      expect(JSON.parse(unlinkAgain.body).linkCount).toBe(0);
    });
  });

  describe('orphan cleanup', () => {
    it('removes old unlinked media from S3 and DB', async () => {
      const upload = await uploadMedia(
        app,
        USER_A,
        'CUSTOMER',
        'orphan-cleanup',
        MIN_JPEG,
        'photo.jpg',
        'IMAGE',
      );
      const { mediaId } = JSON.parse(upload.body);
      const row = await prisma.media.findUniqueOrThrow({
        where: { mediaId },
      });

      const oldDate = new Date(Date.now() - 25 * 60 * 60 * 1000);
      await prisma.media.update({
        where: { mediaId },
        data: { createdAt: oldDate, linkCount: 0 },
      });

      await cleanup.runCleanup();

      const after = await prisma.media.findUnique({ where: { mediaId } });
      expect(after).toBeNull();

      const health = await app.inject({
        method: 'GET',
        url: '/health/ready',
      });
      expect(health.statusCode).toBe(200);

      void row;
    });
  });

  describe('spending guards', () => {
    function setEnv(values: Record<string, string | undefined>) {
      for (const [key, value] of Object.entries(values)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
      resetEnvCache();
    }

    afterEach(() =>
      setEnv({
        MEDIA_UPLOADS_ENABLED: undefined,
        MEDIA_USER_DAILY_UPLOADS: undefined,
        MEDIA_GLOBAL_DAILY_UPLOADS: undefined,
        MEDIA_STORAGE_CAP_BYTES: undefined,
      }),
    );

    function fakeRows(count: number, opts: { uploadedBy?: string; fileSize?: bigint; createdAt?: Date } = {}) {
      return Array.from({ length: count }, (_, i) => ({
        s3Bucket: 'findmypg-media',
        s3Key: `images/fake-${i}-${Math.random().toString(36).slice(2)}/original.jpg`,
        s3Url: 'http://example.invalid/x.jpg',
        mediaType: 'IMAGE' as const,
        mimeType: 'image/jpeg',
        fileSize: opts.fileSize ?? 1000n,
        uploadedBy: opts.uploadedBy ?? USER_B,
        linkCount: 1,
        ...(opts.createdAt ? { createdAt: opts.createdAt } : {}),
      }));
    }

    it('refuses a customer past their daily upload count (429), not an admin', async () => {
      setEnv({ MEDIA_USER_DAILY_UPLOADS: '2' });
      await prisma.media.createMany({ data: fakeRows(2, { uploadedBy: USER_A }) });

      const blocked = await uploadMedia(app, USER_A, 'CUSTOMER', 'quota-1', MIN_JPEG, 'a.jpg', 'IMAGE');
      expect(blocked.statusCode).toBe(429);
      expect(JSON.parse(blocked.body).code).toBe('UPLOAD_QUOTA_EXCEEDED');

      // Other users are unaffected, and uploads older than 24 h don't count.
      const other = await uploadMedia(app, USER_B, 'CUSTOMER', 'quota-2', MIN_JPEG, 'a.jpg', 'IMAGE');
      expect(other.statusCode).toBe(201);
      await prisma.media.updateMany({
        where: { uploadedBy: USER_A },
        data: { createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000) },
      });
      const nextDay = await uploadMedia(app, USER_A, 'CUSTOMER', 'quota-3', MIN_JPEG, 'a.jpg', 'IMAGE');
      expect(nextDay.statusCode).toBe(201);

      const admin = await uploadMedia(app, ADMIN, 'ADMIN', 'quota-4', MIN_JPEG, 'a.jpg', 'IMAGE');
      expect(admin.statusCode).toBe(201);
    });

    it('pauses all uploads (503) past the global daily count', async () => {
      setEnv({ MEDIA_GLOBAL_DAILY_UPLOADS: '3' });
      await prisma.media.createMany({ data: fakeRows(3) });
      const res = await uploadMedia(app, ADMIN, 'ADMIN', 'global-1', MIN_JPEG, 'a.jpg', 'IMAGE');
      expect(res.statusCode).toBe(503);
      expect(JSON.parse(res.body).code).toBe('UPLOADS_PAUSED');
    });

    it('pauses all uploads (503) once stored files reach the storage cap', async () => {
      setEnv({ MEDIA_STORAGE_CAP_BYTES: '5000' });
      // Old rows still count: storage is everything in the bucket.
      await prisma.media.createMany({
        data: fakeRows(5, { createdAt: new Date(Date.now() - 48 * 3600 * 1000) }),
      });
      const res = await uploadMedia(app, ADMIN, 'ADMIN', 'cap-1', MIN_JPEG, 'a.jpg', 'IMAGE');
      expect(res.statusCode).toBe(503);
      expect(JSON.parse(res.body).message).toBe('Photo storage is full');
    });

    it('refuses every upload when MEDIA_UPLOADS_ENABLED=false', async () => {
      setEnv({ MEDIA_UPLOADS_ENABLED: 'false' });
      const res = await uploadMedia(app, ADMIN, 'ADMIN', 'off-1', MIN_JPEG, 'a.jpg', 'IMAGE');
      expect(res.statusCode).toBe(503);
      expect(await prisma.media.count()).toBe(0);
    });

    it('rejects a request carrying more than one file', async () => {
      const form = buildUploadForm(MIN_JPEG, 'a.jpg', 'IMAGE');
      form.append('file2', MIN_JPEG, { filename: 'b.jpg', contentType: 'image/jpeg' });
      const res = await app.inject({
        method: 'POST',
        url: '/v1/media/upload',
        headers: {
          ...authHeaders(USER_A, 'CUSTOMER'),
          [IDEMPOTENCY_KEY_HEADER]: 'two-files',
          ...form.getHeaders(),
        },
        payload: form,
      });
      expect(res.statusCode).toBe(400);
      expect(await prisma.media.count()).toBe(0);
    });

    it('cleanup removes every old orphan, not just the first page', async () => {
      const old = new Date(Date.now() - 25 * 60 * 60 * 1000);
      await prisma.media.createMany({
        data: fakeRows(1100, { createdAt: old }).map((r) => ({ ...r, linkCount: 0 })),
      });
      await cleanup.runCleanup();
      expect(await prisma.media.count()).toBe(0);
    }, 60_000);
  });

  describe('GET /docs-json', () => {
    it('returns OpenAPI spec with media paths', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/docs-json',
        headers: internalHeaders(),
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.openapi).toMatch(/^3\.1\./);
      expect(body.paths['/v1/media/upload']).toBeDefined();
      expect(body.paths['/internal/v1/media/batch']).toBeUndefined();
    });
  });
});
