import Link from "next/link";
import { DEMO_USERS, demoMode } from "@/lib/demo";
import { roleLabel, type Role } from "@/lib/permissions";
import { btnPrimary } from "@/components/ui";
import { login, signInAs } from "./actions";

export const dynamic = "force-dynamic";
const ROLE_COPY: Record<Role, string> = {
  DENTIST: "Chairside view: chart, plan, approve.", HYGIENIST: "Chart, notes and hygiene visits.", FRONT_DESK: "Schedule, check-in, same-day risk.",
  LAB_TECH: "Print queue, wash, cure, QC.", ADMIN: "Billing, claims, audit log.",
};
const ERRORS: Record<string, string> = { timeout: "You were signed out after a period of inactivity.", credentials: "That email and password do not match.", switch: "That role could not be opened. Sign in with email, or pick another." };

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const error = ERRORS[(await searchParams).error ?? ""];
  const field = "mt-1 block w-full min-h-11 rounded-sm border border-line bg-raised px-3";
  return (
    <main className="page-glow min-h-[70vh] mx-auto max-w-3xl p-6 sm:pt-16">
      <p className="flex items-center gap-2 font-semibold"><span aria-hidden className="grid size-8 place-items-center rounded-sm bg-primary text-sm font-bold text-white">S</span>SprintRay <span className="rounded-sm border border-line px-1.5 py-0.5 text-xs font-normal text-muted">Concept</span></p>
      <h1 className="text-3xl sm:text-4xl font-semibold mt-6">{demoMode() ? "Pick a role to start the demo" : "Sign in"}</h1>
      <p className="mt-2 max-w-xl text-muted">Practice management where the digital lab is part of the day: scan, design, print and bill in one place, so the team spends less time on repeat work.</p>
      {error && <p role="status" className="mt-4 rounded-sm border border-warn px-3 py-2 text-sm">{error}</p>}
      {demoMode() && (
        <>
          <p className="text-muted mt-2">Demo accounts are fictional staff.</p>
          <ul className="mt-6 grid gap-3 sm:grid-cols-2">
            {DEMO_USERS.map((u) => (
              <li key={u.key}>
                <form action={signInAs}>
                  <input type="hidden" name="user" value={u.key} />
                  <button className="w-full min-h-11 text-left rounded-md border border-line bg-raised p-4 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-primary hover:shadow-pop focus-visible:border-primary">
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
      <div className="mt-8 grid gap-6 sm:grid-cols-2 sm:items-start">
        <form action={login} className="max-w-sm space-y-3">
          <h2 className="font-medium">Sign in with email</h2>
          <label className="block text-sm">Email<input name="email" type="email" required autoComplete="username" className={field} /></label>
          <label className="block text-sm">Password<input name="password" type="password" required autoComplete="current-password" className={field} /></label>
          <button className={btnPrimary}>Sign in</button>
        </form>
        <aside aria-label="Demo video" className="rounded-md border border-line bg-surface p-2 shadow-card sm:mt-8 self-start">
          <video controls preload="metadata" poster="/video/sprintray-demo-poster.jpg" className="w-full rounded-sm bg-black" aria-label="SprintRay product demo video, under three minutes">
            <source src="/video/sprintray-demo.mp4" type="video/mp4" />
            Your browser cannot play this video.
          </video>
          <p className="mt-1 px-1 text-xs text-muted">3 minute tour. Fictional data.</p>
        </aside>
      </div>
      <p className="mt-6 text-sm text-muted">New here? <Link className="underline" href="/signup">Create your practice</Link></p>
    </main>
  );
}
