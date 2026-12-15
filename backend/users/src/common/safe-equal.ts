import { createHash, timingSafeEqual } from 'crypto';

/** Constant-time string comparison for shared secrets. */
export function safeEqual(a: unknown, b: string): boolean {
  if (typeof a !== 'string') {
    return false;
  }
  const ha = createHash('sha256').update(a).digest();
  const hb = createHash('sha256').update(b).digest();
  return timingSafeEqual(ha, hb);
}
