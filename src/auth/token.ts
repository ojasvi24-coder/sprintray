import crypto from "node:crypto";

// Signed session token: base64url(payload).hmac. Demo auth only (see DECISIONS.md #12).
// `exp` is the idle deadline and slides with activity; `max` is the absolute end of the session.
const secret = () => {
  const s = process.env.SESSION_SECRET;
  if (!s && process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET must be set in production");
  return s ?? "dev-only-secret-not-for-production";
};
const b64 = (b: Buffer | string) => Buffer.from(b).toString("base64url");
const mac = (p: string, key: string) => crypto.createHmac("sha256", key).update(p).digest("base64url");

export const IDLE_MS = Math.max(1, Number(process.env.IDLE_MINUTES) || 30) * 60_000;
export const MAX_SESSION_MS = 12 * 3600_000;

const encode = (body: { u: string; exp: number; max: number }, key: string) => { const p = b64(JSON.stringify(body)); return `${p}.${mac(p, key)}`; };

export function signToken(userId: string, ttlMs = IDLE_MS, key = secret(), now = Date.now()) {
  return encode({ u: userId, exp: now + ttlMs, max: now + Math.max(ttlMs, MAX_SESSION_MS) }, key);
}

function decode(token: string | undefined, key: string, now: number): { u: string; exp: number; max: number } | null {
  if (!token) return null;
  const [p, m] = token.split(".");
  if (!p || !m) return null;
  const expected = Buffer.from(mac(p, key)), got = Buffer.from(m);
  if (expected.length !== got.length || !crypto.timingSafeEqual(expected, got)) return null;
  try {
    const body = JSON.parse(Buffer.from(p, "base64url").toString());
    return body.exp > now && body.max > now ? body : null;
  } catch { return null; }
}

export const verifyToken = (token: string | undefined, key = secret(), now = Date.now()): string | null => decode(token, key, now)?.u ?? null;

/** A new token with the idle deadline pushed out, never past the absolute end. Null if the session is over. */
export function refreshToken(token: string | undefined, key = secret(), now = Date.now(), idleMs = IDLE_MS): string | null {
  const body = decode(token, key, now);
  return body ? encode({ u: body.u, exp: Math.min(now + idleMs, body.max), max: body.max }, key) : null;
}
