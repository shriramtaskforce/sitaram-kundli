/** AES-256-GCM field encryption. Keys come from the environment, never from the database. */
import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export function encrypt(plain: string, key: Buffer, aad: string): Buffer {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, iv);
  c.setAAD(Buffer.from(aad));
  const body = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]);
}

export function decrypt(blob: Buffer, key: Buffer, aad: string): string {
  const d = createDecipheriv('aes-256-gcm', key, blob.subarray(0, 12), { authTagLength: 16 });
  d.setAAD(Buffer.from(aad));
  d.setAuthTag(blob.subarray(12, 28));
  return Buffer.concat([d.update(blob.subarray(28)), d.final()]).toString('utf8');
}

const sign = (data: string, secret: string) => createHmac('sha256', secret).update(data).digest('base64url');

export function signDownload(reportId: string, expiresAt: number, secret: string): string {
  return `${expiresAt}.${sign(`${reportId}.${expiresAt}`, secret)}`;
}

export function verifyDownload(reportId: string, token: string, secret: string, now = Date.now() / 1000): boolean {
  const [exp, mac] = token.split('.');
  if (!exp || !mac || Number(exp) < now) return false;
  const a = Buffer.from(mac), b = Buffer.from(sign(`${reportId}.${exp}`, secret));
  return a.length === b.length && timingSafeEqual(a, b);
}

export function encryptBytes(plain: Buffer, key: Buffer, aad: string): Buffer {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, iv);
  c.setAAD(Buffer.from(aad));
  const body = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]);
}

export function decryptBytes(blob: Buffer, key: Buffer, aad: string): Buffer {
  const d = createDecipheriv('aes-256-gcm', key, blob.subarray(0, 12), { authTagLength: 16 });
  d.setAAD(Buffer.from(aad));
  d.setAuthTag(blob.subarray(12, 28));
  return Buffer.concat([d.update(blob.subarray(28)), d.final()]);
}

export const hmac = (data: string, key: Buffer): string => createHmac('sha256', key).update(data).digest('hex');
