import { NextResponse, type NextRequest } from "next/server";

// Fast gate only: redirect to /login when there is no session cookie. Real verification and
// authorization happen server side in getActor() and per-permission checks on every route.
export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const open = pathname.startsWith("/login") || pathname.startsWith("/_next") || pathname.startsWith("/imaging") || pathname === "/favicon.ico" || pathname === "/privacy" || pathname === "/credits" || pathname.startsWith("/api/v1/cron/"); // cron routes check a bearer secret
  if (open) return NextResponse.next();
  if (!req.cookies.get("sp_session")) {
    if (pathname.startsWith("/api/")) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
    return NextResponse.redirect(new URL("/login", req.url));
  }
  return NextResponse.next();
}
export const config = { matcher: ["/((?!_next/static|_next/image).*)"] };
