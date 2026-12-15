import { rateLimitIpKey } from './client-ip';

describe('rateLimitIpKey', () => {
  it('keeps IPv4 addresses as they are', () => {
    expect(rateLimitIpKey('203.0.113.7')).toBe('203.0.113.7');
  });

  it('groups IPv6 addresses by /64 so one customer cannot rotate limits', () => {
    const a = rateLimitIpKey('2001:db8:abcd:12::1');
    const b = rateLimitIpKey('2001:0db8:abcd:0012:ffff:ffff:ffff:fffe');
    expect(a).toBe('2001:db8:abcd:12::/64');
    expect(b).toBe(a);
    expect(rateLimitIpKey('2001:db8:abcd:13::1')).not.toBe(a);
  });

  it('handles compressed forms', () => {
    expect(rateLimitIpKey('::1')).toBe('0:0:0:0::/64');
    expect(rateLimitIpKey('fe80::')).toBe('fe80:0:0:0::/64');
  });
});
