import { getDb } from "@/db/client";
import { users } from "@/db/schema";
import { loginAs } from "./actions";

export const dynamic = "force-dynamic";
const ROLE_COPY: Record<string, string> = {
  dentist: "Chairside view: chart, plan, approve.", front_desk: "Schedule, check-in, same-day risk.",
  lab_tech: "Print queue, wash, cure, QC.", manager: "Billing, claims, audit log.",
};

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const timedOut = (await searchParams).error === "timeout";
  const staff = await getDb().select().from(users);
  return (
    <main className="mx-auto max-w-3xl p-6">
      <p className="text-sm text-muted">SprintRay Practice</p>
      <h1 className="text-[32px] font-bold mt-1">Pick a role to start the demo</h1>
      <p className="text-muted mt-2">Demo accounts are fictional staff. No password in demo mode.</p>
      {timedOut && <p role="status" className="mt-4 rounded-sm border border-warn px-3 py-2 text-sm">You were signed out after a period of inactivity.</p>}
      <ul className="mt-6 grid gap-3 sm:grid-cols-2">
        {staff.map((u) => (
          <li key={u.id}>
            <form action={loginAs}>
              <input type="hidden" name="userId" value={u.id} />
              <button className="w-full min-h-11 text-left rounded-md border border-line bg-raised p-4 transition-colors duration-200 hover:border-fg focus-visible:border-fg">
                <span className="block font-medium">{u.name}</span>
                <span className="block text-sm text-muted capitalize">{u.role.replace("_", " ")}</span>
                <span className="block text-sm text-muted mt-1">{ROLE_COPY[u.role]}</span>
              </button>
            </form>
          </li>
        ))}
      </ul>
    </main>
  );
}
