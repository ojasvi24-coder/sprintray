"use server";
import { redirect } from "next/navigation";
import { AuthError } from "next-auth";
import { z } from "zod";
import { signIn, signOut } from "@/auth";
import { DEMO_PASSWORD, DEMO_USERS, demoMode } from "@/lib/demo";
import { resolveSwitch } from "@/server/demoAccounts";
import { getActor } from "@/server/session";
import { runWithPractice } from "@/server/tenancy";
import { ValidationError } from "@/server/validate";
import { ensureVisitor } from "@/server/visitor";

const demoKey = z.enum(DEMO_USERS.map((u) => u.key) as [string, ...string[]]);

async function enter(email: string, password: string, redirectTo: string) {
  await ensureVisitor();
  try { await signIn("credentials", { email, password, redirectTo }); }
  catch (e) {
    if (e instanceof AuthError) redirect("/login?error=credentials");
    throw e; // the success redirect is thrown too
  }
}

export async function login(formData: FormData) {
  await enter(String(formData.get("email") ?? "").trim(), String(formData.get("password") ?? ""), "/");
}

/** Demo only: one click signs in as the seeded user for a role. */
export async function signInAs(formData: FormData) {
  const key = demoKey.safeParse(formData.get("user"));
  if (!demoMode() || !key.success) redirect("/login");
  const u = DEMO_USERS.find((x) => x.key === key.data)!;
  await enter(u.email, DEMO_PASSWORD, u.homePath);
}

/** Demo only: switch to a provider or role of the practice you are signed in to. Works for practices created in setup. */
export async function switchRole(formData: FormData) {
  const key = String(formData.get("option") ?? "");
  const actor = await getActor();
  if (!demoMode() || !actor) redirect("/login");
  let target: { email: string; homePath: string };
  try { target = await resolveForActor(actor.id, key); }
  catch (e) { if (e instanceof ValidationError) redirect(`/login?error=switch`); throw e; }
  await enter(target.email, DEMO_PASSWORD, await landingFor(target, String(formData.get("from") ?? "")));
}

const ROLE_HOMES = new Set(["/dentist", "/front-desk", "/lab", "/manager", "/"]);

/** Stay on the same page when the new role may view it; otherwise go to that role's home. */
async function landingFor(target: { email: string; homePath: string }, from: string) {
  if (!from.startsWith("/") || from.startsWith("//") || from.includes("\\") || ROLE_HOMES.has(from) || from.startsWith("/login")) return target.homePath;
  const { getDb } = await import("@/server/db");
  const u = await getDb().user.findFirst({ where: { email: target.email }, select: { role: true } });
  if (!u) return target.homePath;
  const { can, routePermission } = await import("@/lib/permissions");
  const need = routePermission(from.split("?")[0]);
  const detail = /^\/(patients|claims)\/[^/]+/.test(from) ? "patient.read" : null; // chart and claim pages need patient or billing access
  const claim = from.startsWith("/claims") ? "billing.read" : null;
  const perm = claim ?? detail ?? need;
  return !perm || can(u.role as import("@/lib/permissions").Role, perm) ? from : target.homePath;
}

async function resolveForActor(userId: string, key: string) {
  const { getDb } = await import("@/server/db");
  const me = await getDb().user.findUniqueOrThrow({ where: { id: userId }, select: { practiceId: true } });
  return runWithPractice(me.practiceId, () => resolveSwitch(me.practiceId, key));
}

export async function logout() { await signOut({ redirectTo: "/login" }); }
