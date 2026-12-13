import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaClient } from '../src/generated/prisma';
import nock from 'nock';
import { AppModule } from '../src/app.module';
import { getEnv, resetEnvCache } from '../src/common/config/env.schema';
import { setupOpenApi } from '../src/swagger/setup-openapi';
import {
  INTERNAL_SERVICE_KEY_HEADER,
  USER_ID_HEADER,
  USER_ROLE_HEADER,
} from '../src/common/constants';

const INTERNAL_KEY = 'test-internal-key';
const MEDIA_BASE = 'http://localhost:8083';

const USER_A = '550e8400-e29b-41d4-a716-446655440000';
const USER_B = '660e8400-e29b-41d4-a716-446655440001';
const ADMIN = '770e8400-e29b-41d4-a716-446655440002';
const MEDIA_ID = '880e8400-e29b-41d4-a716-446655440003';
const MEDIA_ID_NEW = '990e8400-e29b-41d4-a716-446655440004';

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

function mockMediaBatch(
  mediaId: string,
  uploadedBy: string,
  url = 'https://cdn.example.com/images/original.jpg',
): void {
  nock(MEDIA_BASE)
    .get('/internal/v1/media/batch')
    .query({ ids: mediaId })
    .reply(200, {
      items: [
        {
          mediaId,
          mediaType: 'IMAGE',
          url,
          mimeType: 'image/jpeg',
          fileSize: 1024,
          uploadedBy,
          createdAt: '2026-06-22T10:00:00Z',
        },
      ],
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

describe('Users Service (e2e)', () => {
  let app: NestFastifyApplication;
  let prisma: PrismaClient;

  beforeAll(async () => {
    process.env.PORT = '8082';
    process.env.DATABASE_URL =
      process.env.DATABASE_URL ??
      'postgresql://findmypg:local-dev-password@localhost:5433/users';
    process.env.INTERNAL_SERVICE_KEY = INTERNAL_KEY;
    process.env.MEDIA_SERVICE_URL = MEDIA_BASE;
    process.env.LOG_LEVEL = 'silent';
    process.env.NODE_ENV = 'test';
    resetEnvCache();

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
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
    nock.cleanAll();
    nock.restore();
  });

  beforeEach(async () => {
    nock.cleanAll();
    await prisma.user.deleteMany();
  });

  describe('POST /v1/users', () => {
    it('creates profile with 201', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/v1/users',
        headers: {
          ...authHeaders(USER_A, 'CUSTOMER'),
          'content-type': 'application/json',
        },
        payload: { fullName: 'Test User', age: 24 },
      });

      expect(response.statusCode).toBe(201);
      const body = JSON.parse(response.body);
      expect(body.userId).toBe(USER_A);
      expect(body.fullName).toBe('Test User');
      expect(body.age).toBe(24);
    });

    it('returns 409 when profile already exists', async () => {
      await app.inject({
        method: 'POST',
        url: '/v1/users',
        headers: {
          ...authHeaders(USER_A, 'CUSTOMER'),
          'content-type': 'application/json',
        },
        payload: { fullName: 'Test User', age: 24 },
      });

      const response = await app.inject({
        method: 'POST',
        url: '/v1/users',
        headers: {
          ...authHeaders(USER_A, 'CUSTOMER'),
          'content-type': 'application/json',
        },
        payload: { fullName: 'Test User 2', age: 25 },
      });

      expect(response.statusCode).toBe(409);
      expect(JSON.parse(response.body).code).toBe('PROFILE_ALREADY_EXISTS');
    });

    it('links photo before insert and compensates unlink on insert failure', async () => {
      mockMediaBatch(MEDIA_ID, USER_A);
      mockMediaLink(MEDIA_ID);
      mockMediaUnlink(MEDIA_ID);

      const prismaService = app.get(
        (await import('../src/prisma/prisma.module')).PrismaService,
      );
      const createSpy = jest
        .spyOn(prismaService.user, 'create')
        .mockRejectedValueOnce(new Error('simulated DB failure'));

      const response = await app.inject({
        method: 'POST',
        url: '/v1/users',
        headers: {
          ...authHeaders(USER_A, 'CUSTOMER'),
          'content-type': 'application/json',
        },
        payload: {
          fullName: 'Test User',
          age: 24,
          profilePhotoMediaId: MEDIA_ID,
        },
      });

      createSpy.mockRestore();

      expect(response.statusCode).toBe(503);
      expect(nock.isDone()).toBe(true);
    });
  });

  describe('GET /v1/users/me', () => {
    it('returns 404 before profile created', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/v1/users/me',
        headers: authHeaders(USER_A, 'CUSTOMER'),
      });

      expect(response.statusCode).toBe(404);
      expect(JSON.parse(response.body).code).toBe('PROFILE_NOT_FOUND');
    });

    it('returns own profile after create', async () => {
      await prisma.user.create({
        data: { userId: USER_A, fullName: 'Me', age: 22 },
      });

      const response = await app.inject({
        method: 'GET',
        url: '/v1/users/me',
        headers: authHeaders(USER_A, 'CUSTOMER'),
      });

      expect(response.statusCode).toBe(200);
      expect(JSON.parse(response.body).fullName).toBe('Me');
    });
  });

  describe('GET /v1/users/:userId IDOR', () => {
    it('returns 403 when CUSTOMER reads another user profile', async () => {
      const response = await app.inject({
        method: 'GET',
        url: `/v1/users/${USER_B}`,
        headers: authHeaders(USER_A, 'CUSTOMER'),
      });

      expect(response.statusCode).toBe(403);
      expect(JSON.parse(response.body).code).toBe('FORBIDDEN');
    });

    it('allows ADMIN to read any profile', async () => {
      await prisma.user.create({
        data: { userId: USER_B, fullName: 'Other', age: 28 },
      });

      const response = await app.inject({
        method: 'GET',
        url: `/v1/users/${USER_B}`,
        headers: authHeaders(ADMIN, 'ADMIN'),
      });

      expect(response.statusCode).toBe(200);
      expect(JSON.parse(response.body).userId).toBe(USER_B);
    });

    it('returns 400 for malformed UUID', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/v1/users/not-a-uuid',
        headers: authHeaders(USER_A, 'CUSTOMER'),
      });

      expect(response.statusCode).toBe(400);
      expect(JSON.parse(response.body).code).toBe('VALIDATION_ERROR');
    });
  });

  describe('PUT /v1/users/:userId', () => {
    beforeEach(async () => {
      await prisma.user.create({
        data: {
          userId: USER_A,
          fullName: 'Original',
          age: 24,
          profilePhotoMediaId: MEDIA_ID,
        },
      });
    });

    it('returns 403 when CUSTOMER updates another user', async () => {
      const response = await app.inject({
        method: 'PUT',
        url: `/v1/users/${USER_B}`,
        headers: {
          ...authHeaders(USER_A, 'CUSTOMER'),
          'content-type': 'application/json',
        },
        payload: { fullName: 'Hacked' },
      });

      expect(response.statusCode).toBe(403);
    });

    it('replaces photo: link new, commit, unlink old', async () => {
      mockMediaBatch(MEDIA_ID_NEW, USER_A);
      mockMediaLink(MEDIA_ID_NEW);
      mockMediaUnlink(MEDIA_ID);
      mockMediaBatch(MEDIA_ID_NEW, USER_A);

      const response = await app.inject({
        method: 'PUT',
        url: `/v1/users/${USER_A}`,
        headers: {
          ...authHeaders(USER_A, 'CUSTOMER'),
          'content-type': 'application/json',
        },
        payload: { profilePhotoMediaId: MEDIA_ID_NEW },
      });

      expect(response.statusCode).toBe(200);
      expect(JSON.parse(response.body).profilePhotoMediaId).toBe(MEDIA_ID_NEW);
      expect(nock.isDone()).toBe(true);
    });

    it('clears photo: commit null, unlink old', async () => {
      mockMediaUnlink(MEDIA_ID);

      const response = await app.inject({
        method: 'PUT',
        url: `/v1/users/${USER_A}`,
        headers: {
          ...authHeaders(USER_A, 'CUSTOMER'),
          'content-type': 'application/json',
        },
        payload: { profilePhotoMediaId: null },
      });

      expect(response.statusCode).toBe(200);
      expect(JSON.parse(response.body).profilePhotoMediaId).toBeNull();
      expect(nock.isDone()).toBe(true);
    });
  });

  describe('DELETE /internal/v1/users/me', () => {
    it('deletes the profile, then unlinks its photo', async () => {
      await prisma.user.create({
        data: { userId: USER_A, fullName: 'Asha', profilePhotoMediaId: MEDIA_ID },
      });
      mockMediaUnlink(MEDIA_ID);

      const response = await app.inject({
        method: 'DELETE',
        url: '/internal/v1/users/me',
        headers: authHeaders(USER_A, 'CUSTOMER'),
      });

      expect(response.statusCode).toBe(204);
      expect(await prisma.user.findUnique({ where: { userId: USER_A } })).toBeNull();
      expect(nock.isDone()).toBe(true);
    });

    it('is idempotent when no profile exists', async () => {
      const response = await app.inject({
        method: 'DELETE',
        url: '/internal/v1/users/me',
        headers: authHeaders(USER_A, 'CUSTOMER'),
      });

      expect(response.statusCode).toBe(204);
    });

    it('only deletes the caller, not other users', async () => {
      await prisma.user.createMany({
        data: [
          { userId: USER_A, fullName: 'Asha' },
          { userId: USER_B, fullName: 'Bina' },
        ],
      });

      await app.inject({
        method: 'DELETE',
        url: '/internal/v1/users/me',
        headers: authHeaders(USER_A, 'CUSTOMER'),
      });

      expect(await prisma.user.findUnique({ where: { userId: USER_B } })).not.toBeNull();
    });

    it('rejects calls without the internal service key', async () => {
      const response = await app.inject({
        method: 'DELETE',
        url: '/internal/v1/users/me',
        headers: { 'x-user-id': USER_A, 'x-user-role': 'CUSTOMER' },
      });

      expect(response.statusCode).toBe(401);
    });
  });

  describe('GET /v1/admin/users', () => {
    beforeEach(async () => {
      await prisma.user.createMany({
        data: [
          { userId: USER_A, fullName: 'Alice', age: 24 },
          { userId: USER_B, fullName: 'Bob', age: 30 },
        ],
      });
    });

    it('returns 403 for CUSTOMER', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/v1/admin/users',
        headers: authHeaders(USER_A, 'CUSTOMER'),
      });

      expect(response.statusCode).toBe(403);
    });

    it('lists users for ADMIN with pagination', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/v1/admin/users',
        headers: authHeaders(ADMIN, 'ADMIN'),
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.content).toHaveLength(2);
      expect(body.totalElements).toBe(2);
      expect(body.page).toBe(0);
      expect(body.size).toBe(20);
    });

    it('rejects invalid sort with 400', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/v1/admin/users?sort=invalid,desc',
        headers: authHeaders(ADMIN, 'ADMIN'),
      });

      expect(response.statusCode).toBe(400);
      expect(JSON.parse(response.body).code).toBe('VALIDATION_ERROR');
    });

    it('rejects size=101 with 400', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/v1/admin/users?size=101',
        headers: authHeaders(ADMIN, 'ADMIN'),
      });

      expect(response.statusCode).toBe(400);
    });

    it('returns empty content when page is past end', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/v1/admin/users?page=99&size=20',
        headers: authHeaders(ADMIN, 'ADMIN'),
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.content).toEqual([]);
      expect(body.totalElements).toBe(2);
      expect(body.page).toBe(99);
    });
  });

  describe('GET /docs-json', () => {
    it('returns OpenAPI spec with user paths', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/docs-json',
        headers: { [INTERNAL_SERVICE_KEY_HEADER]: INTERNAL_KEY },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.openapi).toMatch(/^3\.1\./);
      expect(body.paths['/v1/users/me']).toBeDefined();
      expect(body.paths['/v1/admin/users']).toBeDefined();
    });
  });
});
