import { isIP } from 'node:net';
import type { FastifyRequest } from 'fastify';

export function normalizeIp(raw: string | undefined): string | null {
  if (!raw) {
    return null;
  }
  const trimmed = raw.trim();
  if (trimmed.startsWith('::ffff:')) {
    const v4 = trimmed.slice(7);
    return isIP(v4) === 4 ? v4 : null;
  }
  return isIP(trimmed) ? trimmed : null;
}

/** Requires Fastify trustProxy (§12.7.1). NEVER use x-forwarded-for.split(',')[0]. */
export function getClientIp(req: FastifyRequest): string {
  const fromFastify = normalizeIp(req.ip);
  if (fromFastify) {
    return fromFastify;
  }
  const socketIp = normalizeIp(req.socket.remoteAddress);
  if (socketIp) {
    return socketIp;
  }
  return '0.0.0.0';
}

/**
 * The identity used for per-IP rate limits. One IPv6 customer usually owns a
 * whole /64 (18 quintillion addresses), so counting single IPv6 addresses
 * would let one attacker rotate through fresh limits forever. IPv4 addresses
 * are used as-is.
 */
export function rateLimitIpKey(ip: string): string {
  if (isIP(ip) !== 6) {
    return ip;
  }
  return `${expandIpv6(ip).slice(0, 4).join(':')}::/64`;
}

function expandIpv6(ip: string): string[] {
  const [head = '', tail] = ip.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  // An embedded IPv4 tail (::ffff:1.2.3.4) counts as two groups.
  const groups = (parts: string[]) =>
    parts.reduce((n, part) => n + (part.includes('.') ? 2 : 1), 0);
  const fill =
    tail === undefined ? [] : Array(8 - groups(left) - groups(right)).fill('0');
  return [...left, ...fill, ...right].map((g) =>
    g.includes('.') ? g : (parseInt(g, 16) || 0).toString(16),
  );
}
