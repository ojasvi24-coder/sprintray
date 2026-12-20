import Link from "next/link";
import { ArrowRight, Check, CalendarClock, ClipboardCheck, CreditCard, FlaskConical, ShieldCheck, Stethoscope } from "lucide-react";
import { requireActor } from "@/server/session";
import { can, type Permission } from "@/lib/permissions";
import { getDb } from "@/server/db";
import { AutoRefresh } from "@/components/AutoRefresh";
import { ProgressRing } from "@/components/ProgressRing";
import { ResetDemo } from "@/components/ResetDemo";
import { demoMode } from "@/lib/demo";
import { startProgress, type StepId } from "@/server/startProgress";
import { DemoBadge, PageHeader, btnPrimary, btnSecondary } from "@/components/ui";

export const dynamic = "force-dynamic";

/** One guided path through the product, about three minutes. Each step opens the real screen on real sample data. */
export default async function StartHere() {
  const actor = await requireActor();
  const db = getDb();
  const hero = await db.case.findFirst({ where: { sameDay: true }, orderBy: { createdAt: "desc" }, select: { id: true, patientId: true, patient: { select: { firstName: true, lastName: true } } } });
  const claim = hero ? await db.claim.findFirst({ where: { patientId: hero.patientId }, orderBy: { createdAt: "desc" }, select: { id: true } }) : null;
  const patient = hero ? `/patients/${hero.patientId}` : "/patients";
  const name = hero ? `${hero.patient.firstName} ${hero.patient.lastName}` : "a patient";
  const progress = await startProgress();
  const steps: { id: StepId; icon: typeof Stethoscope; title: string; body: string; href: string; cta: string; perm: Permission }[] = [
    { id: "chart", icon: Stethoscope, title: "1. Chart a finding", body: `Open ${name}'s chart, tap a tooth and record a finding with its surfaces. Shapes and colors mark each state.`, href: patient, cta: "Open the chart", perm: "chart.read" },
    { id: "note", icon: ClipboardCheck, title: "2. Sign a note", body: "Dictate or type a visit note. Every line is sorted into SOAP, and nothing signs until each line has a home.", href: `${patient}#notes`, cta: "Write a note", perm: "notes.read" },
    { id: "case", icon: FlaskConical, title: "3. Follow the lab case", body: "Accepting a crown starts a case. Watch it move from planned through print, wash and cure to delivered.", href: hero ? `/cases/${hero.id}` : "/cases", cta: "Open the case", perm: "case.read" },
    { id: "claim", icon: ShieldCheck, title: "4. Let Claim Shield check the claim", body: "The delivered case drafts a claim. Claim Shield checks what that payer needs, and says exactly what is missing.", href: claim ? `/claims/${claim.id}` : "/claims", cta: "See Claim Shield", perm: "billing.read" },
    { id: "payment", icon: CreditCard, title: "5. Post a payment", body: "Record a patient payment, see the ledger and balance update, and print the statement.", href: `${patient}#billing`, cta: "Open billing", perm: "billing.read" },
    { id: "booking", icon: CalendarClock, title: "6. Book with conflict handling", body: "Try to book over a taken slot. The app names who is there and offers the next free time in one click.", href: "/schedule/new", cta: "Book a visit", perm: "schedule.write" },
  ];
  const mine = steps.filter((s) => can(actor.role, s.perm));
  const done = mine.filter((s) => progress[s.id]).length;
  return (
    <main className="mx-auto max-w-4xl p-4 md:p-6 space-y-4">
      <AutoRefresh />
      <PageHeader title="Start here" sub="A three minute path through the product: chart, note, lab case, claim, payment, schedule. All sample data is fictional."><DemoBadge /></PageHeader>
      <section aria-label="Progress" className="flex flex-wrap items-center gap-4 rounded-md border border-line bg-surface p-4">
        <ProgressRing done={done} total={mine.length} />
        <div>
          <p className="font-medium">{done === mine.length && mine.length > 0 ? "All steps done" : `${done} of ${mine.length} steps done`}</p>
          <p className="text-sm text-muted">Each step ticks itself when you finish it in the app. This list updates on its own.</p>
        </div>
      </section>
      <ol className="grid gap-3 md:grid-cols-2">
        {mine.map((s) => {
          const ok = progress[s.id];
          return (
            <li key={s.id} data-step={s.id} data-done={ok} className={`rounded-md border bg-surface p-4 shadow-card ${ok ? "border-done" : "border-line"}`}>
              <div className="flex items-center justify-between gap-2">
                <s.icon aria-hidden className="size-5 text-link" />
                <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${ok ? "border-done text-done" : "border-line text-muted"}`}>{ok ? <><Check aria-hidden className="size-3" />Done</> : "To do"}</span>
              </div>
              <h2 className="mt-2 font-medium">{s.title}</h2>
              <p className="mt-1 text-sm text-muted">{s.body}</p>
              <Link href={s.href} className={`${ok ? btnSecondary : btnPrimary} mt-3`}>{ok ? "Open again" : s.cta}<ArrowRight aria-hidden className="size-4" /></Link>
            </li>
          );
        })}
      </ol>
      {mine.length < steps.length && <p className="text-sm text-muted">Some steps need another role. Switch roles from the account menu to see the rest.</p>}
      {demoMode() && (can(actor.role, "team.manage") ? <ResetDemo /> : <p className="text-sm text-muted">Only a practice manager can reset the demo data. Switch to the practice manager role from the account menu.</p>)}
    </main>
  );
}
