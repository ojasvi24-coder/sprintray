import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { users } from "@/db/schema";
import { signToken, verifyToken, MAX_SESSION_MS } from "./token";
import type { Actor } from "./audit";
import type { Role } from "./permissions";

export const COOKIE = "sp_session";

export async function getActor(): Promise<(Actor & { homePath: string }) | null> {
  const uid = verifyToken((await cookies()).get(COOKIE)?.value);
  if (!uid) return null;
  const [u] = await getDb().select().from(users).where(eq(users.id, uid));
  return u ? { id: u.id, name: u.name, role: u.role as Role, homePath: u.homePath } : null;
}

export async function startSession(userId: string) {
  (await cookies()).set(COOKIE, signToken(userId), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: MAX_SESSION_MS / 1000 });
}
export async function endSession() { (await cookies()).delete(COOKIE); }

/** For pages: a missing or invalid session redirects to login instead of crashing. */
export async function requireActor() {
  const a = await getActor();
  if (!a) redirect("/login");
  return a;
}
