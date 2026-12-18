import { createHmac, timingSafeEqual } from "node:crypto";

/** A signed, short-lived token naming one patient. The only thing the portal bot ever uses to find data. */
const TTL_MS = 30 * 60_000;
const secret = () => process.env.AUTH_SECRET || "dev-only-portal-secret";
const sign = (p: string) => createHmac("sha256", secret()).update(`portal:${p}`).digest("base64url");

export function issueToken(patientId: string, now = Date.now()): string {
  const payload = Buffer.from(JSON.stringify({ p: patientId, e: now + TTL_MS })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}
export function readToken(token: string | undefined | null, now = Date.now()): string | null {
  if (!token) return null;
  const [payload, mac] = token.split(".");
  if (!payload || !mac) return null;
  const want = Buffer.from(sign(payload)), got = Buffer.from(mac);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const { p, e } = JSON.parse(Buffer.from(payload, "base64url").toString()) as { p: string; e: number };
    return typeof p === "string" && typeof e === "number" && e > now ? p : null;
  } catch { return null; }
}
export const PORTAL_COOKIE = "sp_portal";
export const PORTAL_TTL_S = TTL_MS / 1000;
