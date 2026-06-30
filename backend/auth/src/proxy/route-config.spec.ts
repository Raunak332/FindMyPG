import {
  isExemptFromProfileGate,
  requiresCompleteProfile,
} from './route-config';

describe('profile gate routing', () => {
  const userId = '550e8400-e29b-41d4-a716-446655440000';

  it('exempts profile setup routes', () => {
    expect(isExemptFromProfileGate('POST', '/v1/users', userId)).toBe(true);
    expect(isExemptFromProfileGate('GET', '/v1/users/me', userId)).toBe(true);
    expect(
      isExemptFromProfileGate('GET', `/v1/users/${userId}`, userId),
    ).toBe(true);
    expect(isExemptFromProfileGate('POST', '/v1/media/upload', userId)).toBe(
      true,
    );
    expect(
      isExemptFromProfileGate('GET', '/v1/media/660e8400-e29b-41d4-a716-446655440001', userId),
    ).toBe(true);
  });

  it('requires profile for browse and admin routes', () => {
    expect(requiresCompleteProfile('GET', '/v1/pgs', userId)).toBe(true);
    expect(requiresCompleteProfile('GET', '/v1/pgs/search', userId)).toBe(true);
    expect(
      requiresCompleteProfile('GET', '/v1/pgs/660e8400-e29b-41d4-a716-446655440099', userId),
    ).toBe(true);
    expect(requiresCompleteProfile('GET', '/v1/cities', userId)).toBe(true);
    expect(requiresCompleteProfile('GET', '/v1/admin/users', userId)).toBe(true);
  });

  it('does not require profile for setup-only user routes', () => {
    expect(requiresCompleteProfile('POST', '/v1/users', userId)).toBe(false);
    expect(requiresCompleteProfile('GET', '/v1/users/me', userId)).toBe(false);
    expect(
      requiresCompleteProfile('PUT', `/v1/users/${userId}`, userId),
    ).toBe(true);
  });
});
