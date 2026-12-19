"use client";
import { useActionState } from "react";
import { btnPrimary } from "@/components/ui";
import { accept, type FormState } from "./actions";

export function AcceptForm({ token, email }: { token: string; email: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(accept.bind(null, token), { error: null });
  const field = "mt-1 block w-full min-h-11 rounded-sm border border-line bg-raised px-3";
  return (
    <form action={action} className="mt-6 space-y-3 max-w-md">
      <p className="text-sm text-muted">Your sign-in email will be <strong className="text-fg">{email}</strong>.</p>
      <label className="block text-sm">Your name<input name="name" required minLength={2} maxLength={80} autoComplete="name" className={field} /></label>
      <label className="block text-sm">Choose a password<input name="password" type="password" required minLength={12} autoComplete="new-password" className={field} /></label>
      <p className="text-xs text-muted">At least 12 characters.</p>
      {state.error && <p role="alert" className="rounded-sm border border-danger px-3 py-2 text-sm text-danger">{state.error}</p>}
      <button disabled={pending} className={btnPrimary}>{pending ? "Joining..." : "Join the practice"}</button>
    </form>
  );
}
