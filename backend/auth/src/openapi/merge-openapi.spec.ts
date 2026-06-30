import type { OpenAPIObject } from '@nestjs/swagger/dist/interfaces/open-api-spec.interface';
import { mergeOpenApiDocuments, shouldIncludePath } from './merge-openapi';

describe('shouldIncludePath', () => {
  it('excludes internal, health, and metrics paths', () => {
    expect(shouldIncludePath('/v1/users/me')).toBe(true);
    expect(shouldIncludePath('/internal/v1/media/batch')).toBe(false);
    expect(shouldIncludePath('/health')).toBe(false);
    expect(shouldIncludePath('/health/ready')).toBe(false);
    expect(shouldIncludePath('/metrics')).toBe(false);
  });
});

describe('mergeOpenApiDocuments', () => {
  const base: OpenAPIObject = {
    openapi: '3.1.0',
    info: { title: 'FindMyPG API', version: '1.0' },
    paths: {
      '/v1/auth/otp/send': {
        post: {
          operationId: 'sendOtp',
          tags: ['auth'],
          responses: { '200': { description: 'OK' } },
        },
      },
    },
    components: {
      securitySchemes: {
        bearer: { type: 'http', scheme: 'bearer' },
      },
      schemas: {
        OtpSendDto: { type: 'object' },
      },
    },
    tags: [{ name: 'auth' }],
  };

  const usersFragment: OpenAPIObject = {
    openapi: '3.1.0',
    info: { title: 'Users', version: '1.0' },
    paths: {
      '/v1/users/me': {
        get: {
          operationId: 'getMe',
          tags: ['users'],
          responses: { '200': { description: 'OK' } },
        },
      },
      '/internal/v1/users': {
        get: {
          operationId: 'internal',
          tags: ['internal'],
          responses: { '200': { description: 'OK' } },
        },
      },
      '/health': {
        get: {
          operationId: 'health',
          tags: ['health'],
          responses: { '200': { description: 'OK' } },
        },
      },
    },
    components: {
      schemas: {
        UserResponseDto: { type: 'object' },
      },
    },
    tags: [{ name: 'users' }],
  };

  it('merges client paths and filters internal paths', () => {
    const merged = mergeOpenApiDocuments(base, [
      { prefix: 'users', doc: usersFragment },
    ]);

    expect(Object.keys(merged.paths ?? {})).toEqual([
      '/v1/auth/otp/send',
      '/v1/users/me',
    ]);
  });

  it('prefixes downstream operationIds and adds bearer security', () => {
    const merged = mergeOpenApiDocuments(base, [
      { prefix: 'users', doc: usersFragment },
    ]);

    const getMe = merged.paths?.['/v1/users/me']?.get;
    expect(getMe?.operationId).toBe('users_getMe');
    expect(getMe?.security).toEqual([{ bearer: [] }]);
  });

  it('merges schemas and tags from fragments', () => {
    const merged = mergeOpenApiDocuments(base, [
      { prefix: 'users', doc: usersFragment },
    ]);

    expect(merged.components?.schemas).toMatchObject({
      OtpSendDto: { type: 'object' },
      UserResponseDto: { type: 'object' },
    });
    expect(merged.tags?.map((tag) => tag.name)).toEqual(['auth', 'users']);
  });
});
