import crypto from "node:crypto";
import * as jose from "jose";
import { env } from "../lib/env";
import { randomToken } from "./security";

const B32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32_ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of clean) {
    const idx = B32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateTwoFactorSecret(): string {
  return base32Encode(crypto.randomBytes(20));
}

function hotp(secretB32: string, counter: number): string {
  const key = base32Decode(secretB32);
  const buf = Buffer.alloc(8);
  const high = Math.floor(counter / 0x100000000);
  const low = counter >>> 0;
  buf.writeUInt32BE(high, 0);
  buf.writeUInt32BE(low, 4);
  const hmac = crypto.createHmac("sha1", key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code = ((hmac[offset] & 0x7f) << 24) | ((hmac[offset + 1] & 0xff) << 16) | ((hmac[offset + 2] & 0xff) << 8) | (hmac[offset + 3] & 0xff);
  return String(code % 1_000_000).padStart(6, "0");
}

export function totpAt(secretB32: string, timestampMs: number): string {
  return hotp(secretB32, Math.floor(timestampMs / 1000 / 30));
}

export function verifyTotp(code: string, secretB32: string | null | undefined, window = 1): boolean {
  if (!secretB32) return false;
  const clean = code.replace(/\s+/g, "");
  if (!/^\d{6}$/.test(clean)) return false;
  const nowStep = Math.floor(Date.now() / 1000 / 30);
  for (let w = -window; w <= window; w++) {
    const expected = hotp(secretB32, nowStep + w);
    if (crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(clean))) return true;
  }
  return false;
}

export function buildOtpauthUrl(email: string, secretB32: string): string {
  const label = encodeURIComponent(`PARAMIS:${email}`);
  return `otpauth://totp/${label}?secret=${secretB32}&issuer=PARAMIS&algorithm=SHA1&digits=6&period=30`;
}

function challengeSecret() {
  return new TextEncoder().encode(env.appSecret || "paramis-local-secret-fallback");
}

export async function signTwoFactorChallenge(userId: number): Promise<string> {
  // Note: deliberately uses `uid` (NOT `unionId`) and short 5m expiry so this token
  // can NEVER be accepted as a regular session cookie by verifySessionToken.
  return new jose.SignJWT({ uid: userId, purpose: "2fa_pending", jti: randomToken(8) })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(challengeSecret());
}

export async function verifyTwoFactorChallenge(token: string): Promise<number | null> {
  try {
    const { payload } = await jose.jwtVerify(token, challengeSecret(), { algorithms: ["HS256"] });
    if (payload.purpose !== "2fa_pending" || typeof payload.uid !== "number") return null;
    return payload.uid;
  } catch {
    return null;
  }
}
