import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { Test, TestingModule } from '@nestjs/testing';
import nock from 'nock';
import Redis from 'ioredis';
import { PrismaClient } from '../src/generated/prisma';
import { resetEnvCache } from '../src/common/config/env.schema';
import {
  INTERNAL_SERVICE_KEY_HEADER,
  USER_ID_HEADER,
  USER_ROLE_HEADER,
} from '../src/common/constants';

const INTERNAL_KEY = 'test-internal-key';
const MEDIA_BASE = 'http://localhost:8083';

const ADMIN = '770e8400-e29b-41d4-a716-446655440002';
const OWNER_A = 'a10e8400-e29b-41d4-a716-446655440010';
const OWNER_B = 'b20e8400-e29b-41d4-a716-446655440020';
const CUSTOMER = '550e8400-e29b-41d4-a716-446655440000';
const NEW_PHOTO = 'c30e8400-e29b-41d4-a716-446655440030';

type Role = 'CUSTOMER' | 'ADMIN' | 'OWNER';

function as(userId: string, role: Role): Record<string, string> {
  return {
    [INTERNAL_SERVICE_KEY_HEADER]: INTERNAL_KEY,
    [USER_ID_HEADER]: userId,
    [USER_ROLE_HEADER]: role,
  };
}

function mockLink(action: 'link' | 'unlink', mediaId: string) {
  return nock(MEDIA_BASE)
    .post(`/internal/v1/media/${mediaId}/${action}`)
    .reply(200, { mediaId, linkCount: 1 });
}

function mockMediaBatch(ids: string[], times = 1): void {
  nock(MEDIA_BASE)
    .get('/internal/v1/media/batch')
    .query(true)
    .times(times)
    .reply(200, {
      items: ids.map((mediaId) => ({
        mediaId,
        mediaType: 'IMAGE',
        url: `https://cdn.example.com/${mediaId}.jpg`,
        mimeType: 'image/jpeg',
        fileSize: 1024,
        uploadedBy: OWNER_A,
        createdAt: '2026-12-13T10:00:00Z',
      })),
    });
}

describe('Owner dashboard API (e2e)', () => {
  let app: NestFastifyApplication;
  let prisma: PrismaClient;
  let redis: Redis;

  async function createPg(name: string): Promise<string> {
    const pg = await prisma.pg.create({
      data: {
        pgName: name,
        address: '12, 4th Cross, Koramangala',
        cityId: 1,
        contactName: 'Ramesh',
        contactPhone: '+919876543210',
        rooms: {
          create: [
            { roomType: 'SINGLE', totalRooms: 5, availableRooms: 2, monthlyRent: 12000 },
            { roomType: 'DOUBLE', totalRooms: 10, availableRooms: 3, monthlyRent: 8000 },
          ],
        },
        amenities: { create: [{ amenityId: 1 }] },
      },
    });
    return pg.pgId;
  }

  async function assign(ownerId: string, pgId: string) {
    const res = await app.inject({
      method: 'PUT',
      url: `/v1/admin/pg-owners/${ownerId}/pgs/${pgId}`,
      headers: as(ADMIN, 'ADMIN'),
    });
    expect(res.statusCode).toBe(200);
  }

  beforeAll(async () => {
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
    const { ValidationPipe } = await import('@nestjs/common');
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }),
    );
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    prisma = new PrismaClient({ datasources: { db: { url: getEnv().DATABASE_URL } } });
    redis = new Redis(getEnv().REDIS_URL);
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await redis.quit();
    await app.close();
    nock.cleanAll();
  });

  beforeEach(async () => {
    nock.cleanAll();
    await redis.flushdb();
    await prisma.pgChangeRequest.deleteMany();
    await prisma.pgIdempotencyKey.deleteMany();
    await prisma.pg.deleteMany();
  });

  it('scopes an owner to assigned PGs only; others 404', async () => {
    const mine = await createPg('Mine');
    const theirs = await createPg('Theirs');
    await assign(OWNER_A, mine);
    await assign(OWNER_B, theirs);

    const list = await app.inject({ url: '/v1/owner/pgs', headers: as(OWNER_A, 'OWNER') });
    expect(list.statusCode).toBe(200);
    expect(list.json().items.map((p: { pgId: string }) => p.pgId)).toEqual([mine]);

    for (const req of [
      { method: 'GET' as const, url: `/v1/owner/pgs/${theirs}` },
      { method: 'PATCH' as const, url: `/v1/owner/pgs/${theirs}/rooms`, payload: { rooms: [{ roomType: 'SINGLE', availableRooms: 0 }] } },
      { method: 'PUT' as const, url: `/v1/owner/pgs/${theirs}/pause`, payload: { paused: true } },
      { method: 'GET' as const, url: `/v1/owner/pgs/${theirs}/audit` },
    ]) {
      const res = await app.inject({ ...req, headers: as(OWNER_A, 'OWNER') });
      expect(res.statusCode).toBe(404);
    }
    const untouched = await prisma.pg.findUnique({ where: { pgId: theirs } });
    expect(untouched?.isPaused).toBe(false);
  });

  it('shows an empty list when nothing is assigned', async () => {
    const res = await app.inject({ url: '/v1/owner/pgs', headers: as(OWNER_A, 'OWNER') });
    expect(res.json()).toEqual({ items: [] });
  });

  it('enforces roles on owner and admin routes', async () => {
    expect((await app.inject({ url: '/v1/owner/pgs', headers: as(CUSTOMER, 'CUSTOMER') })).statusCode).toBe(403);
    expect((await app.inject({ url: '/v1/owner/pgs', headers: as(ADMIN, 'ADMIN') })).statusCode).toBe(403);
    expect((await app.inject({ url: '/v1/admin/pg-change-requests', headers: as(OWNER_A, 'OWNER') })).statusCode).toBe(403);
    expect((await app.inject({ url: '/v1/admin/pg', headers: as(OWNER_A, 'OWNER') })).statusCode).toBe(403);
  });

  it('updates rent, deposit and availability live, with audit', async () => {
    const pgId = await createPg('Live');
    await assign(OWNER_A, pgId);

    const res = await app.inject({
      method: 'PATCH',
      url: `/v1/owner/pgs/${pgId}/rooms`,
      headers: as(OWNER_A, 'OWNER'),
      payload: {
        rooms: [
          { roomType: 'SINGLE', monthlyRent: 13000, deposit: 26000, availableRooms: 1 },
          { roomType: 'TRIPLE', monthlyRent: 6000, totalRooms: 4, availableRooms: 4 },
        ],
      },
    });
    expect(res.statusCode).toBe(200);
    const single = res.json().rooms.find((r: { roomType: string }) => r.roomType === 'SINGLE');
    expect(single).toMatchObject({ monthlyRent: 13000, deposit: 26000, availableRooms: 1 });
    expect(res.json().rooms).toHaveLength(3);

    const tooMany = await app.inject({
      method: 'PATCH',
      url: `/v1/owner/pgs/${pgId}/rooms`,
      headers: as(OWNER_A, 'OWNER'),
      payload: { rooms: [{ roomType: 'SINGLE', availableRooms: 99 }] },
    });
    expect(tooMany.statusCode).toBe(400);

    const audit = await app.inject({ url: `/v1/owner/pgs/${pgId}/audit`, headers: as(OWNER_A, 'OWNER') });
    const entry = audit.json().content.find((e: { action: string }) => e.action === 'ROOMS_UPDATED');
    expect(entry.actorId).toBe(OWNER_A);
    expect(entry.fields).toEqual(
      expect.arrayContaining([
        { field: 'SINGLE.monthlyRent', old: 12000, new: 13000 },
        { field: 'SINGLE.deposit', old: null, new: 26000 },
        { field: 'SINGLE.availableRooms', old: 2, new: 1 },
      ]),
    );
  });

  it('pausing hides the PG from customers (even cached search); unpausing restores it', async () => {
    const pgId = await createPg('Pausable');
    await assign(OWNER_A, pgId);
    const warm = await app.inject({ url: '/v1/pgs', headers: as(CUSTOMER, 'CUSTOMER') });
    expect(warm.json().content).toHaveLength(1);

    await app.inject({ method: 'PUT', url: `/v1/owner/pgs/${pgId}/pause`, headers: as(OWNER_A, 'OWNER'), payload: { paused: true } });
    const detail = await app.inject({ url: `/v1/pgs/${pgId}`, headers: as(CUSTOMER, 'CUSTOMER') });
    expect(detail.statusCode).toBe(404);
    const browse = await app.inject({ url: '/v1/pgs', headers: as(CUSTOMER, 'CUSTOMER') });
    expect(browse.json().content).toHaveLength(0);
    const ownerView = await app.inject({ url: `/v1/owner/pgs/${pgId}`, headers: as(OWNER_A, 'OWNER') });
    expect(ownerView.json().isPaused).toBe(true);

    await app.inject({ method: 'PUT', url: `/v1/owner/pgs/${pgId}/pause`, headers: as(OWNER_A, 'OWNER'), payload: { paused: false } });
    expect((await app.inject({ url: `/v1/pgs/${pgId}`, headers: as(CUSTOMER, 'CUSTOMER') })).statusCode).toBe(200);
    expect((await app.inject({ url: '/v1/pgs', headers: as(CUSTOMER, 'CUSTOMER') })).json().content).toHaveLength(1);
  });

  it('replaces amenities live', async () => {
    const pgId = await createPg('Amenities');
    await assign(OWNER_A, pgId);
    const res = await app.inject({
      method: 'PUT',
      url: `/v1/owner/pgs/${pgId}/amenities`,
      headers: as(OWNER_A, 'OWNER'),
      payload: { amenityIds: [2, 3] },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().amenities.map((a: { amenityId: number }) => a.amenityId).sort()).toEqual([2, 3]);
  });

  it('details change waits for approval, then applies', async () => {
    const pgId = await createPg('Old name');
    await assign(OWNER_A, pgId);

    mockMediaBatch([NEW_PHOTO]);
    const hold = mockLink('link', NEW_PHOTO); // kept safe from cleanup while pending
    const submit = await app.inject({
      method: 'POST',
      url: `/v1/owner/pgs/${pgId}/change-requests`,
      headers: as(OWNER_A, 'OWNER'),
      payload: { pgName: 'New name', address: '12, 4th Cross, Koramangala', images: { add: [NEW_PHOTO] } },
    });
    expect(submit.statusCode).toBe(201);
    expect(hold.isDone()).toBe(true);
    const request = submit.json();
    // unchanged address is dropped from the request
    expect(request.payload.changes).toEqual({ pgName: 'New name', images: { add: [NEW_PHOTO], remove: [] } });
    expect((await prisma.pg.findUnique({ where: { pgId } }))?.pgName).toBe('Old name');

    const second = await app.inject({
      method: 'POST',
      url: `/v1/owner/pgs/${pgId}/change-requests`,
      headers: as(OWNER_A, 'OWNER'),
      payload: { pgName: 'Another' },
    });
    expect(second.statusCode).toBe(409);

    const pending = await app.inject({ url: '/v1/admin/pg-change-requests?status=PENDING', headers: as(ADMIN, 'ADMIN') });
    expect(pending.json().content).toHaveLength(1);

    mockMediaBatch([NEW_PHOTO]); // validate on approve
    nock(MEDIA_BASE).post(`/internal/v1/media/${NEW_PHOTO}/link`).reply(200, { mediaId: NEW_PHOTO, linkCount: 1 });
    mockMediaBatch([NEW_PHOTO], 3); // detail reads
    const release = mockLink('unlink', NEW_PHOTO); // listing now holds its own link
    const approve = await app.inject({
      method: 'POST',
      url: `/v1/admin/pg-change-requests/${request.id}/approve`,
      headers: as(ADMIN, 'ADMIN'),
    });
    expect(approve.statusCode).toBe(200);
    expect(release.isDone()).toBe(true);
    expect(approve.json().status).toBe('APPROVED');
    const pg = await prisma.pg.findUnique({ where: { pgId }, include: { media: true } });
    expect(pg?.pgName).toBe('New name');
    expect(pg?.media.map((m) => m.mediaId)).toEqual([NEW_PHOTO]);

    const again = await app.inject({
      method: 'POST',
      url: `/v1/admin/pg-change-requests/${request.id}/approve`,
      headers: as(ADMIN, 'ADMIN'),
    });
    expect(again.statusCode).toBe(409);
  });

  it('releases held photos when a request is cancelled or rejected', async () => {
    const pgId = await createPg('Name');
    await assign(OWNER_A, pgId);
    const submitWithPhoto = async () => {
      mockMediaBatch([NEW_PHOTO]);
      mockLink('link', NEW_PHOTO);
      const res = await app.inject({
        method: 'POST',
        url: `/v1/owner/pgs/${pgId}/change-requests`,
        headers: as(OWNER_A, 'OWNER'),
        payload: { images: { add: [NEW_PHOTO] } },
      });
      expect(res.statusCode).toBe(201);
      expect(res.json().payload.photosHeld).toBeUndefined(); // internal marker
      return res.json().id as string;
    };

    const first = await submitWithPhoto();
    const cancelRelease = mockLink('unlink', NEW_PHOTO);
    expect((await app.inject({ method: 'DELETE', url: `/v1/owner/change-requests/${first}`, headers: as(OWNER_A, 'OWNER') })).statusCode).toBe(204);
    expect(cancelRelease.isDone()).toBe(true);

    const second = await submitWithPhoto();
    const rejectRelease = mockLink('unlink', NEW_PHOTO);
    mockMediaBatch([NEW_PHOTO], 2);
    const reject = await app.inject({
      method: 'POST',
      url: `/v1/admin/pg-change-requests/${second}/reject`,
      headers: as(ADMIN, 'ADMIN'),
      payload: { note: 'blurry' },
    });
    expect(reject.statusCode).toBe(200);
    expect(rejectRelease.isDone()).toBe(true);
  });

  it('never releases photos of requests made before holds existed', async () => {
    const pgId = await createPg('Name');
    await assign(OWNER_A, pgId);
    const legacy = await prisma.pgChangeRequest.create({
      data: {
        pgId,
        ownerId: OWNER_A,
        type: 'UPDATE_DETAILS',
        payload: { changes: { images: { add: [NEW_PHOTO], remove: [] } }, previous: {} },
      },
    });
    const unexpected = mockLink('unlink', NEW_PHOTO);
    mockMediaBatch([NEW_PHOTO], 2);
    await app.inject({
      method: 'POST',
      url: `/v1/admin/pg-change-requests/${legacy.id}/reject`,
      headers: as(ADMIN, 'ADMIN'),
      payload: {},
    });
    expect(unexpected.isDone()).toBe(false);
  });

  it('owner can cancel; admin can reject', async () => {
    const pgId = await createPg('Name');
    await assign(OWNER_A, pgId);
    const first = await app.inject({
      method: 'POST',
      url: `/v1/owner/pgs/${pgId}/change-requests`,
      headers: as(OWNER_A, 'OWNER'),
      payload: { pgName: 'X' },
    });
    expect((await app.inject({ method: 'DELETE', url: `/v1/owner/change-requests/${first.json().id}`, headers: as(OWNER_B, 'OWNER') })).statusCode).toBe(404);
    expect((await app.inject({ method: 'DELETE', url: `/v1/owner/change-requests/${first.json().id}`, headers: as(OWNER_A, 'OWNER') })).statusCode).toBe(204);

    const second = await app.inject({
      method: 'POST',
      url: `/v1/owner/pgs/${pgId}/change-requests`,
      headers: as(OWNER_A, 'OWNER'),
      payload: { pgName: 'Y' },
    });
    const reject = await app.inject({
      method: 'POST',
      url: `/v1/admin/pg-change-requests/${second.json().id}/reject`,
      headers: as(ADMIN, 'ADMIN'),
      payload: { note: 'Name does not match signboard' },
    });
    expect(reject.json()).toMatchObject({ status: 'REJECTED', reviewNote: 'Name does not match signboard' });
    expect((await prisma.pg.findUnique({ where: { pgId } }))?.pgName).toBe('Name');
  });

  it('new PG request creates and assigns the PG on approval', async () => {
    const submit = await app.inject({
      method: 'POST',
      url: '/v1/owner/change-requests',
      headers: as(OWNER_A, 'OWNER'),
      payload: {
        pgName: 'Brand new PG',
        address: 'HSR Layout',
        cityId: 1,
        contactName: 'Asha',
        contactPhone: '9876543211',
        amenityIds: [1],
        rooms: [{ roomType: 'SINGLE', totalRooms: 3, availableRooms: 3, monthlyRent: 9000, deposit: 18000 }],
      },
    });
    expect(submit.statusCode).toBe(201);

    const approve = await app.inject({
      method: 'POST',
      url: `/v1/admin/pg-change-requests/${submit.json().id}/approve`,
      headers: as(ADMIN, 'ADMIN'),
    });
    expect(approve.statusCode).toBe(200);
    const pgId = approve.json().pgId;
    expect(pgId).toBeTruthy();

    const mine = await app.inject({ url: '/v1/owner/pgs', headers: as(OWNER_A, 'OWNER') });
    expect(mine.json().items).toHaveLength(1);
    expect(mine.json().items[0]).toMatchObject({ pgName: 'Brand new PG', startingRent: 9000 });
  });

  it('unassigning removes access immediately; summary counts', async () => {
    const one = await createPg('One');
    const two = await createPg('Two');
    await assign(OWNER_A, one);
    await assign(OWNER_A, two);
    await assign(OWNER_A, two); // idempotent

    const summary = await app.inject({
      url: `/v1/admin/pg-owners/summary?ownerIds=${OWNER_A},${OWNER_B}`,
      headers: as(ADMIN, 'ADMIN'),
    });
    expect(summary.json().items).toEqual([
      { ownerId: OWNER_A, pgCount: 2 },
      { ownerId: OWNER_B, pgCount: 0 },
    ]);

    const del = await app.inject({ method: 'DELETE', url: `/v1/admin/pg-owners/${OWNER_A}/pgs/${one}`, headers: as(ADMIN, 'ADMIN') });
    expect(del.statusCode).toBe(204);
    expect((await app.inject({ url: `/v1/owner/pgs/${one}`, headers: as(OWNER_A, 'OWNER') })).statusCode).toBe(404);

    const search = await app.inject({ url: '/v1/admin/pg?q=tw', headers: as(ADMIN, 'ADMIN') });
    expect(search.json().content.map((p: { pgName: string }) => p.pgName)).toEqual(['Two']);
  });
});
