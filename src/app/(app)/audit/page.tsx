import Link from "next/link";
import { requireActor } from "@/auth/session";
import { AUDIT_PAGE, listAudit } from "@/data/auditLog";
import { EmptyState, PageHeader, btnSecondary } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ actor?: string; record?: string; page?: string }> }) {
  const actor = await requireActor();
  const sp = await searchParams;
  const page = Math.max(0, Number(sp.page) || 0);
  const rows = await listAudit(actor, { actorId: sp.actor || undefined, entityId: sp.record || undefined, page });
  const link = (p: number) => `/audit?${new URLSearchParams({ ...(sp.actor ? { actor: sp.actor } : {}), ...(sp.record ? { record: sp.record } : {}), page: String(p) })}`;
  return (
    <main className="mx-auto max-w-6xl p-6">
      <PageHeader title="Audit log" sub="Who read or changed what. Rows cannot be edited or deleted through the app's database." />
      <form method="get" className="mt-4 flex flex-wrap items-end gap-2">
        <label className="text-sm text-muted">User id<input name="actor" defaultValue={sp.actor ?? ""} placeholder="u_front" className="block min-h-11 rounded-sm border border-line bg-raised px-2 text-fg" /></label>
        <label className="text-sm text-muted">Record id<input name="record" defaultValue={sp.record ?? ""} placeholder="pt_01" className="block min-h-11 rounded-sm border border-line bg-raised px-2 text-fg" /></label>
        <button className={btnSecondary}>Filter</button>
        <Link className={btnSecondary} href="/audit">Clear</Link>
      </form>
      {rows.length === 0 ? <div className="mt-4"><EmptyState href="/audit" action="Clear filters">No audit events match.</EmptyState></div> : (
        <div className="mt-4 overflow-x-auto rounded-md border border-line bg-raised">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-muted">{["Time (UTC)", "User", "Role", "Action", "Record", "Detail"].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="px-3 py-2 whitespace-nowrap">{r.at.slice(0, 19).replace("T", " ")}</td>
                  <td className="px-3 py-2">{r.actorId}</td>
                  <td className="px-3 py-2">{r.role.replace("_", " ")}</td>
                  <td className="px-3 py-2">{r.action}</td>
                  <td className="px-3 py-2">{r.entity}{r.entityId ? ` ${r.entityId}` : ""}</td>
                  <td className="px-3 py-2 text-muted break-all">{r.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="mt-3 flex gap-2">
        {page > 0 && <Link className={btnSecondary} href={link(page - 1)}>Newer</Link>}
        {rows.length === AUDIT_PAGE && <Link className={btnSecondary} href={link(page + 1)}>Older</Link>}
      </div>
    </main>
  );
}
