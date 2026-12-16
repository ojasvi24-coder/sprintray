import { NextResponse, type NextRequest } from "next/server";
import { refreshToken, MAX_SESSION_MS } from "@/auth/token";

// Session gate and idle timeout. Each request by a live session pushes the idle deadline out.
// Authorization is still checked server side, per permission, in the data layer.
export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  // Cron routes check their own bearer secret.
  const open = pathname.startsWith("/login") || pathname.startsWith("/_next") || pathname.startsWith("/imaging") || pathname === "/favicon.ico" || pathname === "/privacy" || pathname === "/credits" || pathname.startsWith("/api/v1/cron/");
  if (open) return NextResponse.next();
  const current = req.cookies.get("sp_session")?.value;
  const next = refreshToken(current);
  if (!next) {
    const res = pathname.startsWith("/api/")
      ? NextResponse.json({ error: "unauthenticated" }, { status: 401 })
      : NextResponse.redirect(new URL(current ? "/login?error=timeout" : "/login", req.url));
    if (current) res.cookies.delete("sp_session");
    return res;
  }
  const res = NextResponse.next();
  res.cookies.set("sp_session", next, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: MAX_SESSION_MS / 1000 });
  return res;
}
export const config = { matcher: ["/((?!_next/static|_next/image).*)"] };
