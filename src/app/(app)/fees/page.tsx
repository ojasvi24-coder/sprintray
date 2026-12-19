import { PageHeader } from "@/components/ui";
import { usd } from "@/domain/money";
import { PROCEDURES } from "@/domain/procedures";
import { requireActor } from "@/server/session";

export const metadata = { title: "Fee schedule" };

const CATEGORY = (c: string) => c.replace(/_/g, " ");

export default async function Fees() {
  await requireActor();
  const groups = [...new Set(PROCEDURES.map((p) => p.category))];
  return (
    <main className="mx-auto max-w-4xl p-4 md:p-6">
      <PageHeader title="Fee schedule" sub="The practice's procedures, coverage class and fee. Insurance estimates are built from these." />
      <p className="mt-3 max-w-2xl rounded-sm border border-line bg-surface px-3 py-2 text-sm text-muted">
        Codes are this app&apos;s own (SR-nnn) with plain-language names. The ADA owns the CDT code set and its descriptions, so they are not embedded. A practice with a CDT license can load its own code set; see the README. Fees here are demo assumptions.
      </p>
      {groups.map((g) => (
        <section key={g} className="mt-5" aria-labelledby={`fee-${g}`}>
          <h2 id={`fee-${g}`} className="font-medium capitalize">{CATEGORY(g)}</h2>
          <table className="mt-2 w-full text-sm">
            <caption className="sr-only">{CATEGORY(g)} procedures</caption>
            <thead className="text-left text-muted"><tr><th scope="col" className="py-1 pr-3 font-normal">Code</th><th scope="col" className="pr-3 font-normal">Procedure</th><th scope="col" className="pr-3 font-normal">Coverage class</th><th scope="col" className="text-right font-normal">Fee</th></tr></thead>
            <tbody>
              {PROCEDURES.filter((p) => p.category === g).map((p) => (
                <tr key={p.code} className="border-t border-line"><td className="py-1.5 pr-3 tabular-nums">{p.code}</td><td className="pr-3">{p.label}</td><td className="pr-3 capitalize">{p.coverage}</td><td className="text-right tabular-nums">{usd(p.feeCents)}</td></tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </main>
  );
}
