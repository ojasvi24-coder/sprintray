import Link from "next/link";
import { CalendarClock, FlaskConical, ShieldAlert, Wallet } from "lucide-react";
import { usdShort } from "@/domain/money";
import type { Briefing } from "@/server/briefing";
import { AiDraftBadge } from "./AiLabel";
import { ReadAloud } from "./ReadAloud";
import { Counter } from "@/ui/Counter";

/** Four numbers, each a link to the page that fixes it. A card is left out when the signed-in role may not read its data. */
export function TodayBriefing({ b }: { b: Briefing }) {
  const cards: { key: string; icon: typeof Wallet; label: string; value: React.ReactNode; note: string; href: string; warn: boolean }[] = [];
  if (b.patientsToday !== null) cards.push({ key: "patients", icon: CalendarClock, label: "Patients today", value: <Counter value={b.patientsToday} />, note: b.patientsToday === 0 ? "Nothing booked" : "Open the schedule", href: "/schedule", warn: false });
  if (b.claimsAtRisk) { const n = b.claimsAtRisk.denied + b.claimsAtRisk.stale; cards.push({ key: "claims", icon: ShieldAlert, label: "Claims at risk", value: <Counter value={n} />, note: n === 0 ? "None need work" : `${b.claimsAtRisk.denied} denied, ${b.claimsAtRisk.stale} unsent over a week`, href: "/claims", warn: n > 0 }); }
  if (b.casesWithLab !== null) cards.push({ key: "lab", icon: FlaskConical, label: "Cases with the lab", value: <Counter value={b.casesWithLab} />, note: b.casesWithLab === 0 ? "Nothing in production" : "Open the pipeline", href: "/cases", warn: false });
  if (b.overdueCents !== null) cards.push({ key: "overdue", icon: Wallet, label: "Balance over 30 days", value: usdShort(b.overdueCents), note: b.overdueCents === 0 ? "Nothing overdue" : "Open the aging report", href: "/billing/aging", warn: b.overdueCents > 0 });
  if (cards.length === 0) return null;
  // Built from the same four numbers shown below, so every sentence has a card to check it against.
  const parts: { text: string; href: string }[] = [];
  if (b.patientsToday !== null) parts.push({ href: "/schedule", text: b.patientsToday === 0 ? "Nothing is booked today." : `You have ${b.patientsToday} ${b.patientsToday === 1 ? "patient" : "patients"} on the schedule today.` });
  if (b.claimsAtRisk) { const n = b.claimsAtRisk.denied + b.claimsAtRisk.stale; parts.push({ href: "/claims", text: n === 0 ? "No claims need work." : `${n} ${n === 1 ? "claim needs" : "claims need"} attention: ${b.claimsAtRisk.denied} denied and ${b.claimsAtRisk.stale} unsent for over a week.` }); }
  if (b.casesWithLab !== null) parts.push({ href: "/cases", text: b.casesWithLab === 0 ? "No cases are with the lab." : `${b.casesWithLab} ${b.casesWithLab === 1 ? "case is" : "cases are"} in production at the lab.` });
  if (b.overdueCents !== null) parts.push({ href: "/billing/aging", text: b.overdueCents === 0 ? "Nothing is overdue." : `${usdShort(b.overdueCents)} is more than 30 days overdue.` });
  const spoken = `Good morning. ${parts.map((x) => x.text).join(" ")}`;
  return (
    <section aria-label="Today briefing" className="mt-5">
      <div className="mb-3 rounded-md border border-line bg-surface p-4 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-medium">Morning briefing</h2><span className="flex items-center gap-2"><AiDraftBadge /><ReadAloud text={spoken} /></span></div>
        <p className="mt-2 text-sm">{parts.map((x, i) => <span key={x.href}>{i > 0 && " "}<Link href={x.href} className="underline decoration-line underline-offset-2 hover:decoration-link">{x.text}</Link></span>)}</p>
        <p className="mt-1 text-xs text-muted">Built from the counts below. Demo data only.</p>
      </div>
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
