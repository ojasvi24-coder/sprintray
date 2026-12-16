import { count, notInArray } from "drizzle-orm";
import { requireActor } from "@/auth/session";
import { getDb } from "@/db/client";
import { cases } from "@/db/schema";
import { searchPatients } from "@/data/patients";
import { PatientList } from "@/components/PatientList";

export const dynamic = "force-dynamic";

export default async function PatientsPage() {
  const actor = await requireActor();
  const rows = await searchPatients(actor, "", 100);
  const open = await getDb().select({ pid: cases.patientId, n: count() }).from(cases).where(notInArray(cases.state, ["delivered", "billed"])).groupBy(cases.patientId);
  const openBy = new Map(open.map((o) => [o.pid, o.n]));
  const year = new Date().getFullYear();
  return (
    <main className="mx-auto max-w-5xl p-6">
      <h1 className="text-[32px] font-bold leading-tight">Patients</h1>
      <p className="text-muted mt-1">Type to filter. Arrow keys and Enter open a chart.</p>
      <PatientList rows={rows.map((r) => ({ id: r.id, name: `${r.firstName} ${r.lastName}`, age: year - Number(r.birthDate.slice(0, 4)), openCases: openBy.get(r.id) ?? 0 }))} />
    </main>
  );
}
