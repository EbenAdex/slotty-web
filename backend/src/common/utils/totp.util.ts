import { createHmac, randomBytes } from 'crypto';
import { safeEqual } from './crypto.util';

/**
 * RFC 6238 TOTP (SHA-1, 6 digits, 30s step) - the format every authenticator
 * app supports. Implemented directly to avoid a dependency for ~40 lines.
 */
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const STEP_SECONDS = 30;
const DIGITS = 6;

export function generateTotpSecret(bytes = 20): string {
  const buf = randomBytes(bytes);
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(secret: string): Buffer {
  const clean = secret.replace(/=+$/, '').toUpperCase();
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const char of clean) {
    const idx = BASE32.indexOf(char);
    if (idx === -1) throw new Error('Invalid base32 secret');
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function generateTotp(secret: string, atMs = Date.now()): string {
  const counter = Math.floor(atMs / 1000 / STEP_SECONDS);
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac('sha1', base32Decode(secret)).update(msg).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);
  return String(binary % 10 ** DIGITS).padStart(DIGITS, '0');
}

/**
 * Returns the time step the code matched (current step +/- `window` to
 * tolerate clock drift), or null. Callers store the step to reject replays.
 */
export function matchTotpStep(secret: string, code: string, atMs = Date.now(), window = 1): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const current = Math.floor(atMs / 1000 / STEP_SECONDS);
  let matched: number | null = null;
  for (let i = -window; i <= window; i++) {
    // Evaluate every candidate so timing does not reveal which step matched.
    if (safeEqual(generateTotp(secret, atMs + i * STEP_SECONDS * 1000), code)) matched = current + i;
  }
  return matched;
}

export function verifyTotp(secret: string, code: string, atMs = Date.now(), window = 1): boolean {
  return matchTotpStep(secret, code, atMs, window) !== null;
}

export function buildOtpAuthUrl(secret: string, accountName: string, issuer = 'Slotty Admin'): string {
  const label = encodeURIComponent(`${issuer}:${accountName}`);
  return `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
}
