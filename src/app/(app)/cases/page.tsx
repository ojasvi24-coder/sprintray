import { requireActor } from "@/server/session";
import { listCases } from "@/server/cases";
import { getNumbering } from "@/lib/numbering";
import { CasesBoard } from "@/components/CasesBoard";
import { EmptyState, PageHeader } from "@/components/ui";
import { getTimeZone } from "@/server/practice";

export const dynamic = "force-dynamic";

export default async function CasesPage() {
  const rows = await listCases(await requireActor());
  const tz = await getTimeZone();
  return (
    <main className="mx-auto max-w-[1600px] p-4 md:p-6">
      <PageHeader title="Cases" sub="Every restoration and appliance, from plan to bill." stats={[{ label: "Cases", value: rows.length }, { label: "Delivered", value: rows.filter((r) => r.state === "delivered" || r.state === "billed").length }]} />
      {rows.length === 0 && <div className="mt-5"><EmptyState href="/patients" action="Open a patient chart">No cases yet. Accept a crown, guide or appliance on a treatment plan and its case starts here.</EmptyState></div>}
      <CasesBoard rows={rows} tz={tz} numbering={await getNumbering()} />
    </main>
  );
}
