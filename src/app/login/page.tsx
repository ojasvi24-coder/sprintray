import { DEMO_USERS, demoMode } from "@/lib/demo";
import { roleLabel, type Role } from "@/lib/permissions";
import { btnPrimary } from "@/components/ui";
import { login, signInAs } from "./actions";

export const dynamic = "force-dynamic";
const ROLE_COPY: Record<Role, string> = {
  DENTIST: "Chairside view: chart, plan, approve.", HYGIENIST: "Chart, notes and hygiene visits.", FRONT_DESK: "Schedule, check-in, same-day risk.",
  LAB_TECH: "Print queue, wash, cure, QC.", ADMIN: "Billing, claims, audit log.",
};
const ERRORS: Record<string, string> = { timeout: "You were signed out after a period of inactivity.", credentials: "That email and password do not match." };

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const error = ERRORS[(await searchParams).error ?? ""];
  const field = "mt-1 block w-full min-h-11 rounded-sm border border-line bg-raised px-3";
  return (
    <main className="mx-auto max-w-3xl p-6">
      <p className="text-sm text-muted">SprintRay Practice <span className="ml-1 rounded-sm border border-line px-1.5 py-0.5 text-xs">Concept prototype</span></p>
      <h1 className="text-[32px] font-bold mt-1">{demoMode() ? "Pick a role to start the demo" : "Sign in"}</h1>
      {error && <p role="status" className="mt-4 rounded-sm border border-warn px-3 py-2 text-sm">{error}</p>}
      {demoMode() && (
        <>
          <p className="text-muted mt-2">Demo accounts are fictional staff.</p>
          <ul className="mt-6 grid gap-3 sm:grid-cols-2">
            {DEMO_USERS.map((u) => (
              <li key={u.key}>
                <form action={signInAs}>
                  <input type="hidden" name="user" value={u.key} />
                  <button className="w-full min-h-11 text-left rounded-md border border-line bg-raised p-4 transition-colors duration-200 hover:border-fg focus-visible:border-fg">
                    <span className="block font-medium">{u.name}</span>
                    <span className="block text-sm text-muted">{roleLabel(u.role)}</span>
                    <span className="block text-sm text-muted mt-1">{ROLE_COPY[u.role]}</span>
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </>
      )}
      <form action={login} className="mt-8 max-w-sm space-y-3">
        <h2 className="font-medium">Sign in with email</h2>
        <label className="block text-sm">Email<input name="email" type="email" required autoComplete="username" className={field} /></label>
        <label className="block text-sm">Password<input name="password" type="password" required autoComplete="current-password" className={field} /></label>
        <button className={btnPrimary}>Sign in</button>
      </form>
    </main>
  );
}
