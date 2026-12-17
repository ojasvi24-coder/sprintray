"use server";
import { redirect } from "next/navigation";
import { AuthError } from "next-auth";
import { z } from "zod";
import { signIn, signOut } from "@/auth";
import { DEMO_PASSWORD, DEMO_USERS, demoMode } from "@/lib/demo";

const demoKey = z.enum(DEMO_USERS.map((u) => u.key) as [string, ...string[]]);

async function enter(email: string, password: string, redirectTo: string) {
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

export async function logout() { await signOut({ redirectTo: "/login" }); }
