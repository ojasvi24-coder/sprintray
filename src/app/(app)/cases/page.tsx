import { requireActor } from "@/server/session";
import { listCases } from "@/server/cases";
import { getNumbering } from "@/lib/numbering";
import { CasesBoard } from "@/components/CasesBoard";
import { PageHeader } from "@/components/ui";
import { getTimeZone } from "@/server/practice";

export const dynamic = "force-dynamic";

export default async function CasesPage() {
  const rows = await listCases(await requireActor());
  const tz = await getTimeZone();
  return (
    <main className="mx-auto max-w-[1600px] p-4 md:p-6">
      <PageHeader title="Cases" sub="Every restoration and appliance, from plan to bill." stats={[{ label: "Cases", value: rows.length }, { label: "Delivered", value: rows.filter((r) => r.state === "delivered" || r.state === "billed").length }]} />
      <CasesBoard rows={rows} tz={tz} numbering={await getNumbering()} />
    </main>
  );
}
