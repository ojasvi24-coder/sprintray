export const VISITOR_COOKIE = "sr_vid";

/** The demo visitor's id from their cookie, or null when there is no request (tests, scripts) or no cookie yet. */
export async function visitorId(): Promise<string | null> {
  try {
    const { cookies } = await import("next/headers");
    const v = (await cookies()).get(VISITOR_COOKIE)?.value;
    return v && /^[A-Za-z0-9_-]{8,64}$/.test(v) ? v : null;
  } catch { return null; }
}

/** Gives a new visitor an id the first time they sign in. Call from a server action. */
export async function ensureVisitor(): Promise<void> {
  try {
    const { cookies } = await import("next/headers");
    const jar = await cookies();
    if (jar.get(VISITOR_COOKIE)?.value) return;
    const id = crypto.randomUUID().replace(/-/g, "");
    jar.set(VISITOR_COOKIE, id, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30, secure: process.env.NODE_ENV === "production" });
  } catch { /* outside a request */ }
}
