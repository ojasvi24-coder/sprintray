import Link from "next/link";
import { forbidden } from "next/navigation";
import { can } from "@/lib/permissions";
import { requireActor } from "@/server/session";
import { previewFor, recentSends, suggestedRecipients } from "@/modules/comms/server";
import { Badge, Card, DemoBadge, EmptyState, PageHeader } from "@/components/ui";
import { SendButton } from "./SendButton";
import { formatDateTime } from "@/domain/time";
import { getTimeZone } from "@/server/practice";

export const dynamic = "force-dynamic";

export default async function CommsPage() {
  const actor = await requireActor();
  if (!can(actor.role, "schedule.write")) forbidden();
  const [recipients, sent, tz] = await Promise.all([suggestedRecipients(actor), recentSends(actor), getTimeZone()]);
  return (
    <main className="mx-auto max-w-5xl p-6 space-y-6">
      <PageHeader title="Messages" sub="Reminders, recalls and balance notices, ready to review. Sending is simulated."><DemoBadge /></PageHeader>
      <p className="text-sm text-muted">Demo mode: this app has no connection to a text or email service, so pressing send only records the attempt in the audit log.</p>
      {recipients.length === 0 ? <EmptyState>Nobody needs a message right now.</EmptyState> : (
        <ul className="space-y-3">
          {recipients.map((r, i) => {
            const p = previewFor(r);
            return (
              <li key={`${r.patientId}-${r.templateId}-${i}`} className="rounded-lg border border-line bg-raised p-4 shadow-card">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span><Link className="font-medium hover:underline" href={`/patients/${r.patientId}`}>{r.name}</Link><span className="ml-2 text-sm text-muted">{r.reason}</span></span>
                  <Badge tone="muted">{p.name} by {p.channel === "sms" ? "text" : "email"}</Badge>
                </div>
                <p className="mt-2 whitespace-pre-line rounded-sm bg-overlay p-3 text-sm">{p.text}</p>
                <div className="mt-3"><SendButton patientId={r.patientId} templateId={r.templateId} name={r.name} /></div>
              </li>
            );
          })}
        </ul>
      )}
      <Card title="Recent simulated sends">
        {sent.length === 0 ? <p className="text-sm text-muted">None yet.</p> : <ul className="divide-y divide-line text-sm">{sent.map((s) => <li key={s.id} className="py-2">{formatDateTime(s.at, tz)}: {s.detail}</li>)}</ul>}
      </Card>
    </main>
  );
}
