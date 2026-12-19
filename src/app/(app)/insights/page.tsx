import { forbidden } from "next/navigation";
import Link from "next/link";
import { can } from "@/lib/permissions";
import { requireActor } from "@/server/session";
import { allMetrics, upcomingRisk } from "@/modules/insights/server";
import { SUPPORTED_QUESTIONS } from "@/modules/insights/ask";
import { MetricCard } from "@/modules/insights/MetricCard";
import { AskBox } from "@/modules/insights/AskBox";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { formatDateTime } from "@/domain/time";
import { getTimeZone } from "@/server/practice";

export const dynamic = "force-dynamic";

export default async function InsightsPage() {
  const actor = await requireActor();
  if (!can(actor.role, "insights.read")) forbidden();
  const [metrics, risk, tz] = await Promise.all([allMetrics(actor), upcomingRisk(actor), getTimeZone()]);
  return (
    <main className="mx-auto max-w-6xl p-6 space-y-6">
      <PageHeader title="Insights" sub="Production, collections, attendance, case speed and printer use for this practice." />
      <AskBox examples={SUPPORTED_QUESTIONS.slice(0, 4)} />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">{metrics.map((m) => <MetricCard key={m.id} m={m} />)}</div>
      <Card title="Visits most likely to be missed this week" aside={<Badge tone="info">Rules-based estimate</Badge>}>
        <p className="text-sm text-muted">Scores come from simple, visible rules (earlier missed visits, first visits, unconfirmed bookings). They are not a trained model and say nothing about any person beyond scheduling habits. Use them to decide who to call first.</p>
        {risk.length === 0 ? <div className="mt-3"><EmptyState>No upcoming visits in the next seven days.</EmptyState></div> : (
          <ul className="mt-3 divide-y divide-line">
            {risk.map((r) => (
              <li key={r.appointmentId} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <span><Link className="font-medium underline-offset-2 hover:underline" href={`/patients/${r.patientId}`}>{r.patient}</Link><span className="ml-2 text-sm text-muted">{r.kind}, {formatDateTime(r.startsAt, tz)}</span>
                  {r.risk.reasons.length > 0 && <span className="block text-xs text-muted">{r.risk.reasons.join(". ")}</span>}</span>
                <Badge tone={r.risk.level === "high" ? "error" : r.risk.level === "medium" ? "warn" : "ok"}>{Math.round(r.risk.score * 100)}% {r.risk.level}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </main>
  );
}
