import { showTooth } from "@/domain/teeth";
import { getNumbering } from "@/lib/numbering";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireActor } from "@/server/session";
import { can } from "@/lib/permissions";
import { getClaim } from "@/server/claims";
import { ClaimWorkspace } from "@/components/ClaimWorkspace";
import { DemoBadge, PageHeader } from "@/components/ui";
import { friendlyDate } from "@/domain/time";
import { getProcedure } from "@/domain/procedures";
import { getTimeZone } from "@/server/practice";

export const dynamic = "force-dynamic";

export default async function ClaimPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await requireActor();
  const numbering = await getNumbering();
  const tz = await getTimeZone();
  const d = await getClaim(actor, id);
  if (!d) notFound();
  const suggestion = d.suggestion ? { id: d.suggestion.id, output: JSON.parse(d.suggestion.output) as { letter: string; missing: string[] }, version: d.suggestion.promptVersion ?? "" } : null;
  return (
    <main className="mx-auto max-w-5xl p-6">
      <p className="text-sm text-muted"><Link className="underline" href="/claims">Claims</Link> / {d.patient.name}, {friendlyDate((d.claim.dateOfService ?? d.claim.createdAt).slice(0, 10))}</p>
      <PageHeader title={d.patient.name} sub={`${d.claim.carrier}, service ${friendlyDate((d.claim.dateOfService ?? d.claim.createdAt).slice(0, 10))}`}><DemoBadge /></PageHeader>
      <ClaimWorkspace
        id={d.claim.id} patientId={d.claim.patientId} status={d.claim.status} narrative={d.claim.narrative ?? ""} rejectReason={d.claim.rejectReason} appealDraft={d.claim.appealDraft}
        reference={d.claim.payload ? (JSON.parse(d.claim.payload) as { reference?: string }).reference ?? null : null}
        lines={d.lines.map((l) => ({ id: l.id, procedureCode: l.procedureCode, label: getProcedure(l.procedureCode).label, tooth: l.tooth ? showTooth(l.tooth, numbering) : null, surfaces: l.surfaces ?? "", feeCents: l.feeCents }))}
        attachments={d.attachments.map((a) => a.kind)} issues={d.issues} suggestion={suggestion} canWrite={can(actor.role, "billing.write")}
        canClinical={can(actor.role, "claim.clinical")} signedBy={d.claim.narrativeSignedBy} signedAt={d.claim.narrativeSignedAt}
        payment={d.payment} accountBalanceCents={d.accountBalanceCents} tz={tz}
      />
    </main>
  );
}
