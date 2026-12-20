import { friendlyDate, nextWorkingDay, zonedParts } from "@/domain/time";
import { getTimeZone } from "@/server/practice";
import { showTooth } from "@/domain/teeth";
import { getNumbering } from "@/lib/numbering";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EmptyState, PageHeader } from "@/components/ui";
import { can } from "@/lib/permissions";
import { getDb } from "@/server/db";
import { getPatient, searchPatients } from "@/server/patients";
import { isId } from "@/server/validate";
import { requireActor } from "@/server/session";
import { homeChairMap } from "@/server/booking";
import { BookForm } from "./BookForm";

export const metadata = { title: "Book a visit" };
export const dynamic = "force-dynamic";

export default async function NewVisit({ searchParams }: { searchParams: Promise<{ patient?: string; q?: string }> }) {
  const actor = await requireActor();
  const numbering = await getNumbering();
  if (!can(actor.role, "schedule.write")) redirect("/schedule");
  const { patient: pid, q = "" } = await searchParams;
  const db = getDb();
  const tz = await getTimeZone();
  const [providers, operatories] = await Promise.all([db.provider.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, kind: true, userId: true } }), db.operatory.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } })]);
  if (!providers.length || !operatories.length) {
    return <main className="mx-auto max-w-3xl p-6"><EmptyState href={can(actor.role, "team.manage") ? "/setup" : undefined} action="Go to setup">A visit needs a chair and a provider. {can(actor.role, "team.manage") ? "Add them in setup first." : "Ask your administrator to finish setup."}</EmptyState></main>;
  }
  const homeChair = await homeChairMap(providers.map((p) => p.id), operatories.map((o) => o.id));
  const patient = pid && isId(pid) ? await getPatient(actor, pid).catch(() => null) : null;
  const items = patient ? await db.treatmentItem.findMany({ where: { patientId: patient.id, deletedAt: null, status: { in: ["proposed", "accepted"] }, appointments: { none: { deletedAt: null, status: { notIn: ["CANCELLED", "MISSED"] } } } }, orderBy: [{ phase: "asc" }, { id: "asc" }], select: { id: true, label: true, tooth: true, procedureCode: true, procedureType: { select: { defaultDurationMin: true } } } }) : [];
  const results = patient ? [] : await searchPatients(actor, q.slice(0, 60), 12);
  return (
    <main className="mx-auto max-w-3xl p-4 md:p-6 space-y-4">
      <PageHeader title="Book a visit" sub={patient ? `For ${patient.firstName} ${patient.lastName}` : "Find the patient first."} />
      {patient ? <BookForm homeChair={homeChair} myProviderId={providers.find((p) => p.userId === actor.id)?.id ?? null} initialDate={nextWorkingDay(zonedParts(new Date(), tz).date)} patientId={patient.id} items={items.map((i) => ({ id: i.id, label: `${i.label}${i.tooth ? ` (tooth ${showTooth(i.tooth, numbering)})` : ""}`, code: i.procedureCode, minutes: i.procedureType.defaultDurationMin }))} providers={providers.map((p) => ({ id: p.id, name: p.name, kind: p.kind }))} operatories={operatories} /> : (
        <>
          <form className="flex gap-2" role="search"><input name="q" defaultValue={q} placeholder="Search by name" aria-label="Search patients" className="min-h-11 flex-1 max-w-sm rounded-sm border border-line bg-raised px-3" /><button className="min-h-11 rounded-sm bg-overlay px-4 text-sm">Search</button></form>
          <ul className="divide-y divide-line rounded-md border border-line bg-raised max-w-xl">
            {results.map((r) => <li key={r.id}><Link className="flex min-h-11 items-center justify-between px-3 py-2 hover:bg-overlay" href={`/schedule/new?patient=${r.id}`}><span>{r.firstName} {r.lastName}</span><span className="text-sm text-muted">born {friendlyDate(r.birthDate)}</span></Link></li>)}
            {results.length === 0 && <li className="px-3 py-3 text-sm text-muted">No patients found. <Link className="underline" href="/patients/new">Add a patient</Link></li>}
          </ul>
        </>
      )}
    </main>
  );
}
