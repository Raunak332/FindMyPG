import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaClient } from '../src/generated/prisma';
import nock from 'nock';
import Redis from 'ioredis';
import { resetEnvCache } from '../src/common/config/env.schema';
import {
  IDEMPOTENCY_KEY_HEADER,
  INTERNAL_SERVICE_KEY_HEADER,
  USER_ID_HEADER,
  USER_ROLE_HEADER,
} from '../src/common/constants';
import { PgCleanupService } from '../src/pg/pg-cleanup.service';
import { setupOpenApi } from '../src/swagger/setup-openapi';

const INTERNAL_KEY = 'test-internal-key';
const MEDIA_BASE = 'http://localhost:8083';

const USER_A = '550e8400-e29b-41d4-a716-446655440000';
const ADMIN = '770e8400-e29b-41d4-a716-446655440002';
const MEDIA_ID = '880e8400-e29b-41d4-a716-446655440003';
const MEDIA_ID_2 = '990e8400-e29b-41d4-a716-446655440004';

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

function createPgBody(overrides: Record<string, unknown> = {}) {
  return {
    pgName: 'Sunrise PG for Men',
    pgDescription: 'Furnished PG',
    address: '12, 4th Cross, Koramangala',
    cityId: 1,
    contactName: 'Ramesh Kumar',
    contactPhone: '9876543210',
    amenityIds: [1, 2],
    rooms: [
      {
        roomType: 'SINGLE',
        totalRooms: 5,
        availableRooms: 2,
        monthlyRent: 12000,
      },
      {
        roomType: 'DOUBLE',
        totalRooms: 10,
        availableRooms: 3,
        monthlyRent: 8000,
      },
    ],
    ...overrides,
  };
}

function mockMediaBatch(
  items: Array<{ mediaId: string; url?: string }>,
  times = 1,
): void {
  nock(MEDIA_BASE)
    .get('/internal/v1/media/batch')
    .query(true)
    .times(times)
    .reply(200, {
      items: items.map((item) => ({
        mediaId: item.mediaId,
        mediaType: 'IMAGE',
        url: item.url ?? `https://cdn.example.com/${item.mediaId}.jpg`,
        mimeType: 'image/jpeg',
        fileSize: 1024,
        uploadedBy: ADMIN,
        createdAt: '2026-06-22T10:00:00Z',
      })),
    });
}

function mockMediaLink(mediaId: string): void {
  nock(MEDIA_BASE)
    .post(`/internal/v1/media/${mediaId}/link`)
    .reply(200, { mediaId, linkCount: 1 });
}

function mockMediaUnlink(mediaId: string): void {
  nock(MEDIA_BASE)
    .post(`/internal/v1/media/${mediaId}/unlink`)
    .reply(200, { mediaId, linkCount: 0 });
}

describe('PG Service (e2e)', () => {
  let app: NestFastifyApplication;
  let prisma: PrismaClient;
  let redis: Redis;

  beforeAll(async () => {
    process.env.PORT = '8084';
    process.env.DATABASE_URL =
      process.env.DATABASE_URL ??
      'postgresql://findmypg:local-dev-password@localhost:5435/pg';
    process.env.INTERNAL_SERVICE_KEY = INTERNAL_KEY;
    process.env.MEDIA_SERVICE_URL = MEDIA_BASE;
    process.env.REDIS_URL = process.env.REDIS_URL ?? 'redis://localhost:6379';
    process.env.SEARCH_CACHE_TTL_SEC = '300';
    process.env.LOG_LEVEL = 'silent';
    process.env.NODE_ENV = 'test';
    resetEnvCache();

    const { AppModule } = await import('../src/app.module');
    const { getEnv } = await import('../src/common/config/env.schema');

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
    );
    await app.init();
    setupOpenApi(app);
    await app.getHttpAdapter().getInstance().ready();

    prisma = new PrismaClient({
      datasources: { db: { url: getEnv().DATABASE_URL } },
    });
    await prisma.$connect();

    redis = new Redis(getEnv().REDIS_URL);
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await redis.quit();
    await app.close();
    nock.cleanAll();
    nock.restore();
  });

  beforeEach(async () => {
    nock.cleanAll();
    await redis.flushdb();
    await prisma.pgIdempotencyKey.deleteMany();
    await prisma.pgMedia.deleteMany();
    await prisma.pgAmenity.deleteMany();
    await prisma.pgRoom.deleteMany();
    await prisma.pg.deleteMany();
  });

  describe('GET /v1/cities and /v1/amenities', () => {
    it('returns seeded reference data ordered by sort_order', async () => {
      const cities = await app.inject({
        method: 'GET',
        url: '/v1/cities',
        headers: authHeaders(USER_A, 'CUSTOMER'),
      });
      expect(cities.statusCode).toBe(200);
      const cityBody = JSON.parse(cities.body);
      expect(cityBody.content[0].name).toBe('Bangalore');
      expect(cityBody.content).toHaveLength(6);

      const amenities = await app.inject({
        method: 'GET',
        url: '/v1/amenities',
        headers: authHeaders(USER_A, 'CUSTOMER'),
      });
      expect(amenities.statusCode).toBe(200);
      const amenityBody = JSON.parse(amenities.body);
      expect(amenityBody.content[0].name).toBe('WiFi');
      expect(amenityBody.content).toHaveLength(10);
    });
  });

  describe('POST /v1/admin/pg', () => {
    it('creates PG with 201', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/v1/admin/pg',
        headers: {
          ...authHeaders(ADMIN, 'ADMIN'),
          [IDEMPOTENCY_KEY_HEADER]: 'create-pg-1',
        },
        payload: createPgBody(),
      });
      expect(response.statusCode).toBe(201);
      const body = JSON.parse(response.body);
      expect(body.pgName).toBe('Sunrise PG for Men');
      expect(body.contactPhone).toBe('+919876543210');
      expect(body.rooms).toHaveLength(2);
    });

    it('requires X-Idempotency-Key', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/v1/admin/pg',
        headers: authHeaders(ADMIN, 'ADMIN'),
        payload: createPgBody(),
      });
      expect(response.statusCode).toBe(400);
    });

    it('returns identical 201 on idempotent retry', async () => {
      const headers = {
        ...authHeaders(ADMIN, 'ADMIN'),
        [IDEMPOTENCY_KEY_HEADER]: 'idem-same-body',
      };
      const first = await app.inject({
        method: 'POST',
        url: '/v1/admin/pg',
        headers,
        payload: createPgBody(),
      });
      const second = await app.inject({
        method: 'POST',
        url: '/v1/admin/pg',
        headers,
        payload: createPgBody(),
      });
      expect(first.statusCode).toBe(201);
      expect(second.statusCode).toBe(201);
      expect(JSON.parse(second.body)).toEqual(JSON.parse(first.body));
      expect(await prisma.pg.count()).toBe(1);
    });

    it('returns 409 IDEMPOTENCY_KEY_REUSE for same key different body', async () => {
      const headers = {
        ...authHeaders(ADMIN, 'ADMIN'),
        [IDEMPOTENCY_KEY_HEADER]: 'idem-diff-body',
      };
      await app.inject({
        method: 'POST',
        url: '/v1/admin/pg',
        headers,
        payload: createPgBody(),
      });
      const response = await app.inject({
        method: 'POST',
        url: '/v1/admin/pg',
        headers,
        payload: createPgBody({ pgName: 'Different Name' }),
      });
      expect(response.statusCode).toBe(409);
      expect(JSON.parse(response.body).code).toBe('IDEMPOTENCY_KEY_REUSE');
    });

    it('rejects unknown cityId with 400', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/v1/admin/pg',
        headers: {
          ...authHeaders(ADMIN, 'ADMIN'),
          [IDEMPOTENCY_KEY_HEADER]: 'bad-city',
        },
        payload: createPgBody({ cityId: 99 }),
      });
      expect(response.statusCode).toBe(400);
    });

    it('links media before insert when mediaIds provided', async () => {
      mockMediaBatch([{ mediaId: MEDIA_ID }]);
      mockMediaLink(MEDIA_ID);
      mockMediaBatch([{ mediaId: MEDIA_ID }]);

      const response = await app.inject({
        method: 'POST',
        url: '/v1/admin/pg',
        headers: {
          ...authHeaders(ADMIN, 'ADMIN'),
          [IDEMPOTENCY_KEY_HEADER]: 'with-media',
        },
        payload: createPgBody({ mediaIds: [MEDIA_ID] }),
      });
      expect(response.statusCode).toBe(201);
      expect(JSON.parse(response.body).images).toHaveLength(1);
    });

    it('returns 403 for CUSTOMER', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/v1/admin/pg',
        headers: {
          ...authHeaders(USER_A, 'CUSTOMER'),
          [IDEMPOTENCY_KEY_HEADER]: 'customer-denied',
        },
        payload: createPgBody(),
      });
      expect(response.statusCode).toBe(403);
    });
  });

  describe('GET /v1/pgs and /v1/pgs/search', () => {
    async function seedPg(overrides: Record<string, unknown> = {}) {
      const create = await app.inject({
        method: 'POST',
        url: '/v1/admin/pg',
        headers: {
          ...authHeaders(ADMIN, 'ADMIN'),
          [IDEMPOTENCY_KEY_HEADER]: `seed-${Math.random()}`,
        },
        payload: createPgBody(overrides),
      });
      return JSON.parse(create.body).pgId as string;
    }

    it('rejects size=21 with 400', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/v1/pgs?size=21',
        headers: authHeaders(USER_A, 'CUSTOMER'),
      });
      expect(response.statusCode).toBe(400);
    });

    it('rejects invalid sort with 400', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/v1/pgs?sort=invalid,desc',
        headers: authHeaders(USER_A, 'CUSTOMER'),
      });
      expect(response.statusCode).toBe(400);
    });

    it('returns empty page when page is past end', async () => {
      await seedPg();
      const response = await app.inject({
        method: 'GET',
        url: '/v1/pgs?page=99&size=20',
        headers: authHeaders(USER_A, 'CUSTOMER'),
      });
      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.content).toHaveLength(0);
    });

    it('search rejects minRent > maxRent', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/v1/pgs/search?minRent=15000&maxRent=8000',
        headers: authHeaders(USER_A, 'CUSTOMER'),
      });
      expect(response.statusCode).toBe(400);
    });

    it('filters by availability FULL at PG level', async () => {
      await seedPg({
        rooms: [
          {
            roomType: 'SINGLE',
            totalRooms: 5,
            availableRooms: 0,
            monthlyRent: 12000,
          },
          {
            roomType: 'DOUBLE',
            totalRooms: 10,
            availableRooms: 3,
            monthlyRent: 8000,
          },
        ],
      });
      await seedPg({
        rooms: [
          {
            roomType: 'SINGLE',
            totalRooms: 5,
            availableRooms: 0,
            monthlyRent: 12000,
          },
          {
            roomType: 'DOUBLE',
            totalRooms: 10,
            availableRooms: 0,
            monthlyRent: 8000,
          },
        ],
      });

      const response = await app.inject({
        method: 'GET',
        url: '/v1/pgs/search?availability=FULL',
        headers: authHeaders(USER_A, 'CUSTOMER'),
      });
      expect(response.statusCode).toBe(200);
      expect(JSON.parse(response.body).totalElements).toBe(1);
    });

    it('resolves thumbnails via one media batch call', async () => {
      mockMediaLink(MEDIA_ID);
      mockMediaBatch([{ mediaId: MEDIA_ID }], 2);

      await app.inject({
        method: 'POST',
        url: '/v1/admin/pg',
        headers: {
          ...authHeaders(ADMIN, 'ADMIN'),
          [IDEMPOTENCY_KEY_HEADER]: 'thumb-list',
        },
        payload: createPgBody({ mediaIds: [MEDIA_ID] }),
      });

      mockMediaBatch([{ mediaId: MEDIA_ID }]);

      const response = await app.inject({
        method: 'GET',
        url: '/v1/pgs',
        headers: authHeaders(USER_A, 'CUSTOMER'),
      });
      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.content[0].thumbnailUrl).toContain(MEDIA_ID);
      expect(nock.isDone()).toBe(true);
    });
  });

  describe('GET /v1/pgs/:pgId', () => {
    it('returns 200 and omits missing images when linked media absent from batch', async () => {
      const create = await app.inject({
        method: 'POST',
        url: '/v1/admin/pg',
        headers: {
          ...authHeaders(ADMIN, 'ADMIN'),
          [IDEMPOTENCY_KEY_HEADER]: 'detail-missing-media',
        },
        payload: createPgBody({ mediaIds: [] }),
      });
      const pgId = JSON.parse(create.body).pgId;
      await prisma.pgMedia.create({
        data: { pgId, mediaId: MEDIA_ID, sortOrder: 0 },
      });

      mockMediaBatch([]);

      const response = await app.inject({
        method: 'GET',
        url: `/v1/pgs/${pgId}`,
        headers: authHeaders(USER_A, 'CUSTOMER'),
      });
      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.images).toEqual([]);
      expect(body.pgName).toBeDefined();
    });
  });

  describe('PUT /v1/admin/pg/:pgId and DELETE', () => {
    it('soft delete removes PG from browse', async () => {
      const create = await app.inject({
        method: 'POST',
        url: '/v1/admin/pg',
        headers: {
          ...authHeaders(ADMIN, 'ADMIN'),
          [IDEMPOTENCY_KEY_HEADER]: 'soft-delete',
        },
        payload: createPgBody(),
      });
      const pgId = JSON.parse(create.body).pgId;

      const del = await app.inject({
        method: 'DELETE',
        url: `/v1/admin/pg/${pgId}`,
        headers: authHeaders(ADMIN, 'ADMIN'),
      });
      expect(del.statusCode).toBe(204);

      const browse = await app.inject({
        method: 'GET',
        url: '/v1/pgs',
        headers: authHeaders(USER_A, 'CUSTOMER'),
      });
      expect(JSON.parse(browse.body).totalElements).toBe(0);
    });

    it('updates images: link add before commit, unlink remove after', async () => {
      mockMediaLink(MEDIA_ID);
      mockMediaBatch([{ mediaId: MEDIA_ID }]);
      mockMediaBatch([{ mediaId: MEDIA_ID }]);

      const create = await app.inject({
        method: 'POST',
        url: '/v1/admin/pg',
        headers: {
          ...authHeaders(ADMIN, 'ADMIN'),
          [IDEMPOTENCY_KEY_HEADER]: 'img-update',
        },
        payload: createPgBody({ mediaIds: [MEDIA_ID] }),
      });
      const pgId = JSON.parse(create.body).pgId;

      mockMediaLink(MEDIA_ID_2);
      mockMediaBatch([{ mediaId: MEDIA_ID_2 }]);
      mockMediaBatch([{ mediaId: MEDIA_ID_2 }]);
      mockMediaUnlink(MEDIA_ID);

      const update = await app.inject({
        method: 'PUT',
        url: `/v1/admin/pg/${pgId}`,
        headers: authHeaders(ADMIN, 'ADMIN'),
        payload: {
          images: { add: [MEDIA_ID_2], remove: [MEDIA_ID] },
        },
      });
      expect(update.statusCode).toBe(200);
      const images = JSON.parse(update.body).images;
      expect(images).toHaveLength(1);
      expect(images[0].mediaId).toBe(MEDIA_ID_2);
    });
  });

  describe('PATCH /v1/admin/pg/:pgId/rooms', () => {
    it('updates availability and floors at zero on unlink', async () => {
      const create = await app.inject({
        method: 'POST',
        url: '/v1/admin/pg',
        headers: {
          ...authHeaders(ADMIN, 'ADMIN'),
          [IDEMPOTENCY_KEY_HEADER]: 'patch-rooms',
        },
        payload: createPgBody(),
      });
      const pgId = JSON.parse(create.body).pgId;

      const patch = await app.inject({
        method: 'PATCH',
        url: `/v1/admin/pg/${pgId}/rooms`,
        headers: authHeaders(ADMIN, 'ADMIN'),
        payload: {
          rooms: [
            { roomType: 'SINGLE', availableRooms: 1 },
            { roomType: 'DOUBLE', availableRooms: 0 },
          ],
        },
      });
      expect(patch.statusCode).toBe(200);
      const rooms = JSON.parse(patch.body);
      expect(rooms.find((r: { roomType: string }) => r.roomType === 'DOUBLE')
        ?.availableRooms).toBe(0);
    });
  });

  describe('idempotency cleanup', () => {
    it('purges old idempotency rows', async () => {
      await prisma.pgIdempotencyKey.create({
        data: {
          userId: ADMIN,
          idempotencyKey: 'old-key',
          requestFingerprint: 'a'.repeat(64),
          status: 'COMPLETED',
          createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000),
        },
      });

      const cleanup = app.get(PgCleanupService);
      await cleanup.runCleanup();

      const remaining = await prisma.pgIdempotencyKey.count();
      expect(remaining).toBe(0);
    });
  });

  describe('GET /docs-json', () => {
    it('returns OpenAPI spec with PG paths', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/docs-json',
        headers: authHeaders(USER_A, 'CUSTOMER'),
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.openapi).toMatch(/^3\.1\./);
      expect(body.paths['/v1/pgs']).toBeDefined();
      expect(body.paths['/v1/cities']).toBeDefined();
    });
  });
});
