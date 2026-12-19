"use server";
import { redirect } from "next/navigation";
import { AuthError } from "next-auth";
import { signIn } from "@/auth";
import { acceptInvitation } from "@/modules/org/signup";
import { ValidationError } from "@/server/validate";

export type FormState = { error: string | null };

export async function accept(token: string, _prev: FormState, formData: FormData): Promise<FormState> {
  let done: { email: string; homePath: string };
  const password = String(formData.get("password") ?? "");
  try { done = await acceptInvitation(token, { name: formData.get("name"), password }); }
  catch (e) { if (e instanceof ValidationError) return { error: e.message }; throw e; }
  try { await signIn("credentials", { email: done.email, password, redirectTo: done.homePath }); }
  catch (e) { if (e instanceof AuthError) redirect("/login"); throw e; }
  return { error: null };
}
