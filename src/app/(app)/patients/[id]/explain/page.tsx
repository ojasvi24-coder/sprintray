import { notFound } from "next/navigation";
import Link from "next/link";
import { PlanExplainer } from "@/components/PlanExplainer";
import { PageHeader } from "@/components/ui";
import { can } from "@/lib/permissions";
import { getChart } from "@/server/chart";
import { requireActor } from "@/server/session";
import { isId } from "@/server/validate";
import { logAiUse } from "@/modules/ai/claude";

export const dynamic = "force-dynamic";

export default async function ExplainPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isId(id)) notFound();
  const actor = await requireActor();
  const d = await getChart(actor, id);
  if (!d) notFound();
  const showMoney = can(actor.role, "patient.insurance.read");
  const items = d.plan.filter((i) => i.status !== "completed" && i.status !== "declined").map((i) => ({
    id: i.id, tooth: i.tooth, label: i.label, feeCents: i.feeCents, planCents: i.estimate?.insuranceCents ?? null, youCents: i.estimate?.patientCents ?? i.feeCents,
  }));
  await logAiUse(actor, "plan-explainer", "shown", "fallback", id);
  return (
    <main className="mx-auto max-w-3xl p-4 md:p-6">
      <p className="text-sm text-muted"><Link className="underline" href="/patients">Patients</Link> / <Link className="underline" href={`/patients/${id}`}>{d.patient.firstName} {d.patient.lastName}</Link> / Plan explained</p>
      <div className="mt-2"><PageHeader title="Plan explained" sub="A one-page, plain-language view of the treatment plan to share with the patient." /></div>
      <PlanExplainer patientId={id} first={d.patient.firstName} items={items} showMoney={showMoney} />
    </main>
  );
}
