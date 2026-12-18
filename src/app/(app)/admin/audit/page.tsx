import Link from "next/link";
import { AUDIT_PAGE, listAudit } from "@/server/auditLog";
import { requireActor } from "@/server/session";
import { EmptyState, PageHeader, btnSecondary } from "@/components/ui";
import { roleLabel, type Role } from "@/lib/permissions";

export const dynamic = "force-dynamic";
type Params = Record<"user" | "action" | "entity" | "from" | "to" | "page", string | undefined>;

export default async function AuditPage({ searchParams }: { searchParams: Promise<Params> }) {
  const actor = await requireActor();
  const d = await listAudit(actor, await searchParams);
  const f = d.filter;
  const names = new Map(d.users.map((u) => [u.id, u.name]));
  const link = (page: number) => `/admin/audit?${new URLSearchParams({
    ...Object.fromEntries(Object.entries({ user: f.user, action: f.action, entity: f.entity, from: f.from, to: f.to }).filter((e): e is [string, string] => !!e[1])),
    page: String(page),
  })}`;
  const when = new Intl.DateTimeFormat("en-CA", { timeZone: d.timeZone, dateStyle: "short", timeStyle: "medium", hourCycle: "h23" });
  const field = "block min-h-11 rounded-sm border border-line bg-raised px-2 text-fg";
  const select = (name: "user" | "action" | "entity", label: string, options: [string, string][]) => (
    <label className="text-sm text-muted">{label}
      <select name={name} defaultValue={f[name] ?? ""} className={field}>
        <option value="">All</option>
        {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    </label>
  );
  return (
    <main className="mx-auto max-w-6xl p-6">
      <PageHeader title="Audit log" sub="Who read or changed what. The database rejects edits and deletes of these rows." />
      <form method="get" className="mt-4 flex flex-wrap items-end gap-2">
        {select("user", "User", d.users.map((u) => [u.id, u.name]))}
        {select("action", "Action", d.actions.map((a) => [a, a]))}
        {select("entity", "Entity", d.entities.map((e) => [e, e.replace(/_/g, " ")]))}
        <label className="text-sm text-muted">From<input type="date" name="from" defaultValue={f.from ?? ""} className={field} /></label>
        <label className="text-sm text-muted">To<input type="date" name="to" defaultValue={f.to ?? ""} className={field} /></label>
        <button className={btnSecondary}>Filter</button>
        <Link className={btnSecondary} href="/admin/audit">Clear</Link>
      </form>
      <p className="mt-3 text-sm text-muted">{d.total} events. Times are {d.timeZone}.</p>
      {d.rows.length === 0 ? <div className="mt-4"><EmptyState href="/admin/audit" action="Clear filters">No audit events match.</EmptyState></div> : (
        <div className="mt-2 overflow-x-auto rounded-md border border-line bg-raised">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-muted">{["Time", "User", "Role", "Action", "Entity", "Detail and changes"].map((h) => <th key={h} scope="col" className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {d.rows.map((r) => (
                <tr key={r.id} className="align-top">
                  <td className="px-3 py-2 whitespace-nowrap">{when.format(r.at)}</td>
                  <td className="px-3 py-2">{r.actorId === "agent:copilot" ? "Copilot (agent)" : names.get(r.actorId) ?? r.actorId}</td>
                  <td className="px-3 py-2">{r.role === "AGENT" ? "Agent" : roleLabel(r.role as Role)}</td>
                  <td className="px-3 py-2">{r.action}</td>
                  <td className="px-3 py-2">{r.entity.replace(/_/g, " ")}{r.entityId && <span className="block text-xs text-muted break-all">{r.entityId}</span>}</td>
                  <td className="px-3 py-2 text-muted break-all max-w-md">
                    {r.detail}
                    {r.diff !== null && <details><summary className="cursor-pointer text-link">Before and after</summary><pre className="mt-1 whitespace-pre-wrap text-xs">{JSON.stringify(r.diff, null, 2)}</pre></details>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="mt-3 flex gap-2">
        {f.page > 0 && <Link className={btnSecondary} href={link(f.page - 1)}>Newer</Link>}
        {(f.page + 1) * AUDIT_PAGE < d.total && <Link className={btnSecondary} href={link(f.page + 1)}>Older</Link>}
      </div>
    </main>
  );
}
