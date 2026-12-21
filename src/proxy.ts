import NextAuth from "next-auth";
import { getToken } from "next-auth/jwt";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { authConfig } from "@/auth.config";
import { can, routePermission, type Role } from "@/lib/permissions";

const { auth } = NextAuth(authConfig);
const OPEN = ["/login", "/signup", "/invite", "/api/auth", "/_next", "/imaging", "/video", "/favicon.ico", "/privacy", "/credits", "/about", "/portal", "/api/v1/portal/", "/api/v1/cron/"]; // cron checks its own secret
const FORBIDDEN = `<!doctype html><html lang="en" data-theme="dark" style="color-scheme:dark;background:#0D0A0A"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>403</title><body style="margin:0;font-family:system-ui,sans-serif;padding:2rem;background:#0D0A0A;color:#F4EDEA"><h1>403</h1><p>Your role cannot open this page.</p><p><a href="/" style="color:#FF6B80">Back to your home screen</a></p>`;

type Gate = { role: Parameters<typeof can>[0] } | null;
function gate(req: NextRequest, user: Gate) {
  const { pathname } = req.nextUrl;
  if (OPEN.some((p) => pathname.startsWith(p))) return NextResponse.next();
  const api = pathname.startsWith("/api/");
  if (!user) {
    if (api) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
    const stale = req.cookies.getAll().some((c) => c.name.endsWith("authjs.session-token"));
    return NextResponse.redirect(new URL(stale ? "/login?error=timeout" : "/login", req.url));
  }
  const need = routePermission(pathname);
  if (need && !can(user.role, need)) {
    return api
      ? NextResponse.json({ error: "forbidden" }, { status: 403 })
      : new NextResponse(FORBIDDEN, { status: 403, headers: { "content-type": "text/html; charset=utf-8" } });
  }
  return NextResponse.next();
}

// Session gate, plus a real 403 for whole sections a role may not open. The data layer checks every call again.
// Page loads renew the idle timeout by reissuing the cookie. Background requests (link prefetches, router fetches, API polls)
// only read it: a late answer to one of those must never overwrite the cookie a role switch or sign-in just set.
const renewing = auth((req) => gate(req, req.auth?.user ? { role: req.auth.user.role } : null));
const MAX_SESSION_MS = 12 * 3600_000;

async function readOnly(req: NextRequest) {
  const secure = req.cookies.has("__Secure-authjs.session-token");
  const token = await getToken({ req, secret: process.env.AUTH_SECRET, secureCookie: secure });
  const live = token && Date.now() - Number(token.loginAt ?? 0) <= MAX_SESSION_MS && typeof token.exp === "number" && token.exp * 1000 > Date.now();
  return gate(req, live ? { role: token.role as Role } : null);
}

// Only a real page load (the browser says its destination is a document) renews the cookie. Router prefetches and fetches say "empty",
// and Next hides its own prefetch headers from the proxy, so the browser's own header is what tells them apart.
// A page the user keeps open renews through ActivityPing instead.
const renews = (req: NextRequest) => {
  if (req.nextUrl.pathname.startsWith("/api/")) return false;
  const dest = req.headers.get("sec-fetch-dest");
  return dest === "document" || (dest === null && !req.headers.has("rsc"));
};

export default function proxy(req: NextRequest, ev: NextFetchEvent) {
  return !renews(req) ? readOnly(req) : (renewing as unknown as (r: NextRequest, e: NextFetchEvent) => Promise<Response>)(req, ev);
}
export const config = { matcher: ["/((?!_next/static|_next/image).*)"] };
