import { isCanonicalPath } from './jwt-auth.guard';

describe('isCanonicalPath', () => {
  it.each(['/v1/users/me', '/v1/admin/pg', '/health'])('accepts %s', (p) => {
    expect(isCanonicalPath(p)).toBe(true);
  });

  it.each([
    '/v1/%61dmin/pg',
    '/v1/owner/%2e%2e/admin/pg',
    '/v1/pgs/../admin/users',
    '/v1//admin/pg',
    '/v1/users/.',
    '/v1\\admin',
  ])('rejects %s', (p) => {
    expect(isCanonicalPath(p)).toBe(false);
  });
});
