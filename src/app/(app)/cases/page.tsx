import { requireActor } from "@/server/session";
import { listCases } from "@/server/cases";
import { CASE_STATES, stageLabel } from "@/domain/caseMachine";
import Link from "next/link";
import { LocalTime } from "@/components/LocalTime";
import { getTimeZone } from "@/server/practice";

export const dynamic = "force-dynamic";

export default async function CasesPage() {
  const rows = await listCases(await requireActor());
  const tz = await getTimeZone();
  const by = (s: string) => rows.filter((r) => r.state === s).sort((a, b) => (a.dueAt ?? "").localeCompare(b.dueAt ?? ""));
  return (
    <main className="mx-auto max-w-[1600px] p-4 md:p-6">
      <h1 className="text-[32px] font-bold leading-tight">Cases</h1>
      <p className="text-muted mt-1">Every restoration and appliance, from plan to bill. {rows.length} cases.</p>
      <div className="mt-5 flex gap-3 overflow-x-auto pb-3">
        {CASE_STATES.map((s) => (
          <section key={s} aria-label={s} className="min-w-[220px] w-[220px] shrink-0 rounded-md border border-line bg-surface">
            <h2 className="px-3 py-2 text-sm font-medium border-b border-line flex justify-between">{stageLabel(s)}<span className="text-muted">{by(s).length}</span></h2>
            <ul className="p-2 grid gap-2">
              {by(s).map((r) => (
                <li key={r.id}>
                  <Link href={`/cases/${r.id}`} className="block rounded-sm border border-line bg-raised p-2 min-h-11 transition-colors duration-150 hover:border-link">
                    <p className="text-sm font-medium truncate">{r.patient}</p>
                    <p className="text-xs text-muted capitalize">{r.indication.replace("_", " ")}{r.tooth ? ` · ${r.tooth}` : ""}</p>
                    <p className="text-xs mt-1 flex gap-2 flex-wrap">
                      {r.sameDay && <span className="text-warn">Same day</span>}
                      {r.reprints > 0 && <span className="text-danger">{r.reprints} reprint{r.reprints > 1 ? "s" : ""}</span>}
                      {r.dueAt && <span className="text-muted"><LocalTime tz={tz} iso={r.dueAt} /></span>}
                    </p>
                  </Link>
                </li>
              ))}
              {by(s).length === 0 && <li className="text-xs text-muted px-1 py-2">Empty</li>}
            </ul>
          </section>
        ))}
      </div>
    </main>
  );
}
