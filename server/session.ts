import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

/** What the session cookie holds. Encrypted, so the browser can neither read nor change it. */
export interface Session {
  login: string;
  token: string;
  refreshToken?: string;
  /** Epoch ms when `token` expires. */
  expiresAt?: number;
}

/** Sign-in in progress: GitHub's device code stays on the server side of the browser. */
export interface DeviceState {
  deviceCode: string;
  expiresAt: number;
}

const key = (secret: string) => createHash('sha256').update(secret).digest();

/** AES-256-GCM: iv | tag | ciphertext, base64url. Tampering makes `open` return null. */
export function seal(data: unknown, secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(secret), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(data), 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url');
}

export function open<T>(value: string | undefined, secret: string): T | null {
  if (!value) return null;
  try {
    const raw = Buffer.from(value, 'base64url');
    const decipher = createDecipheriv('aes-256-gcm', key(secret), raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    return JSON.parse(
      Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8'),
    ) as T;
  } catch {
    return null;
  }
}

export const SESSION_COOKIE = 'tsh_session';
export const DEVICE_COOKIE = 'tsh_device';
/** The refresh token lasts 6 months; the cookie a little less, so a stale one is never sent. */
export const SESSION_MAX_AGE_S = 30 * 24 * 3600;

export function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (header ?? '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

/** HttpOnly (no script can read it), SameSite=Lax (not sent on cross-site POSTs), Secure on https. */
export function cookie(name: string, value: string, maxAgeS: number, secure: boolean): string {
  return [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/api',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeS}`,
    ...(secure ? ['Secure'] : []),
  ].join('; ');
}
