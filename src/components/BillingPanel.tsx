"use client";
import Link from "next/link";
import { useState } from "react";
import { recordPaymentAction } from "@/app/(app)/patients/[id]/actions";
import { usd } from "@/domain/money";
import { friendlyInstant } from "@/domain/time";
import { Badge, btnPrimary, btnSecondary } from "./ui";
import { useAction } from "./useAction";

interface Row { id: string; kind: string; amountCents: number; memo: string; at: string; balanceAfterCents: number }
const KIND: Record<string, string> = { charge: "Charge", insurance_payment: "Insurance payment", patient_payment: "Patient payment", adjustment: "Adjustment" };

/** Ledger, balance and a payment form. Payments are recorded here, not processed: there is no card processor. */
export function BillingPanel({ tz, patientId, entries, balanceCents, canWrite }: { tz: string; patientId: string; entries: Row[]; balanceCents: number; canWrite: boolean }) {
  const { pending, error, run } = useAction();
  const [saved, setSaved] = useState(false);
  const field = "mt-1 block w-full min-h-11 rounded-sm border border-line bg-raised px-3";
  const shown = [...entries].reverse().slice(0, 12);
  return (
    <section aria-labelledby="billing-h" className="mt-5 rounded-md border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="billing-h" className="font-medium">Billing</h2>
        <div className="flex items-center gap-3">
          <p className="text-sm">Balance <strong className={balanceCents > 0 ? "text-warn" : "text-done"}>{usd(balanceCents)}</strong>{balanceCents < 0 && <span className="text-muted"> credit</span>}</p>
          <Link href={`/patients/${patientId}/statement`} className={btnSecondary}>Printable statement</Link>
        </div>
      </div>
      {entries.length === 0 ? <p className="mt-2 text-sm text-muted">No charges or payments yet. A charge appears when a claim is sent.</p> : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">Patient ledger, newest first</caption>
            <thead className="text-left text-muted"><tr><th scope="col" className="py-1 pr-3 font-normal">Date</th><th scope="col" className="pr-3 font-normal">Type</th><th scope="col" className="pr-3 font-normal">Detail</th><th scope="col" className="pr-3 text-right font-normal">Amount</th><th scope="col" className="text-right font-normal">Balance</th></tr></thead>
            <tbody>
              {shown.map((e) => (
                <tr key={e.id} className="border-t border-line">
                  <td className="py-1.5 pr-3 whitespace-nowrap">{friendlyInstant(e.at, tz)}</td>
                  <td className="pr-3"><Badge tone={e.amountCents > 0 ? "warn" : "ok"}>{KIND[e.kind] ?? e.kind}</Badge></td>
                  <td className="pr-3">{e.memo}</td>
                  <td className="pr-3 text-right tabular-nums">{usd(e.amountCents)}</td>
                  <td className="text-right tabular-nums">{usd(e.balanceAfterCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {entries.length > shown.length && <p className="mt-1 text-xs text-muted">Showing the latest {shown.length} of {entries.length}. The statement lists everything.</p>}
        </div>
      )}
      {canWrite && (
        <form
          className="mt-4 grid items-end gap-3 sm:grid-cols-[1fr_1fr_2fr_auto]"
          action={(data) => run(async () => {
            setSaved(false);
            const dollars = Number(String(data.get("amount") ?? "").replace(/[$,\s]/g, ""));
            const r = await recordPaymentAction({ patientId, amountCents: Number.isFinite(dollars) ? Math.round(dollars * 100) : NaN, method: String(data.get("method") ?? ""), memo: String(data.get("memo") ?? "") || undefined });
            if (r.ok) setSaved(true);
            return r;
          })}
        >
          <label className="text-sm">Amount received ($)<input name="amount" inputMode="decimal" required placeholder="0.00" className={field} /></label>
          <label className="text-sm">Method<select name="method" defaultValue="card" className={field}><option value="card">Card</option><option value="cash">Cash</option><option value="check">Check</option><option value="other">Other</option></select></label>
          <label className="text-sm">Note (optional)<input name="memo" maxLength={120} className={field} /></label>
          <button className={btnPrimary} disabled={pending}>{pending ? "Saving" : "Record payment"}</button>
          <p className="text-xs text-muted sm:col-span-4">Records a payment you already took. The app does not process cards.</p>
          {saved && !error && <p role="status" className="text-sm text-done sm:col-span-4">Payment recorded. The balance and Insights are updated.</p>}
          {error && <p role="alert" className="text-sm text-danger sm:col-span-4">{error}</p>}
        </form>
      )}
    </section>
  );
}
