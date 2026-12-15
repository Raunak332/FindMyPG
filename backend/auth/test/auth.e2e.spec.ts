import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { Test, TestingModule } from '@nestjs/testing';
import { readFileSync } from 'fs';
import { join } from 'path';
import { PrismaClient } from '../src/generated/prisma';
import Redis from 'ioredis';
import nock from 'nock';
import { resetEnvCache } from '../src/common/config/env.schema';
import {
  CAPTCHA_MOCK_TOKEN,
  INTERNAL_SERVICE_KEY_HEADER,
  USER_ID_HEADER,
  USER_ROLE_HEADER,
} from '../src/common/constants';
import { AuthJwtService } from '../src/auth/jwt.service';

const usersOpenApi = JSON.parse(
  readFileSync(join(__dirname, 'fixtures/openapi/users.json'), 'utf8'),
);
const mediaOpenApi = JSON.parse(
  readFileSync(join(__dirname, 'fixtures/openapi/media.json'), 'utf8'),
);
const pgOpenApi = JSON.parse(
  readFileSync(join(__dirname, 'fixtures/openapi/pg.json'), 'utf8'),
);

const JWT_SECRET = 'test-jwt-secret-minimum-32-characters!!';
const OTP_HMAC_SECRET = 'test-otp-hmac-secret-32-characters!!';
const INTERNAL_KEY = 'test-internal-key';
const USER_BASE = 'http://localhost:8082';
const MEDIA_BASE = 'http://localhost:8083';
const PG_BASE = 'http://localhost:8084';

const PHONE_A = '9876543210';
const PHONE_B = '9876543211';

function mockDownstreamOpenApi(): void {
  nock(USER_BASE).get('/docs-json').reply(200, usersOpenApi);
  nock(MEDIA_BASE).get('/docs-json').reply(200, mediaOpenApi);
  nock(PG_BASE).get('/docs-json').reply(200, pgOpenApi);
}

describe('Auth Service (e2e)', () => {
  let app: NestFastifyApplication;
  let prisma: PrismaClient;
  let redis: Redis;
  let jwtService: AuthJwtService;

  beforeAll(async () => {
    process.env.PORT = '8080';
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

    mockDownstreamOpenApi();

    const { AppModule } = await import('../src/app.module');
    const { getEnv } = await import('../src/common/config/env.schema');
    const { setupSwagger } = await import('../src/openapi/setup-swagger');

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter({ trustProxy: false }),
    );
    await app.init();
    await setupSwagger(app);
    await app.getHttpAdapter().getInstance().ready();

    jwtService = app.get(AuthJwtService);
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
    await prisma.adminAuditLog.deleteMany();
    await prisma.refreshSession.deleteMany();
    await prisma.userAuth.deleteMany();
  });

  async function seedOtp(
    phone: string,
    intent: 'SIGNUP' | 'LOGIN',
    otp = '123456',
  ) {
    const e164 = `+91${phone}`;
    const hash = jwtService.hashOtp(otp);
    await redis.set(
      `otp:${e164}:${intent}`,
      JSON.stringify({
        hash,
        attempts: 0,
        intent,
        expiresAt: new Date(Date.now() + 300000).toISOString(),
      }),
      'EX',
      300,
    );
    return otp;
  }

  async function signupUser(phone = PHONE_A) {
    await seedOtp(phone, 'SIGNUP');
    const response = await app.inject({
      method: 'POST',
      url: '/v1/auth/otp/verify',
      payload: { phoneNumber: phone, otp: '123456', intent: 'SIGNUP' },
    });
    return JSON.parse(response.body);
  }

  function authHeader(accessToken: string) {
    return { authorization: `Bearer ${accessToken}` };
  }

  function mockProfileGate(userId: string, complete: boolean) {
    nock(USER_BASE)
      .get('/v1/users/me')
      .matchHeader(USER_ID_HEADER, userId)
      .matchHeader(INTERNAL_SERVICE_KEY_HEADER, INTERNAL_KEY)
      .reply(
        complete ? 200 : 404,
        complete
          ? { userId, fullName: 'Test User', age: 24 }
          : { code: 'PROFILE_NOT_FOUND' },
      );
  }

  describe('POST /v1/auth/otp/send', () => {
    it('returns 200 for valid SIGNUP request', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/v1/auth/otp/send',
        payload: {
          phoneNumber: PHONE_A,
          intent: 'SIGNUP',
          captchaToken: CAPTCHA_MOCK_TOKEN,
        },
      });
      expect(response.statusCode).toBe(200);
      expect(JSON.parse(response.body).message).toContain('OTP sent');
    });

    it('rejects invalid phone format', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/v1/auth/otp/send',
        payload: {
          phoneNumber: '+919876543210',
          intent: 'SIGNUP',
          captchaToken: CAPTCHA_MOCK_TOKEN,
        },
      });
      expect(response.statusCode).toBe(400);
      expect(JSON.parse(response.body).code).toBe('INVALID_PHONE_NUMBER');
    });

    it('rejects invalid CAPTCHA token', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/v1/auth/otp/send',
        payload: {
          phoneNumber: PHONE_A,
          intent: 'SIGNUP',
          captchaToken: 'bad-token',
        },
      });
      expect(response.statusCode).toBe(400);
      expect(JSON.parse(response.body).code).toBe('CAPTCHA_FAILED');
    });

    it('returns same 200 for SIGNUP when phone already registered (anti-enumeration)', async () => {
      await signupUser(PHONE_A);
      const response = await app.inject({
        method: 'POST',
        url: '/v1/auth/otp/send',
        payload: {
          phoneNumber: PHONE_A,
          intent: 'SIGNUP',
          captchaToken: CAPTCHA_MOCK_TOKEN,
        },
      });
      expect(response.statusCode).toBe(200);
      const key = `otp:+91${PHONE_A}:SIGNUP`;
      expect(await redis.exists(key)).toBe(0);
    });
  });

  describe('OTP spending guards', () => {
    const send = (phoneNumber = PHONE_A) =>
      app.inject({
        method: 'POST',
        url: '/v1/auth/otp/send',
        payload: { phoneNumber, intent: 'SIGNUP', captchaToken: CAPTCHA_MOCK_TOKEN },
      });

    it('sends nothing while the otp kill switch is on', async () => {
      await redis.set('killswitch:otp', '1');
      const response = await send();
      expect(response.statusCode).toBe(503);
      expect(JSON.parse(response.body).code).toBe('SMS_TEMPORARILY_UNAVAILABLE');
      await redis.del('killswitch:otp');
      expect((await send()).statusCode).toBe(200);
    });

    it('pauses sending once the hourly message budget is used', async () => {
      const hour = new Date().toISOString();
      const key = `sms:count:hour:${hour.slice(0, 10).replace(/-/g, '')}${hour.slice(11, 13)}`;
      await redis.set(key, '100', 'EX', 600); // default SMS_HOURLY_CAP
      const response = await send();
      expect(response.statusCode).toBe(503);
      expect(JSON.parse(response.body).code).toBe('SMS_TEMPORARILY_UNAVAILABLE');
    });

    it('counts each message against the budget', async () => {
      expect((await send()).statusCode).toBe(200);
      const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      expect(await redis.get(`sms:count:day:${day}`)).toBe('1');
    });

    it('caps messages to one number per day', async () => {
      await redis.set(`ratelimit:otp-send:phone:+91${PHONE_A}:day`, '10', 'EX', 600);
      const response = await send();
      expect(response.statusCode).toBe(429);
      expect(JSON.parse(response.body).code).toBe('OTP_RATE_LIMIT_EXCEEDED');
    });
  });

  describe('POST /v1/auth/otp/verify', () => {
    it('creates auth row on SIGNUP with profileComplete false', async () => {
      await seedOtp(PHONE_A, 'SIGNUP');
      const response = await app.inject({
        method: 'POST',
        url: '/v1/auth/otp/verify',
        payload: { phoneNumber: PHONE_A, otp: '123456', intent: 'SIGNUP' },
      });
      expect(response.statusCode).toBe(201);
      const body = JSON.parse(response.body);
      expect(body.profileComplete).toBe(false);
      expect(body.accessToken).toBeDefined();
      expect(body.refreshToken).toBeDefined();
    });

    it('returns 409 PHONE_ALREADY_REGISTERED on SIGNUP verify for existing phone', async () => {
      await signupUser(PHONE_A);
      await seedOtp(PHONE_A, 'SIGNUP');
      const response = await app.inject({
        method: 'POST',
        url: '/v1/auth/otp/verify',
        payload: { phoneNumber: PHONE_A, otp: '123456', intent: 'SIGNUP' },
      });
      expect(response.statusCode).toBe(409);
    });

    it('returns 401 USER_NOT_FOUND on LOGIN for unregistered phone', async () => {
      await seedOtp(PHONE_A, 'LOGIN');
      const response = await app.inject({
        method: 'POST',
        url: '/v1/auth/otp/verify',
        payload: { phoneNumber: PHONE_A, otp: '123456', intent: 'LOGIN' },
      });
      expect(response.statusCode).toBe(401);
      expect(JSON.parse(response.body).code).toBe('USER_NOT_FOUND');
    });

    it('locks out after 5 failed OTP attempts', async () => {
      await seedOtp(PHONE_A, 'SIGNUP', '123456');
      for (let i = 0; i < 5; i++) {
        await app.inject({
          method: 'POST',
          url: '/v1/auth/otp/verify',
          payload: { phoneNumber: PHONE_A, otp: '000000', intent: 'SIGNUP' },
        });
      }
      const response = await app.inject({
        method: 'POST',
        url: '/v1/auth/otp/verify',
        payload: { phoneNumber: PHONE_A, otp: '123456', intent: 'SIGNUP' },
      });
      expect(response.statusCode).toBe(429);
      expect(JSON.parse(response.body).code).toBe('OTP_LOCKOUT');
    });
  });

  describe('POST /v1/auth/refresh', () => {
    it('rotates refresh token', async () => {
      const signup = await signupUser();
      const response = await app.inject({
        method: 'POST',
        url: '/v1/auth/refresh',
        payload: { refreshToken: signup.refreshToken },
      });
      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.refreshToken).not.toBe(signup.refreshToken);
      expect(body.accessToken).toBeDefined();
    });

    it('returns TOKEN_REUSE_DETECTED on revoked token replay', async () => {
      const signup = await signupUser();
      const first = await app.inject({
        method: 'POST',
        url: '/v1/auth/refresh',
        payload: { refreshToken: signup.refreshToken },
      });
      expect(first.statusCode).toBe(200);

      const reuse = await app.inject({
        method: 'POST',
        url: '/v1/auth/refresh',
        payload: { refreshToken: signup.refreshToken },
      });
      expect(reuse.statusCode).toBe(401);
      expect(JSON.parse(reuse.body).code).toBe('TOKEN_REUSE_DETECTED');
    });
  });

  describe('POST /v1/auth/logout', () => {
    it('returns 403 PHONE_MISMATCH when phone does not match', async () => {
      const signup = await signupUser(PHONE_A);
      const response = await app.inject({
        method: 'POST',
        url: '/v1/auth/logout',
        headers: authHeader(signup.accessToken),
        payload: { phoneNumber: PHONE_B },
      });
      expect(response.statusCode).toBe(403);
      expect(JSON.parse(response.body).code).toBe('PHONE_MISMATCH');
    });

    it('blacklists access token jti on logout', async () => {
      const signup = await signupUser();
      const payload = jwtService.verifyAccessToken(signup.accessToken);

      const logout = await app.inject({
        method: 'POST',
        url: '/v1/auth/logout',
        headers: authHeader(signup.accessToken),
        payload: { phoneNumber: PHONE_A },
      });
      expect(logout.statusCode).toBe(204);

      expect(await redis.exists(`jwt:blacklist:${payload.jti}`)).toBe(1);
    });
  });

  describe('DELETE /v1/users/me (account deletion)', () => {
    function mockProfileDelete(userId: string, status = 204) {
      return nock(USER_BASE)
        .delete('/internal/v1/users/me')
        .matchHeader(USER_ID_HEADER, userId)
        .matchHeader(INTERNAL_SERVICE_KEY_HEADER, INTERNAL_KEY)
        .reply(status);
    }

    it('deletes profile, login record and sessions, and revokes tokens', async () => {
      const signup = await signupUser();
      const { userId } = jwtService.verifyAccessToken(signup.accessToken);
      const scope = mockProfileDelete(userId);

      const response = await app.inject({
        method: 'DELETE',
        url: '/v1/users/me',
        headers: authHeader(signup.accessToken),
      });

      expect(response.statusCode).toBe(204);
      expect(scope.isDone()).toBe(true);
      expect(await prisma.userAuth.findUnique({ where: { userId } })).toBeNull();
      expect(await prisma.refreshSession.count({ where: { userId } })).toBe(0);
      expect(await redis.exists(`auth:deleted-user:${userId}`)).toBe(1);

      const reuse = await app.inject({
        method: 'GET',
        url: '/v1/auth/sessions',
        headers: authHeader(signup.accessToken),
      });
      expect(reuse.statusCode).toBe(401);

      const refresh = await app.inject({
        method: 'POST',
        url: '/v1/auth/refresh',
        payload: { refreshToken: signup.refreshToken },
      });
      expect(refresh.statusCode).toBe(401);
    });

    it('releases the phone number so it can sign up as a new account', async () => {
      const first = await signupUser();
      const { userId } = jwtService.verifyAccessToken(first.accessToken);
      mockProfileDelete(userId);
      await app.inject({
        method: 'DELETE',
        url: '/v1/users/me',
        headers: authHeader(first.accessToken),
      });

      const second = await signupUser();
      const { userId: newUserId } = jwtService.verifyAccessToken(second.accessToken);
      expect(newUserId).not.toBe(userId);
    });

    it('returns 503 and keeps the account when User Service fails', async () => {
      const signup = await signupUser();
      const { userId } = jwtService.verifyAccessToken(signup.accessToken);
      mockProfileDelete(userId, 500);

      const response = await app.inject({
        method: 'DELETE',
        url: '/v1/users/me',
        headers: authHeader(signup.accessToken),
      });

      expect(response.statusCode).toBe(503);
      expect(await prisma.userAuth.findUnique({ where: { userId } })).not.toBeNull();
    });

    it('returns 403 for admin accounts', async () => {
      const signup = await signupUser();
      const { userId } = jwtService.verifyAccessToken(signup.accessToken);
      await prisma.userAuth.update({ where: { userId }, data: { role: 'ADMIN' } });

      const response = await app.inject({
        method: 'DELETE',
        url: '/v1/users/me',
        headers: authHeader(signup.accessToken),
      });

      expect(response.statusCode).toBe(403);
      expect(JSON.parse(response.body).code).toBe('ADMIN_ACCOUNT_DELETION_FORBIDDEN');
      expect(await prisma.userAuth.findUnique({ where: { userId } })).not.toBeNull();
    });

    it('returns 401 without a token', async () => {
      const response = await app.inject({ method: 'DELETE', url: '/v1/users/me' });
      expect(response.statusCode).toBe(401);
    });
  });

  describe('GET /v1/auth/sessions', () => {
    it('lists active sessions', async () => {
      const signup = await signupUser();
      const response = await app.inject({
        method: 'GET',
        url: '/v1/auth/sessions',
        headers: authHeader(signup.accessToken),
      });
      expect(response.statusCode).toBe(200);
      expect(JSON.parse(response.body).sessions).toHaveLength(1);
    });
  });

  describe('Upload spending guards', () => {
    const upload = (accessToken: string) =>
      app.inject({
        method: 'POST',
        url: '/v1/media/upload',
        headers: authHeader(accessToken),
        payload: {},
      });

    it('refuses uploads while the uploads kill switch is on', async () => {
      const signup = await signupUser();
      await redis.set('killswitch:uploads', '1');
      const response = await upload(signup.accessToken);
      expect(response.statusCode).toBe(503);
      expect(JSON.parse(response.body).code).toBe('UPLOADS_PAUSED');
    });

    it('rate-limits uploads per user', async () => {
      const signup = await signupUser();
      await redis.set(`ratelimit:upload:user:${signup.userId}:min`, '10', 'EX', 60);
      const response = await upload(signup.accessToken);
      expect(response.statusCode).toBe(429);
      expect(JSON.parse(response.body).code).toBe('RATE_LIMIT_EXCEEDED');
    });
  });

  describe('Proxy', () => {
    it('returns 401 without JWT on proxied route', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/v1/pgs',
      });
      expect(response.statusCode).toBe(401);
    });

    it('returns 403 for CUSTOMER on admin route', async () => {
      const signup = await signupUser();
      const response = await app.inject({
        method: 'POST',
        url: '/v1/admin/pg',
        headers: authHeader(signup.accessToken),
        payload: {},
      });
      expect(response.statusCode).toBe(403);
    });

    it('returns 403 PROFILE_INCOMPLETE when browsing without profile', async () => {
      const signup = await signupUser();
      mockProfileGate(signup.userId, false);

      const response = await app.inject({
        method: 'GET',
        url: '/v1/pgs',
        headers: authHeader(signup.accessToken),
      });
      expect(response.statusCode).toBe(403);
      expect(JSON.parse(response.body).code).toBe('PROFILE_INCOMPLETE');
      expect(nock.isDone()).toBe(true);
    });

    it('allows GET /v1/users/me without complete profile', async () => {
      const signup = await signupUser();
      nock(USER_BASE)
        .get('/v1/users/me')
        .matchHeader(USER_ID_HEADER, signup.userId)
        .reply(404, { code: 'PROFILE_NOT_FOUND' });

      const response = await app.inject({
        method: 'GET',
        url: '/v1/users/me',
        headers: authHeader(signup.accessToken),
      });
      expect(response.statusCode).toBe(404);
      expect(nock.isDone()).toBe(true);
    });

    it('proxies with injected identity headers', async () => {
      const signup = await signupUser();
      mockProfileGate(signup.userId, true);
      nock(PG_BASE)
        .get('/v1/pgs')
        .matchHeader(INTERNAL_SERVICE_KEY_HEADER, INTERNAL_KEY)
        .matchHeader(USER_ID_HEADER, signup.userId)
        .matchHeader(USER_ROLE_HEADER, 'CUSTOMER')
        .reply(200, { content: [], totalElements: 0 });

      const response = await app.inject({
        method: 'GET',
        url: '/v1/pgs',
        headers: authHeader(signup.accessToken),
      });
      expect(response.statusCode).toBe(200);
      expect(nock.isDone()).toBe(true);
    });

    it('strips spoofed identity headers from client', async () => {
      const signup = await signupUser();
      mockProfileGate(signup.userId, true);
      nock(PG_BASE)
        .get('/v1/pgs')
        .matchHeader(USER_ID_HEADER, signup.userId)
        .reply(200, { content: [] });

      await app.inject({
        method: 'GET',
        url: '/v1/pgs',
        headers: {
          ...authHeader(signup.accessToken),
          [USER_ID_HEADER]: '00000000-0000-0000-0000-000000000000',
          [INTERNAL_SERVICE_KEY_HEADER]: 'spoofed',
        },
      });
      expect(nock.isDone()).toBe(true);
    });

    it('rejects admin phone search query param', async () => {
      const signup = await signupUser(PHONE_A);
      await prisma.userAuth.update({
        where: { userId: signup.userId },
        data: { role: 'ADMIN' },
      });
      const refreshed = await app.inject({
        method: 'POST',
        url: '/v1/auth/refresh',
        payload: { refreshToken: signup.refreshToken },
      });
      const adminAccess = JSON.parse(refreshed.body).accessToken;

      const response = await app.inject({
        method: 'GET',
        url: `/v1/admin/users?phoneNumber=${PHONE_A}`,
        headers: authHeader(adminAccess),
      });
      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.code).toBe('VALIDATION_ERROR');
    });

    it('writes admin audit log on successful PG create', async () => {
      const signup = await signupUser(PHONE_A);
      await prisma.userAuth.update({
        where: { userId: signup.userId },
        data: { role: 'ADMIN' },
      });
      mockProfileGate(signup.userId, true);
      const pgId = '550e8400-e29b-41d4-a716-446655440099';
      nock(PG_BASE)
        .post('/v1/admin/pg')
        .reply(201, { pgId });

      const tokens = jwtService.signAccessToken(signup.userId, 'ADMIN');
      const response = await app.inject({
        method: 'POST',
        url: '/v1/admin/pg',
        headers: authHeader(tokens.accessToken),
        payload: { pgName: 'Test PG' },
      });
      expect(response.statusCode).toBe(201);

      const audit = await prisma.adminAuditLog.findFirst({
        where: { action: 'PG_CREATE' },
      });
      expect(audit?.entityId).toBe(pgId);
      expect(audit?.adminId).toBe(signup.userId);
    });

    it('does not write audit log on downstream 4xx', async () => {
      const signup = await signupUser(PHONE_A);
      await prisma.userAuth.update({
        where: { userId: signup.userId },
        data: { role: 'ADMIN' },
      });
      mockProfileGate(signup.userId, true);
      nock(PG_BASE).post('/v1/admin/pg').reply(400, { code: 'VALIDATION_ERROR' });

      const tokens = jwtService.signAccessToken(signup.userId, 'ADMIN');
      await app.inject({
        method: 'POST',
        url: '/v1/admin/pg',
        headers: authHeader(tokens.accessToken),
        payload: {},
      });

      const count = await prisma.adminAuditLog.count();
      expect(count).toBe(0);
    });
  });

  describe('GET /health/ready', () => {
    it('passes when Postgres and Redis are up', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/health/ready',
      });
      expect(response.statusCode).toBe(200);
    });
  });

  describe('OpenAPI /docs', () => {
    it('serves Swagger UI at /docs', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/docs',
      });
      expect(response.statusCode).toBe(200);
      expect(response.headers['content-type']).toMatch(/html/);
    });

    it('serves aggregated OpenAPI JSON at /docs-json', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/docs-json',
      });
      expect(response.statusCode).toBe(200);
      const body = response.json() as {
        openapi: string;
        paths: Record<string, unknown>;
      };
      expect(body.openapi).toMatch(/^3\.1\./);
      expect(body.paths['/v1/auth/otp/send']).toBeDefined();
      expect(body.paths['/v1/users/me']).toBeDefined();
      expect(body.paths['/v1/media/upload']).toBeDefined();
      expect(body.paths['/v1/pgs']).toBeDefined();
      expect(body.paths['/v1/cities']).toBeDefined();
    });
  });
});
