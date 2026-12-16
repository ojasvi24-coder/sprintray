import crypto from "node:crypto";

// Signed session token: base64url(payload).hmac. Demo auth only (see DECISIONS.md #12).
const secret = () => {
  const s = process.env.SESSION_SECRET;
  if (!s && process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET must be set in production");
  return s ?? "dev-only-secret-not-for-production";
};
const b64 = (b: Buffer | string) => Buffer.from(b).toString("base64url");
const mac = (p: string, key: string) => crypto.createHmac("sha256", key).update(p).digest("base64url");

export function signToken(userId: string, ttlMs = 12 * 3600_000, key = secret(), now = Date.now()) {
  const p = b64(JSON.stringify({ u: userId, exp: now + ttlMs }));
  return `${p}.${mac(p, key)}`;
}
export function verifyToken(token: string | undefined, key = secret(), now = Date.now()): string | null {
  if (!token) return null;
  const [p, m] = token.split(".");
  if (!p || !m) return null;
  const expected = Buffer.from(mac(p, key)), got = Buffer.from(m);
  if (expected.length !== got.length || !crypto.timingSafeEqual(expected, got)) return null;
  try { const { u, exp } = JSON.parse(Buffer.from(p, "base64url").toString()); return exp > now ? u : null; } catch { return null; }
}
