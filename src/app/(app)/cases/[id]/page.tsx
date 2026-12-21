import { showTooth } from "@/domain/teeth";
import { getNumbering } from "@/lib/numbering";
import { notFound } from "next/navigation";
import { requireActor } from "@/server/session";
import { getCase } from "@/server/cases";
import { CASE_STATES, stageLabel } from "@/domain/caseMachine";
import { MATERIAL_FOR_INDICATION, PRINT_MINUTES, WASH_MINUTES, CURE_MINUTES } from "@/domain/config";
import { getProcedure } from "@/domain/procedures";
import { MeshViewer } from "@/components/MeshViewer";
import { CaseActions } from "@/components/CaseActions";
import { ScanUpload } from "@/components/ScanUpload";
import { PrintPrepCard } from "@/components/PrintPrepCard";
import { getPrintPrep, uploadedFormat } from "@/server/scans";
import Link from "next/link";
import { LocalTime } from "@/components/LocalTime";
import { can } from "@/lib/permissions";
import { getTimeZone } from "@/server/practice";
import { isId } from "@/server/validate";
import { overdueDays } from "@/domain/overdue";
import { OverdueBadge } from "@/components/ui";
import { PrintTheater } from "@/components/PrintTheater";
import { predictReady, runSteps } from "@/domain/labEta";
import { Confetti } from "@/components/Confetti";

export const dynamic = "force-dynamic";
const usd = (c: number) => `$${(c / 100).toFixed(2)}`;

export default async function CasePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isId(id)) notFound();
  const actor = await requireActor();
  const numbering = await getNumbering();
  const d = await getCase(actor, id);
  if (!d) notFound();
  const tz = await getTimeZone();
  const prep = d.mesh ? await getPrintPrep(actor, d.mesh.id, d.mesh.key) : null;
  const c = d.case, idx = CASE_STATES.indexOf(c.state as (typeof CASE_STATES)[number]);
  const eta = predictReady(c.indication, c.state, new Date());
  const etaLabel = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", hour: "numeric", minute: "2-digit" }).format(eta.readyAt);
  const late = overdueDays(c.dueAt, c.state, tz);
  const mins = (PRINT_MINUTES[c.indication] ?? 30) + WASH_MINUTES + CURE_MINUTES;
  return (
    <main className="mx-auto max-w-7xl p-4 md:p-6">
      <p className="text-sm text-muted"><Link className="underline" href="/cases">Cases</Link> / <span className="capitalize">{c.indication.replace("_", " ")}</span>, {d.patient.name}</p>
      <div className="flex flex-wrap items-end justify-between gap-3 mt-1">
        <h1 className="text-[32px] font-bold leading-tight capitalize">{c.indication.replace("_", " ")}{d.item?.tooth ? ` · tooth ${showTooth(d.item.tooth, numbering)}` : ""}</h1>
        <p className="text-muted">{can(actor.role, "patient.read") ? <Link className="underline" href={`/patients/${d.patient.id}`}>{d.patient.name}</Link> : d.patient.name}{c.dueAt && <> · due <LocalTime tz={tz} iso={c.dueAt} /></>}{c.sameDay && <span className="text-warn"> · same day</span>}{late > 0 && <> · <OverdueBadge days={late} /></>}</p>
      </div>

      <ol aria-label="Progress" className="mt-4 flex gap-1 overflow-x-auto">
        {CASE_STATES.map((s, i) => (
          <li key={s} aria-current={i === idx ? "step" : undefined} className={`shrink-0 rounded-sm px-3 min-h-9 inline-flex items-center text-xs border ${i < idx ? "border-done text-done" : i === idx ? "border-progress bg-overlay text-fg font-medium" : "border-line text-muted"}`}>{stageLabel(s)}</li>
        ))}
      </ol>

      {!["delivered", "billed"].includes(c.state) && <PrintTheater steps={runSteps(c.indication)} state={c.state} etaLabel={etaLabel} basis={eta.basis} lateDays={late} />}
      {c.state === "delivered" && <Confetti />}

      <section aria-label="Next step" className="mt-4 rounded-md border border-line bg-surface p-4">
        <h2 className="font-medium">Next step</h2>
        <div className="mt-2"><CaseActions caseId={c.id} actions={d.actions} /></div>
        <p className="text-xs text-muted mt-3">Scan arrival, design, and printer steps are simulated in this prototype. Time per step is an assumption: about {mins} minutes from print start to cured, not a SprintRay spec.</p>
      </section>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <section aria-label="Scan">
          <h2 className="font-medium mb-2">Scan</h2>
          {d.mesh ? <MeshViewer key={d.mesh.src} src={d.mesh.src} format={uploadedFormat(d.mesh.key) ?? "glb"} label={uploadedFormat(d.mesh.key) ? "3D scan, uploaded file" : d.mesh.key.startsWith("mesh_") ? "3D intraoral scan, public sample mesh" : "3D scan, generated sample mesh"} checkMesh={!d.mesh.key.startsWith("mesh_")} /> : <p className="text-muted">No scan attached yet. Upload an STL or PLY file to see it here.</p>}
          {can(actor.role, "case.advance") && <ScanUpload caseId={c.id} hasScan={!!d.mesh} />}
          {prep && <PrintPrepCard prep={prep} />}
          {d.mesh && d.mesh.key.startsWith("mesh_") && <p className="text-xs text-muted mt-2">Public sample scan from a real patient (ProsthoObjects3D, CC BY 4.0), not this patient. <Link className="underline" href="/credits">Credits</Link></p>}
          {d.mesh && !uploadedFormat(d.mesh.key) && !d.mesh.key.startsWith("mesh_") && <p className="text-xs text-muted mt-2">Generated sample mesh, not a scan of this patient or of any person. <Link className="underline" href="/privacy">Data and privacy</Link></p>}
        </section>
        <div className="grid gap-5 content-start">
          <section aria-label="History" className="rounded-md border border-line bg-surface p-4">
            <h2 className="font-medium">History</h2>
            <ol className="mt-2 divide-y divide-line">
              {d.timeline.map((e) => (
                <li key={e.id} className="py-2 text-sm flex justify-between gap-3">
                  <span><span>{stageLabel(e.toState ?? "")}</span>{e.reason && <span className="text-muted"> · {e.reason}</span>}<span className="block text-xs text-muted">{e.actor}</span></span>
                  <span className="text-muted text-xs whitespace-nowrap"><LocalTime tz={tz} iso={e.at} /></span>
                </li>
              ))}
            </ol>
          </section>
          <section aria-label="Billing and material" className="rounded-md border border-line bg-surface p-4 text-sm">
            <h2 className="font-medium">Claim and material</h2>
            {d.lines.length === 0 && <p className="text-muted mt-2">{d.claim ? "Claim has no lines." : `The claim line (${d.item?.procedureCode ?? "procedure"}) is generated automatically when the case is delivered.`}</p>}
            {d.claim && <p className="mt-2">Claim <span className="capitalize">{d.claim.status}</span> · {d.claim.carrier}{d.claim.rejectReason && <span className="block text-danger">Rejected: {d.claim.rejectReason}</span>}</p>}
            {d.lines.map((l) => <p key={l.id} className="text-muted">{l.procedureCode} {getProcedure(l.procedureCode).label}{l.tooth ? ` · ${showTooth(l.tooth, numbering)}` : ""} · fee {usd(l.feeCents)} · resin cost {usd(l.materialCostCents)}</p>)}
            <p className="mt-2 text-muted">Material: {MATERIAL_FOR_INDICATION[c.indication]}{d.uses.length > 0 ? ` · lot ${d.uses[0].lotNo}, ${d.uses[0].ml.toFixed(1)} ml` : ""}</p>
          </section>
        </div>
      </div>
    </main>
  );
}
