import { openCaseCounts, searchPatients } from "@/server/patients";
import { requireActor } from "@/server/session";
import { PatientList } from "@/components/PatientList";

export const dynamic = "force-dynamic";

export default async function PatientsPage() {
  const actor = await requireActor();
  const rows = await searchPatients(actor, "", 100);
  const openBy = await openCaseCounts(actor);
  const year = new Date().getFullYear();
  return (
    <main className="mx-auto max-w-5xl p-6">
      <h1 className="text-[32px] font-bold leading-tight">Patients</h1>
      <p className="text-muted mt-1">Type to filter. Arrow keys and Enter open a chart.</p>
      <PatientList rows={rows.map((r) => ({ id: r.id, name: `${r.firstName} ${r.lastName}`, age: year - Number(r.birthDate.slice(0, 4)), openCases: openBy.get(r.id) ?? 0 }))} />
    </main>
  );
}
