import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "@/auth.config";
import { can, routePermission } from "@/lib/permissions";

const { auth } = NextAuth(authConfig);
const OPEN = ["/login", "/signup", "/invite", "/api/auth", "/_next", "/imaging", "/favicon.ico", "/privacy", "/credits", "/about", "/portal", "/api/v1/portal/", "/api/v1/cron/"]; // cron checks its own secret
const FORBIDDEN = `<!doctype html><html lang="en"><meta charset="utf-8"><title>403</title><body style="font-family:system-ui;padding:2rem"><h1>403</h1><p>Your role cannot open this page.</p><p><a href="/">Back to your home screen</a></p>`;

// Session gate, plus a real 403 for whole sections a role may not open. The data layer checks every call again.
export default auth((req) => {
  const { pathname } = req.nextUrl;
  if (OPEN.some((p) => pathname.startsWith(p))) return NextResponse.next();
  const api = pathname.startsWith("/api/");
  const user = req.auth?.user;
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
});
export const config = { matcher: ["/((?!_next/static|_next/image).*)"] };
