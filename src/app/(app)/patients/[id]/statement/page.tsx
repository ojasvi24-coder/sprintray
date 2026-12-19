import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PrintButton } from "@/components/PrintButton";
import { usd } from "@/domain/money";
import { friendlyInstant } from "@/domain/time";
import { getTimeZone } from "@/server/practice";
import { can } from "@/lib/permissions";
import { getStatement } from "@/server/billing";
import { requireActor } from "@/server/session";
import { isId } from "@/server/validate";

export const dynamic = "force-dynamic";
export const metadata = { title: "Patient statement" };

export default async function Statement({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isId(id)) notFound();
  const actor = await requireActor();
  if (!can(actor.role, "billing.read")) redirect(`/patients/${id}`);
  const s = await getStatement(actor, id);
  if (!s) notFound();
  const tz = await getTimeZone();
  const today = friendlyInstant(new Date(), tz);
  return (
    <main className="statement mx-auto max-w-3xl p-6">
      <p className="text-sm text-muted print:hidden"><Link className="underline" href={`/patients/${id}`}>Back to chart</Link></p>
      <header className="mt-2 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Statement</h1>
          <p className="text-muted">{s.practice}</p>
        </div>
        <div className="text-right text-sm"><p className="font-medium">{s.patient.name}</p>{s.patient.address && <p className="text-muted">{s.patient.address}</p>}<p className="text-muted">As of {today}</p></div>
      </header>
      <table className="mt-6 w-full text-sm">
        <caption className="sr-only">Charges and payments</caption>
        <thead className="text-left"><tr className="border-b border-line"><th scope="col" className="py-1.5 pr-3">Date</th><th scope="col" className="pr-3">Description</th><th scope="col" className="pr-3 text-right">Amount</th><th scope="col" className="text-right">Balance</th></tr></thead>
        <tbody>
          {s.entries.map((e) => (
            <tr key={e.id} className="border-b border-line">
              <td className="py-1.5 pr-3 whitespace-nowrap">{friendlyInstant(e.at, tz)}</td>
              <td className="pr-3">{e.memo}</td>
              <td className="pr-3 text-right tabular-nums">{usd(e.amountCents)}</td>
              <td className="text-right tabular-nums">{usd(e.balanceAfterCents)}</td>
            </tr>
          ))}
          {s.entries.length === 0 && <tr><td colSpan={4} className="py-4 text-muted">Nothing has been billed.</td></tr>}
        </tbody>
      </table>
      <p className="mt-4 text-right text-lg">Amount due <strong>{usd(Math.max(0, s.balanceCents))}</strong></p>
      {s.balanceCents < 0 && <p className="text-right text-sm text-muted">Credit on account {usd(-s.balanceCents)}</p>}
      <p className="mt-8 text-xs text-muted">Fictional demo practice and patient. This statement is not a real bill.</p>
      <div className="mt-4 print:hidden"><PrintButton /></div>
    </main>
  );
}
