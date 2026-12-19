import Link from "next/link";
import { RecallActions } from "@/components/RecallActions";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { friendlyDate } from "@/domain/time";
import { can } from "@/lib/permissions";
import { listRecalls } from "@/server/recalls";
import { requireActor } from "@/server/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Recall list" };

export default async function Recalls() {
  const actor = await requireActor();
  const rows = await listRecalls(actor);
  const canWrite = can(actor.role, "schedule.write");
  return (
    <main className="mx-auto max-w-4xl p-4 md:p-6">
      <p className="text-sm text-muted"><Link className="underline" href="/schedule">Schedule</Link> / recalls</p>
      <PageHeader title="Recall list" sub="Patients due back for a hygiene or exam visit, most overdue first." />
      {rows.length === 0 ? <EmptyState>No open recalls. Everyone is booked or up to date.</EmptyState> : (
        <ul className="mt-4 divide-y divide-line rounded-md border border-line bg-surface">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
              <div className="min-w-48 flex-1">
                <Link className="font-medium underline-offset-2 hover:underline" href={`/patients/${r.patientId}`}>{r.patient}</Link>
                <p className="text-sm text-muted">{r.kind}, due {friendlyDate(r.dueDate)}{r.overdueDays > 0 ? `, ${r.overdueDays} day${r.overdueDays === 1 ? "" : "s"} overdue` : ""}</p>
              </div>
              <Badge tone={r.status === "contacted" ? "info" : r.overdueDays > 0 ? "warn" : "muted"}>{r.status === "contacted" ? "Contacted" : r.overdueDays > 0 ? "Overdue" : "Upcoming"}</Badge>
              {canWrite && <RecallActions id={r.id} patientId={r.patientId} contacted={r.status === "contacted"} />}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
