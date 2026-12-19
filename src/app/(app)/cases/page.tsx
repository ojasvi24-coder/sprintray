import { requireActor } from "@/server/session";
import { listCases } from "@/server/cases";
import { getNumbering } from "@/lib/numbering";
import { CasesBoard } from "@/components/CasesBoard";
import { getTimeZone } from "@/server/practice";

export const dynamic = "force-dynamic";

export default async function CasesPage() {
  const rows = await listCases(await requireActor());
  const tz = await getTimeZone();
  return (
    <main className="mx-auto max-w-[1600px] p-4 md:p-6">
      <h1 className="text-[32px] font-bold leading-tight">Cases</h1>
      <p className="text-muted mt-1">Every restoration and appliance, from plan to bill. {rows.length} cases.</p>
      <CasesBoard rows={rows} tz={tz} numbering={await getNumbering()} />
    </main>
  );
}
