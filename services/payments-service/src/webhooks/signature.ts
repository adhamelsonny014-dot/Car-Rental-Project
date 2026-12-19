import { createHmac, timingSafeEqual } from 'node:crypto';

/** HMAC-SHA256 of the raw body, as lowercase hex. This is the value of the x-signature header. */
export const sign = (secret: string, rawBody: string | Buffer): string => createHmac('sha256', secret).update(rawBody).digest('hex');

export function verifySignature(secret: string, header: string | undefined, rawBody: Buffer | undefined): boolean {
  if (!secret || !header || !rawBody || !/^[a-f0-9]{64}$/.test(header)) return false;
  return timingSafeEqual(Buffer.from(sign(secret, rawBody), 'hex'), Buffer.from(header, 'hex'));
}
