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
