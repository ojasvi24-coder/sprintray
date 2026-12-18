import Link from "next/link";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { listInbox } from "@/modules/portal/inbox";
import { requireActor } from "@/server/session";
import { HandleButton } from "./HandleButton";

export const dynamic = "force-dynamic";

export default async function Inbox() {
  const actor = await requireActor();
  const d = await listInbox(actor);
  const when = new Intl.DateTimeFormat("en-US", { timeZone: d.tz, dateStyle: "medium", timeStyle: "short" });
  return (
    <main className="mx-auto max-w-4xl p-4 sm:p-6">
      <PageHeader title="Patient inbox" sub={`${d.open} open. Requests and chats escalated from the patient portal.`} />
      <div className="mt-6 space-y-4">
        {d.items.length === 0 && <EmptyState>Nothing from the portal yet.</EmptyState>}
        {d.items.map((i) => (
          <Card key={i.id} title={<>{i.title} {i.handled ? <Badge tone="ok">Handled</Badge> : <Badge tone={i.kind === "escalation" ? "warn" : "info"}>Open</Badge>}</>} aside={!i.handled ? <HandleButton id={i.id} /> : undefined}>
            <p className="text-sm text-muted">{when.format(new Date(i.at))}{i.patient ? <> · <Link className="text-link underline" href={`/patients/${i.patient.id}`}>{i.patient.name}</Link> (verified)</> : " · not verified"}</p>
            {i.note && <p className="mt-2 text-sm">{i.note}</p>}
            {i.transcript.length > 0 && (
              <details className="mt-2"><summary className="cursor-pointer text-sm text-link">Conversation transcript</summary>
                <ul className="mt-2 space-y-1 text-sm">{i.transcript.map((l, n) => <li key={n}><span className="text-muted">{l.who === "patient" ? "Patient" : "Assistant"}:</span> {l.text}</li>)}</ul>
              </details>
            )}
          </Card>
        ))}
      </div>
    </main>
  );
}
