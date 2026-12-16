import { redirect } from "next/navigation";
import { count, eq, sql } from "drizzle-orm";
import { getActor } from "@/auth/session";
import { getDb } from "@/db/client";
import { appointments, cases, claims, auditLog } from "@/db/schema";
import { logout } from "@/app/login/actions";
import type { Role } from "@/auth/permissions";

const COPY: Record<Role, { title: string; sub: string }> = {
  dentist: { title: "Your chair, your cases", sub: "Chart, decide, approve. The rest follows." },
  front_desk: { title: "Today's schedule", sub: "Check in, rebook, and spot same-day risk early." },
  lab_tech: { title: "Print queue", sub: "What to print next, what is curing, what is ready." },
  manager: { title: "Practice health", sub: "Claims, billing and the audit trail." },
};

export async function RoleHome({ role }: { role: Role }) {
  const actor = await getActor();
  if (!actor) redirect("/login");
  if (actor.role !== role) redirect(actor.homePath);
  const db = getDb();
  const [{ n: appts }] = await db.select({ n: count() }).from(appointments).where(sql`date(${appointments.startsAt}, 'localtime') = date('now', 'localtime')`);
  const byState = await db.select({ state: cases.state, n: count() }).from(cases).groupBy(cases.state);
  const [{ n: rejected }] = await db.select({ n: count() }).from(claims).where(eq(claims.status, "rejected"));
  const [{ n: audits }] = await db.select({ n: count() }).from(auditLog);
  const active = byState.filter((s) => !["delivered", "billed"].includes(s.state)).reduce((a, s) => a + s.n, 0);
  const stats: [string, number][] = role === "front_desk" ? [["Appointments today", appts], ["Open cases", active]]
    : role === "lab_tech" ? [["Cases in production", active]]
    : role === "manager" ? [["Rejected claims", rejected], ["Audit entries", audits]]
    : [["Appointments today", appts], ["Open cases", active]];
  return (
    <main className="mx-auto max-w-5xl p-6">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-muted">{actor.name} · <span className="capitalize">{role.replace("_", " ")}</span></p>
        <form action={logout}><button className="min-h-11 px-4 rounded-sm bg-overlay text-sm transition-colors duration-200 hover:bg-line">Switch role</button></form>
      </div>
      <h1 className="text-[32px] font-bold leading-tight mt-2">{COPY[role].title}</h1>
      <p className="text-muted mt-1">{COPY[role].sub}</p>
      <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map(([k, v]) => (
          <div key={k} className="rounded-md border border-line bg-raised p-4"><dt className="text-sm text-muted">{k}</dt><dd className="text-[32px] font-bold">{v}</dd></div>
        ))}
      </dl>
    </main>
  );
}
