import Link from "next/link";
import { requireActor } from "@/server/session";
import { getAging } from "@/server/billing";
import { AgingTable } from "@/components/AgingTable";
import { usd } from "@/domain/money";
import { EmptyState, PageHeader, btnSecondary } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function AgingPage() {
  const { rows, totals } = await getAging(await requireActor());
  return (
    <main className="mx-auto max-w-5xl p-4 md:p-6 space-y-4">
      <PageHeader title="Aging report" sub="What patients still owe, by how long it has been open. Payments settle the oldest charges first." stats={[{ label: "Total owed", value: usd(totals.total) }, { label: "Over 90 days", value: usd(totals["90+"]) }]}>
        <Link href="/claims" className={btnSecondary}>Claims</Link>
      </PageHeader>
      {rows.length === 0 ? <EmptyState>No open balances.</EmptyState> : <AgingTable rows={rows.map((r) => ({ patientId: r.patientId, patient: r.patient, "0-30": r["0-30"], "31-60": r["31-60"], "61-90": r["61-90"], "90+": r["90+"], total: r.total }))} />}
    </main>
  );
}
