"use server";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { AuthError } from "next-auth";
import { signIn } from "@/auth";
import { createPractice } from "@/modules/org/signup";
import { RateLimiter } from "@/modules/portal/rateLimit";
import { ValidationError } from "@/server/validate";

const limiter = new RateLimiter(5, 60 * 60_000); // sign-ups per client per hour

export type FormState = { error: string | null };

export async function signup(_prev: FormState, formData: FormData): Promise<FormState> {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!limiter.take(ip)) return { error: "Too many sign-ups from this connection. Try again in an hour." };
  const input = Object.fromEntries(["practiceName", "timeZone", "name", "email", "password"].map((k) => [k, String(formData.get(k) ?? "")]));
  try { await createPractice(input); }
  catch (e) { if (e instanceof ValidationError) return { error: e.message }; throw e; }
  try { await signIn("credentials", { email: input.email, password: input.password, redirectTo: "/setup" }); }
  catch (e) { if (e instanceof AuthError) redirect("/login"); throw e; }
  return { error: null };
}
