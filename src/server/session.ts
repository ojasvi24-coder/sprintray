import { redirect } from "next/navigation";
import { auth } from "@/auth";
import type { Actor } from "./audit";
import { getDb } from "./db";

/** The signed-in user. The role is read from the database each time, so a role change applies at once. */
export async function getActor(): Promise<(Actor & { homePath: string }) | null> {
  const uid = (await auth())?.user?.id;
  if (!uid) return null;
  const u = await getDb().user.findUnique({ where: { id: uid } });
  return u && u.active !== false ? { id: u.id, name: u.name, role: u.role, homePath: u.homePath } : null;
}

export async function requireActor() {
  const a = await getActor();
  if (!a) redirect("/login");
  return a;
}
