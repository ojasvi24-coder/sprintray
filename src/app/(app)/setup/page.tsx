import { Card, PageHeader, btnSecondary } from "@/components/ui";
import Link from "next/link";
import { getSetup } from "@/modules/org/setup";
import { requireActor } from "@/server/session";
import { removeAction } from "./actions";
import { AddChair, AddProvider, Finish } from "./SetupForms";

export const dynamic = "force-dynamic";
export const metadata = { title: "Set up your practice" };

export default async function SetupPage() {
  const actor = await requireActor();
  const s = await getSetup(actor);
  const row = (kind: string, id: string, label: string, sub?: string) => (
    <li key={id} className="py-2 flex items-center justify-between gap-2 text-sm">
      <span>{label}{sub && <span className="text-muted"> · {sub}</span>}</span>
      <form action={removeAction}><input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={id} /><button className={btnSecondary} aria-label={`Remove ${label}`}>Remove</button></form>
    </li>
  );
  return (
    <main className="mx-auto max-w-3xl p-4 md:p-6 space-y-5">
      <PageHeader title={`Set up ${s.practice.name}`} sub={`Time zone: ${s.practice.timeZone.replace(/_/g, " ")}. Three short steps, and you can change them later.`} />
      <Card title="1. Your chairs">
        <p className="text-sm text-muted mb-3">Each chair or treatment room is a column on the schedule.</p>
        {s.operatories.length > 0 && <ul className="divide-y divide-line mb-3">{s.operatories.map((o) => row("operatory", o.id, o.name))}</ul>}
        <AddChair />
      </Card>
      <Card title="2. Your providers">
        <p className="text-sm text-muted mb-3">Dentists and hygienists who see patients. Their names appear on appointments.</p>
        {s.providers.length > 0 && <ul className="divide-y divide-line mb-3">{s.providers.map((p) => row("provider", p.id, p.name, p.kind))}</ul>}
        <AddProvider />
      </Card>
      <Card title="3. Your team">
        <p className="text-sm text-muted">Invite colleagues from <Link className="underline" href="/admin/team">Team</Link> whenever you are ready. You can do it after finishing.</p>
      </Card>
      <Finish ready={s.operatories.length > 0 && s.providers.length > 0} />
    </main>
  );
}
