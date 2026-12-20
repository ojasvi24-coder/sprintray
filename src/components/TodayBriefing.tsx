import Link from "next/link";
import { CalendarClock, FlaskConical, ShieldAlert, Wallet } from "lucide-react";
import { usdShort } from "@/domain/money";
import type { Briefing } from "@/server/briefing";

/** Four numbers, each a link to the page that fixes it. A card is left out when the signed-in role may not read its data. */
export function TodayBriefing({ b }: { b: Briefing }) {
  const cards: { key: string; icon: typeof Wallet; label: string; value: string; note: string; href: string; warn: boolean }[] = [];
  if (b.patientsToday !== null) cards.push({ key: "patients", icon: CalendarClock, label: "Patients today", value: String(b.patientsToday), note: b.patientsToday === 0 ? "Nothing booked" : "Open the schedule", href: "/schedule", warn: false });
  if (b.claimsAtRisk) { const n = b.claimsAtRisk.denied + b.claimsAtRisk.stale; cards.push({ key: "claims", icon: ShieldAlert, label: "Claims at risk", value: String(n), note: n === 0 ? "None need work" : `${b.claimsAtRisk.denied} denied, ${b.claimsAtRisk.stale} unsent over a week`, href: "/claims", warn: n > 0 }); }
  if (b.casesWithLab !== null) cards.push({ key: "lab", icon: FlaskConical, label: "Cases with the lab", value: String(b.casesWithLab), note: b.casesWithLab === 0 ? "Nothing in production" : "Open the pipeline", href: "/cases", warn: false });
  if (b.overdueCents !== null) cards.push({ key: "overdue", icon: Wallet, label: "Balance over 30 days", value: usdShort(b.overdueCents), note: b.overdueCents === 0 ? "Nothing overdue" : "Open the aging report", href: "/billing/aging", warn: b.overdueCents > 0 });
  if (cards.length === 0) return null;
  return (
    <section aria-label="Today briefing" className="mt-5">
      <h2 className="sr-only">Today briefing</h2>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => (
          <li key={c.key}>
            <Link href={c.href} data-briefing={c.key} className="group flex min-h-24 flex-col justify-between gap-2 rounded-md border border-line bg-surface p-4 shadow-card transition-colors hover:border-link focus-visible:ring-2 focus-visible:ring-link">
              <span className="flex items-center justify-between gap-2 text-sm text-muted"><span>{c.label}</span><c.icon aria-hidden className={`size-4 ${c.warn ? "text-warn" : "text-link"}`} /></span>
              <span className="text-2xl font-semibold tabular-nums">{c.value}</span>
              <span className={`text-xs ${c.warn ? "text-warn" : "text-muted"}`}>{c.warn && <span aria-hidden>! </span>}{c.note}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
