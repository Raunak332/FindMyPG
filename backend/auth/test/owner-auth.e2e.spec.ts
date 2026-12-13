import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { Test, TestingModule } from '@nestjs/testing';
import Redis from 'ioredis';
import nock from 'nock';
import { PrismaClient } from '../src/generated/prisma';
import { resetEnvCache } from '../src/common/config/env.schema';
import {
  INTERNAL_SERVICE_KEY_HEADER,
  USER_ID_HEADER,
  USER_ROLE_HEADER,
} from '../src/common/constants';
import { AuthJwtService } from '../src/auth/jwt.service';

const JWT_SECRET = 'test-jwt-secret-minimum-32-characters!!';
const OTP_HMAC_SECRET = 'test-otp-hmac-secret-32-characters!!';
const INTERNAL_KEY = 'test-internal-key';
const USER_BASE = 'http://localhost:8082';
const MEDIA_BASE = 'http://localhost:8083';
const PG_BASE = 'http://localhost:8084';

const OWNER_PHONE = '9123456780';
const STRANGER_PHONE = '9123456781';
const PG_ID = 'd40e8400-e29b-41d4-a716-446655440040';

describe('Owner dashboard auth (e2e)', () => {
  let app: NestFastifyApplication;
  let prisma: PrismaClient;
  let redis: Redis;
  let jwt: AuthJwtService;
  let adminId: string;
  let adminToken: string;
  let customerToken: string;

  beforeAll(async () => {
    process.env.DATABASE_URL =
      process.env.DATABASE_URL ??
      'postgresql://findmypg:local-dev-password@localhost:5432/auth';
    process.env.REDIS_URL = process.env.REDIS_URL ?? 'redis://localhost:6379';
    process.env.INTERNAL_SERVICE_KEY = INTERNAL_KEY;
    process.env.JWT_SECRET = JWT_SECRET;
    process.env.OTP_HMAC_SECRET = OTP_HMAC_SECRET;
    process.env.USER_SERVICE_URL = USER_BASE;
    process.env.MEDIA_SERVICE_URL = MEDIA_BASE;
    process.env.PG_SERVICE_URL = PG_BASE;
    process.env.SMS_PROVIDER = 'mock';
    process.env.CAPTCHA_PROVIDER = 'mock';
    process.env.LOG_LEVEL = 'silent';
    process.env.NODE_ENV = 'test';
    resetEnvCache();

    const { AppModule } = await import('../src/app.module');
    const { getEnv } = await import('../src/common/config/env.schema');
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter({ trustProxy: false }),
    );
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    jwt = app.get(AuthJwtService);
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
    await prisma.ownerRefreshSession.deleteMany();
    await prisma.ownerAccount.deleteMany();
    await prisma.adminAuditLog.deleteMany();
    await prisma.refreshSession.deleteMany();
    await prisma.userAuth.deleteMany();
    const admin = await prisma.userAuth.create({
      data: { phoneNumber: '+919000000001', role: 'ADMIN' },
    });
    adminId = admin.userId;
    adminToken = jwt.signAccessToken(admin.userId, 'ADMIN').accessToken;
    const customer = await prisma.userAuth.create({
      data: { phoneNumber: '+919000000002' },
    });
    customerToken = jwt.signAccessToken(customer.userId, 'CUSTOMER').accessToken;
  });

  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

  async function createOwner(phone = OWNER_PHONE) {
    const res = await app.inject({
      method: 'POST',
      url: '/v1/admin/owners',
      headers: bearer(adminToken),
      payload: { phoneNumber: phone, displayName: 'Ramesh' },
    });
    expect(res.statusCode).toBe(201);
    return res.json() as { ownerId: string };
  }

  async function seedOwnerOtp(phone: string, otp = '123456') {
    await redis.set(
      `otp:+91${phone}:OWNER_LOGIN`,
      JSON.stringify({ hash: jwt.hashOtp(otp), attempts: 0, intent: 'OWNER_LOGIN', expiresAt: '' }),
      'EX',
      300,
    );
  }

  async function ownerLogin(phone = OWNER_PHONE) {
    await seedOwnerOtp(phone);
    const res = await app.inject({
      method: 'POST',
      url: '/v1/owner-auth/otp/verify',
      payload: { phoneNumber: phone, otp: '123456' },
    });
    expect(res.statusCode).toBe(200);
    return res.json() as { ownerId: string; accessToken: string; refreshToken: string };
  }

  describe('admin owner management', () => {
    it('creates an owner from a number only, rejects duplicates, audits', async () => {
      const owner = await createOwner();
      expect(owner).toMatchObject({ phoneNumber: '+919123456780', displayName: 'Ramesh', isActive: true });

      const dup = await app.inject({
        method: 'POST',
        url: '/v1/admin/owners',
        headers: bearer(adminToken),
        payload: { phoneNumber: OWNER_PHONE },
      });
      expect(dup.statusCode).toBe(409);
      expect(dup.json().code).toBe('OWNER_ALREADY_EXISTS');

      const audit = await prisma.adminAuditLog.findMany({ where: { action: 'OWNER_CREATE' } });
      expect(audit).toHaveLength(1);
      expect(audit[0]?.adminId).toBe(adminId);
    });

    it('lists and searches owners by number digits', async () => {
      await createOwner(OWNER_PHONE);
      await createOwner('9988776655');
      const all = await app.inject({ url: '/v1/admin/owners', headers: bearer(adminToken) });
      expect(all.json().totalElements).toBe(2);
      const found = await app.inject({ url: '/v1/admin/owners?q=98877', headers: bearer(adminToken) });
      expect(found.json().content.map((o: { phoneNumber: string }) => o.phoneNumber)).toEqual(['+919988776655']);
    });

    it('is admin-only', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/v1/admin/owners',
        headers: bearer(customerToken),
        payload: { phoneNumber: OWNER_PHONE },
      });
      expect(res.statusCode).toBe(403);
    });
  });

  describe('owner login', () => {
    it('sends OTP only to registered, active owners', async () => {
      const stranger = await app.inject({
        method: 'POST',
        url: '/v1/owner-auth/otp/send',
        payload: { phoneNumber: STRANGER_PHONE },
      });
      expect(stranger.statusCode).toBe(404);
      expect(stranger.json().code).toBe('OWNER_NOT_REGISTERED');
      expect(await redis.exists(`otp:+91${STRANGER_PHONE}:OWNER_LOGIN`)).toBe(0);

      await createOwner();
      const ok = await app.inject({
        method: 'POST',
        url: '/v1/owner-auth/otp/send',
        payload: { phoneNumber: OWNER_PHONE },
      });
      expect(ok.statusCode).toBe(200);
      expect(await redis.exists(`otp:+91${OWNER_PHONE}:OWNER_LOGIN`)).toBe(1);
    });

    it('a customer-login OTP cannot be used for owner login', async () => {
      await createOwner();
      await redis.set(
        `otp:+91${OWNER_PHONE}:LOGIN`,
        JSON.stringify({ hash: jwt.hashOtp('123456'), attempts: 0, intent: 'LOGIN', expiresAt: '' }),
        'EX',
        300,
      );
      const res = await app.inject({
        method: 'POST',
        url: '/v1/owner-auth/otp/verify',
        payload: { phoneNumber: OWNER_PHONE, otp: '123456' },
      });
      expect(res.statusCode).toBe(400);
    });

    it('issues owner tokens that work on owner routes only', async () => {
      const { ownerId } = await createOwner();
      const session = await ownerLogin();
      expect(session.ownerId).toBe(ownerId);

      const me = await app.inject({ url: '/v1/owner-auth/me', headers: bearer(session.accessToken) });
      expect(me.json().phoneNumber).toBe('+919123456780');

      nock(PG_BASE)
        .get('/v1/owner/pgs')
        .matchHeader(INTERNAL_SERVICE_KEY_HEADER, INTERNAL_KEY)
        .matchHeader(USER_ID_HEADER, ownerId)
        .matchHeader(USER_ROLE_HEADER, 'OWNER')
        .reply(200, { items: [] });
      const pgs = await app.inject({ url: '/v1/owner/pgs', headers: bearer(session.accessToken) });
      expect(pgs.statusCode).toBe(200);
      expect(nock.isDone()).toBe(true);

      // Owner token is refused on customer and admin APIs.
      for (const url of ['/v1/pgs', '/v1/users/me', '/v1/admin/owners', '/v1/auth/sessions']) {
        const res = await app.inject({ url, headers: bearer(session.accessToken) });
        expect(res.statusCode).toBe(401);
      }
    });

    it('customer and admin tokens are refused on owner routes', async () => {
      for (const token of [customerToken, adminToken]) {
        const res = await app.inject({ url: '/v1/owner/pgs', headers: bearer(token) });
        expect(res.statusCode).toBe(401);
      }
    });

    it('owner tokens may upload photos', async () => {
      await createOwner();
      const session = await ownerLogin();
      nock(MEDIA_BASE)
        .post('/v1/media/upload')
        .matchHeader(USER_ROLE_HEADER, 'OWNER')
        .reply(201, { mediaId: PG_ID, mediaType: 'PG_IMAGE', url: 'https://cdn/x.jpg' });
      const res = await app.inject({
        method: 'POST',
        url: '/v1/media/upload',
        headers: { ...bearer(session.accessToken), 'content-type': 'application/json' },
        payload: {},
      });
      expect(res.statusCode).toBe(201);
    });

    it('deactivation cuts off access on the next request and blocks refresh', async () => {
      const { ownerId } = await createOwner();
      const session = await ownerLogin();
      const off = await app.inject({
        method: 'PATCH',
        url: `/v1/admin/owners/${ownerId}`,
        headers: bearer(adminToken),
        payload: { isActive: false },
      });
      expect(off.json().isActive).toBe(false);

      const pgs = await app.inject({ url: '/v1/owner/pgs', headers: bearer(session.accessToken) });
      expect(pgs.statusCode).toBe(401);
      expect(pgs.json().code).toBe('OWNER_INACTIVE');

      const refresh = await app.inject({
        method: 'POST',
        url: '/v1/owner-auth/refresh',
        payload: { refreshToken: session.refreshToken },
      });
      expect(refresh.statusCode).toBe(401);

      const send = await app.inject({
        method: 'POST',
        url: '/v1/owner-auth/otp/send',
        payload: { phoneNumber: OWNER_PHONE },
      });
      expect(send.statusCode).toBe(404);
    });

    it('rotates refresh tokens and detects reuse', async () => {
      await createOwner();
      const session = await ownerLogin();
      const first = await app.inject({
        method: 'POST',
        url: '/v1/owner-auth/refresh',
        payload: { refreshToken: session.refreshToken },
      });
      expect(first.statusCode).toBe(200);
      const reuse = await app.inject({
        method: 'POST',
        url: '/v1/owner-auth/refresh',
        payload: { refreshToken: session.refreshToken },
      });
      expect(reuse.json().code).toBe('TOKEN_REUSE_DETECTED');
      const after = await app.inject({
        method: 'POST',
        url: '/v1/owner-auth/refresh',
        payload: { refreshToken: first.json().refreshToken },
      });
      expect(after.statusCode).toBe(401);
    });

    it('logout revokes the access token', async () => {
      await createOwner();
      const session = await ownerLogin();
      const out = await app.inject({ method: 'POST', url: '/v1/owner-auth/logout', headers: bearer(session.accessToken) });
      expect(out.statusCode).toBe(204);
      const me = await app.inject({ url: '/v1/owner-auth/me', headers: bearer(session.accessToken) });
      expect(me.statusCode).toBe(401);
    });
  });

  it('proxies admin PG assignment to PG Service and audits it', async () => {
    const { ownerId } = await createOwner();
    nock(USER_BASE).get('/v1/users/me').reply(200, { userId: adminId });
    nock(PG_BASE)
      .put(`/v1/admin/pg-owners/${ownerId}/pgs/${PG_ID}`)
      .matchHeader(USER_ROLE_HEADER, 'ADMIN')
      .reply(200, { pgId: PG_ID, ownerId, assigned: true });
    const res = await app.inject({
      method: 'PUT',
      url: `/v1/admin/pg-owners/${ownerId}/pgs/${PG_ID}`,
      headers: bearer(adminToken),
    });
    expect(res.statusCode).toBe(200);
    const audit = await prisma.adminAuditLog.findFirst({ where: { action: 'PG_OWNER_ASSIGN' } });
    expect(audit?.entityId).toBe(PG_ID);
  });
});
