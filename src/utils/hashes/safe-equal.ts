import { timingSafeEqual } from 'crypto';

// Constant-time comparison to avoid leaking secrets through response timing
export function safeEqual(a: string, b: string) {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}
