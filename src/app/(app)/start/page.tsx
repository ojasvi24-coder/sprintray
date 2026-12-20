import Link from "next/link";
import { ArrowRight, CalendarClock, ClipboardCheck, CreditCard, FlaskConical, ShieldCheck, Stethoscope } from "lucide-react";
import { requireActor } from "@/server/session";
import { can, type Permission } from "@/lib/permissions";
import { getDb } from "@/server/db";
import { DemoBadge, PageHeader, btnPrimary } from "@/components/ui";

export const dynamic = "force-dynamic";

/** One guided path through the product, about three minutes. Each step opens the real screen on real sample data. */
export default async function StartHere() {
  const actor = await requireActor();
  const db = getDb();
  const hero = await db.case.findFirst({ where: { sameDay: true }, orderBy: { createdAt: "desc" }, select: { id: true, patientId: true, patient: { select: { firstName: true, lastName: true } } } });
  const claim = hero ? await db.claim.findFirst({ where: { patientId: hero.patientId }, orderBy: { createdAt: "desc" }, select: { id: true } }) : null;
  const patient = hero ? `/patients/${hero.patientId}` : "/patients";
  const name = hero ? `${hero.patient.firstName} ${hero.patient.lastName}` : "a patient";
  const steps: { icon: typeof Stethoscope; title: string; body: string; href: string; cta: string; perm: Permission }[] = [
    { icon: Stethoscope, title: "1. Chart a finding", body: `Open ${name}'s chart, tap a tooth and record a finding with its surfaces. Shapes and colors mark each state.`, href: patient, cta: "Open the chart", perm: "chart.read" },
    { icon: ClipboardCheck, title: "2. Sign a note", body: "Dictate or type a visit note. Every line is sorted into SOAP, and nothing signs until each line has a home.", href: `${patient}#notes`, cta: "Write a note", perm: "notes.read" },
    { icon: FlaskConical, title: "3. Follow the lab case", body: "Accepting a crown starts a case. Watch it move from planned through print, wash and cure to delivered.", href: hero ? `/cases/${hero.id}` : "/cases", cta: "Open the case", perm: "case.read" },
    { icon: ShieldCheck, title: "4. Let Claim Shield check the claim", body: "The delivered case drafts a claim. Claim Shield checks what that payer needs, and says exactly what is missing.", href: claim ? `/claims/${claim.id}` : "/claims", cta: "See Claim Shield", perm: "billing.read" },
    { icon: CreditCard, title: "5. Post a payment", body: "Record a patient payment, see the ledger and balance update, and print the statement.", href: `${patient}#billing`, cta: "Open billing", perm: "billing.read" },
    { icon: CalendarClock, title: "6. Book with conflict handling", body: "Try to book over a taken slot. The app names who is there and offers the next free time in one click.", href: "/schedule/new", cta: "Book a visit", perm: "schedule.write" },
  ];
  const mine = steps.filter((s) => can(actor.role, s.perm));
  return (
    <main className="mx-auto max-w-4xl p-4 md:p-6 space-y-4">
      <PageHeader title="Start here" sub="A three minute path through the product: chart, note, lab case, claim, payment, schedule. All sample data is fictional."><DemoBadge /></PageHeader>
      <ol className="grid gap-3 md:grid-cols-2">
        {mine.map((s) => (
          <li key={s.title} className="rounded-md border border-line bg-surface p-4 shadow-card">
            <s.icon aria-hidden className="size-5 text-link" />
            <h2 className="mt-2 font-medium">{s.title}</h2>
            <p className="mt-1 text-sm text-muted">{s.body}</p>
            <Link href={s.href} className={`${btnPrimary} mt-3`}>{s.cta}<ArrowRight aria-hidden className="size-4" /></Link>
          </li>
        ))}
      </ol>
      {mine.length < steps.length && <p className="text-sm text-muted">Some steps need another role. Switch roles from the account menu to see the rest.</p>}
    </main>
  );
}
