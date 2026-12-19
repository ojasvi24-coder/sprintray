"use client";
import { useActionState } from "react";
import { btnPrimary } from "@/components/ui";
import { signup, type FormState } from "./actions";

export function SignupForm({ zones, defaultZone }: { zones: string[]; defaultZone: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(signup, { error: null });
  const field = "mt-1 block w-full min-h-11 rounded-sm border border-line bg-raised px-3";
  return (
    <form action={action} className="mt-6 space-y-3 max-w-md">
      <label className="block text-sm">Practice name<input name="practiceName" required minLength={2} maxLength={80} autoComplete="organization" className={field} /></label>
      <label className="block text-sm">Time zone
        <select name="timeZone" defaultValue={defaultZone} className={field}>{zones.map((z) => <option key={z} value={z}>{z.replace(/_/g, " ")}</option>)}</select>
      </label>
      <label className="block text-sm">Your name<input name="name" required minLength={2} maxLength={80} autoComplete="name" className={field} /></label>
      <label className="block text-sm">Work email<input name="email" type="email" required autoComplete="username" className={field} /></label>
      <label className="block text-sm">Password<input name="password" type="password" required minLength={12} autoComplete="new-password" aria-describedby="pw-hint" className={field} /></label>
      <p id="pw-hint" className="text-xs text-muted">At least 12 characters. A long phrase is easier to remember than symbols.</p>
      {state.error && <p role="alert" className="rounded-sm border border-danger px-3 py-2 text-sm text-danger">{state.error}</p>}
      <button disabled={pending} className={btnPrimary}>{pending ? "Creating your practice..." : "Create practice"}</button>
    </form>
  );
}
