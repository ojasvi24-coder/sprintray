import Link from "next/link";
import { requireActor } from "@/server/session";
import { getAging } from "@/server/billing";
import { BUCKETS } from "@/domain/aging";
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
      {rows.length === 0 ? <EmptyState>No open balances.</EmptyState> : (
        <div className="overflow-x-auto rounded-md border border-line bg-surface">
          <table className="w-full min-w-[640px] text-sm">
            <caption className="sr-only">Open balances by age in days</caption>
            <thead><tr className="text-left text-muted"><th scope="col" className="p-3">Patient</th>{BUCKETS.map((b) => <th key={b} scope="col" className="p-3 text-right">{b} days</th>)}<th scope="col" className="p-3 text-right">Total</th></tr></thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.patientId}>
                  <th scope="row" className="p-3 text-left font-medium"><Link className="underline-offset-2 hover:underline" href={`/patients/${r.patientId}`}>{r.patient}</Link></th>
                  {BUCKETS.map((b) => <td key={b} className={`p-3 text-right tabular-nums ${b === "90+" && r[b] > 0 ? "font-medium text-danger" : ""}`}>{r[b] ? usd(r[b]) : "-"}</td>)}
                  <td className="p-3 text-right font-medium tabular-nums">{usd(r.total)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr className="border-t border-line font-medium"><th scope="row" className="p-3 text-left">All patients</th>{BUCKETS.map((b) => <td key={b} className="p-3 text-right tabular-nums">{usd(totals[b])}</td>)}<td className="p-3 text-right tabular-nums">{usd(totals.total)}</td></tr></tfoot>
          </table>
        </div>
      )}
    </main>
  );
}
