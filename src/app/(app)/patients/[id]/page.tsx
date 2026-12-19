import Link from "next/link";
import { notFound } from "next/navigation";
import { requireActor } from "@/server/session";
import { can } from "@/lib/permissions";
import { getChart } from "@/server/chart";
import { friendlyInstant } from "@/domain/time";
import { getTimeZone } from "@/server/practice";
import { getNumbering } from "@/lib/numbering";
import { PerioChart } from "@/components/PerioChart";
import { getPerio } from "@/server/perio";
import { BillingPanel } from "@/components/BillingPanel";
import { getLedger } from "@/server/billing";
import { getClinicalNotes, getPatient } from "@/server/patients";
import { ChartWorkspace } from "@/components/ChartWorkspace";
import { DemographicsForm } from "@/components/DemographicsForm";
import { Badge, DemoBadge } from "@/components/ui";
import { usd } from "@/domain/money";
import { flags } from "@/modules/ai/flags";
import { SoapAssistant } from "@/modules/clinical/SoapAssistant";
import { isId } from "@/server/validate";

export const dynamic = "force-dynamic";

export default async function PatientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isId(id)) notFound();
  const actor = await requireActor();
  const chart = await getChart(actor, id);
  if (!chart) notFound();
  const detail = await getPatient(actor, id);
  const notes = can(actor.role, "notes.read") ? await getClinicalNotes(actor, id) : [];
  const p = chart.patient;
  const age = new Date().getFullYear() - Number(p.birthDate.slice(0, 4));
  const allergies = detail?.medical?.filter((m) => m.kind === "allergy") ?? [];
  const other = detail?.medical?.filter((m) => m.kind !== "allergy") ?? [];
  const policy = detail?.insurance?.[0];
  const numbering = await getNumbering();
  const tz = await getTimeZone();
  const perio = await getPerio(actor, id);
  const ledger = can(actor.role, "billing.read") ? await getLedger(actor, id) : null;
  return (
    <main className="mx-auto max-w-7xl p-4 md:p-6">
      <p className="text-sm text-muted"><Link className="underline" href="/patients">Patients</Link> / chart</p>
      <div className="flex flex-wrap items-end justify-between gap-3 mt-1">
        <h1 className="text-[32px] font-bold leading-tight">{p.firstName} {p.lastName}</h1>
        <p className="text-muted">{age} y · {p.sex === "F" ? "Female" : p.sex === "M" ? "Male" : p.sex}{policy ? ` · ${policy.carrier}` : ""}</p>
      </div>
      {can(actor.role, "patient.demographics.write") && <DemographicsForm patientId={id} firstName={p.firstName} lastName={p.lastName} city={p.city} state={p.state} phone={p.phone} email={p.email} address1={p.address1} postalCode={p.postalCode} guardianName={p.guardianName} guardianPhone={p.guardianPhone} />}
      {(p.phone || p.email || p.address1 || p.guardianName) && (
        <dl className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted">
          {p.phone && <div className="flex gap-1"><dt>Phone</dt><dd className="text-fg">{p.phone}</dd></div>}
          {p.email && <div className="flex gap-1"><dt>Email</dt><dd className="text-fg">{p.email}</dd></div>}
          {p.address1 && <div className="flex gap-1"><dt>Address</dt><dd className="text-fg">{[p.address1, p.city, p.state, p.postalCode].filter(Boolean).join(", ")}</dd></div>}
          {p.guardianName && <div className="flex gap-1"><dt>Guardian</dt><dd className="text-fg">{p.guardianName}{p.guardianPhone ? `, ${p.guardianPhone}` : ""}</dd></div>}
        </dl>
      )}
      {(allergies.length > 0 || other.length > 0) && (
        <div role="alert" aria-label="Medical alerts" className="mt-3 rounded-sm border border-danger bg-danger/10 px-3 py-2 text-sm">
          {allergies.length > 0 && <p><strong className="text-danger">Allergies:</strong> {allergies.map((a) => a.label).join(", ")}</p>}
          {other.length > 0 && <p className={allergies.length ? "mt-1" : ""}><strong className="text-warn">Medical history:</strong> {other.map((m) => m.label).join(", ")}</p>}
        </div>
      )}
      {detail && detail.medical === undefined && <p className="mt-3 text-sm text-muted">{detail.insurance === undefined ? "Medical history and insurance are hidden for your role." : "Medical history is hidden for your role."}</p>}
      {chart.verification && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <Badge tone={chart.verification.status === "verified" ? "ok" : chart.verification.status === "failed" ? "error" : "warn"}>
            {chart.verification.status === "verified" ? "Benefits verified" : chart.verification.issues.join(", ")}
          </Badge>
          <span className="text-muted">{usd(chart.verification.remaining)} left this year. Check v{chart.verification.version}.</span>
          <DemoBadge />
        </div>
      )}
      <ChartWorkspace
        patientId={id} conditions={chart.conditions.map((c) => ({ id: c.id, tooth: c.tooth, condition: c.condition, surfaces: c.surfaces, note: c.note }))}
        plan={chart.plan.map((i) => ({ id: i.id, phase: i.phase, tooth: i.tooth, procedureCode: i.procedureCode, label: i.label, status: i.status, feeCents: i.feeCents, estimate: i.estimate }))}
        cases={chart.cases.map((c) => ({ id: c.id, indication: c.indication, state: c.state }))}
        canWrite={can(actor.role, "clinical.write")} showMoney={can(actor.role, "patient.insurance.read")}
        numbering={numbering} pano={chart.pano?.src ?? null} gaps={chart.gaps.map((g) => g.message)} history={other.map((m) => m.label)}
        policy={policy ? { carrier: policy.carrier, annualMax: policy.annualMax, usedYtd: policy.usedYtd } : null}
      />
      {can(actor.role, "clinical.write") && flags.clinicalAssist() && <div className="mt-5"><SoapAssistant patientId={id} /></div>}
      <PerioChart patientId={id} saved={perio} canWrite={can(actor.role, "clinical.write")} numbering={numbering} />
      {ledger && <BillingPanel tz={tz} patientId={id} entries={ledger.entries} balanceCents={ledger.balanceCents} canWrite={can(actor.role, "billing.write")} />}
      {can(actor.role, "notes.read") && (
        <section aria-labelledby="timeline-h" className="mt-5 rounded-md border border-line bg-surface p-4">
          <h2 id="timeline-h" className="font-medium">Visit notes</h2>
          {notes.length === 0 ? <p className="mt-2 text-sm text-muted">No notes yet. Draft one above, then sign it to add it here.</p> : (
            <ol className="mt-3 space-y-3">
              {notes.map((n) => (
                <li key={n.id} className="border-l-2 border-line pl-3 text-sm">
                  <p className="text-muted">{friendlyInstant(n.createdAt, tz)} · {n.author} · {n.signedAt ? <Badge tone="ok">Signed</Badge> : <Badge tone="warn">Unsigned</Badge>}</p>
                  <p className="mt-1 whitespace-pre-line">{n.body}</p>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
    </main>
  );
}
