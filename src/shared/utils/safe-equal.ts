import { timingSafeEqual } from 'crypto';

// Constant-time comparison to avoid leaking secrets through response timing
export function safeEqual(received: string, expected: string) {
  const receivedBytes = Buffer.from(received);
  const expectedBytes = Buffer.from(expected);
  return (
    receivedBytes.length === expectedBytes.length && timingSafeEqual(receivedBytes, expectedBytes)
  );
}
