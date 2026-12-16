"use server";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { users } from "@/db/schema";
import { startSession, endSession } from "@/auth/session";
import { audit } from "@/auth/audit";
import type { Role } from "@/auth/permissions";

// Demo auth: one-click sign in as a seeded fictional staff member. Not production auth (DECISIONS.md #12).
export async function loginAs(formData: FormData) {
  const uid = String(formData.get("userId") ?? "");
  const [u] = await getDb().select().from(users).where(eq(users.id, uid));
  if (!u) redirect("/login?error=unknown");
  await startSession(u.id);
  await audit(getDb(), { id: u.id, role: u.role as Role, name: u.name }, "login", "session");
  redirect(u.homePath);
}
export async function logout() { await endSession(); redirect("/login"); }
