import { friendlyDate } from "@/domain/time";
import { PageHeader, Card, Badge, btnSecondary } from "@/components/ui";
import { ROLES, roleLabel } from "@/lib/permissions";
import { listTeam } from "@/modules/org/team";
import { requireActor } from "@/server/session";
import { activeAction, revokeAction, roleAction } from "./actions";
import { InviteForm } from "./InviteForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Team" };

export default async function TeamPage() {
  const actor = await requireActor();
  const { users, invitations } = await listTeam(actor);
  const sel = "min-h-11 rounded-sm border border-line bg-raised px-2 text-sm";
  return (
    <main className="mx-auto max-w-4xl p-4 md:p-6 space-y-5">
      <PageHeader title="Team" sub="Invite colleagues, set their roles, and turn off access when someone leaves." />
      <Card title="Invite a team member"><InviteForm /></Card>
      {invitations.length > 0 && (
        <Card title="Waiting to join">
          <ul className="divide-y divide-line">
            {invitations.map((i) => (
              <li key={i.id} className="py-2 flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>{i.email} <span className="text-muted">· {roleLabel(i.role)} · expires {friendlyDate(i.expiresAt.toISOString())}</span></span>
                <form action={revokeAction}><input type="hidden" name="id" value={i.id} /><button className={btnSecondary}>Withdraw</button></form>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card title={`People (${users.length})`}>
        <ul className="divide-y divide-line">
          {users.map((u) => (
            <li key={u.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
              <span><span className="font-medium">{u.name}</span> {!u.active && <Badge tone="muted">Deactivated</Badge>}<span className="block text-muted">{u.email}</span></span>
              <span className="flex flex-wrap items-center gap-2">
                {u.id === actor.id ? <Badge tone="info">{roleLabel(u.role)} (you)</Badge> : (
                  <>
                    <form action={roleAction} className="flex items-center gap-2">
                      <input type="hidden" name="id" value={u.id} />
                      <select name="role" defaultValue={u.role} aria-label={`Role for ${u.name}`} className={sel}>{ROLES.map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}</select>
                      <button className={btnSecondary}>Save role</button>
                    </form>
                    <form action={activeAction}><input type="hidden" name="id" value={u.id} /><input type="hidden" name="active" value={String(!u.active)} /><button className={btnSecondary}>{u.active ? "Deactivate" : "Reactivate"}</button></form>
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </main>
  );
}
