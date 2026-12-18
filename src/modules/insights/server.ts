import { assertCan } from "@/lib/permissions";
import { audit, type Actor } from "@/server/audit";
import { getDb } from "@/server/db";
import { getTimeZone } from "@/server/practice";
import { zonedParts } from "@/domain/time";
import { METRICS, type MetricResult } from "./metrics";
import { matchMetric } from "./ask";
import { noShowRisk, type RiskResult } from "./risk";

export async function allMetrics(actor: Actor, now = new Date()): Promise<MetricResult[]> {
  assertCan(actor.role, "insights.read");
  return Promise.all(METRICS.map((m) => m.run(now)));
}

export async function askData(actor: Actor, question: string, now = new Date()): Promise<{ metric: MetricResult | null; message: string }> {
  assertCan(actor.role, "insights.read");
  const m = matchMetric(question);
  await audit(getDb(), actor, "insights.ask", "Metric", m?.id, m ? "matched" : "no metric");
  if (!m) return { metric: null, message: "I can only answer questions about the metrics listed below. Try one of those." };
  return { metric: await m.run(now), message: m.question };
}

export interface RiskRow { appointmentId: string; patientId: string; patient: string; startsAt: Date; kind: string; risk: RiskResult }

/** Upcoming visits ranked by no-show risk. History comes from this practice's own records. */
export async function upcomingRisk(actor: Actor, now = new Date(), days = 7): Promise<RiskRow[]> {
  assertCan(actor.role, "insights.read");
  const db = getDb(); const tz = await getTimeZone();
  const upcoming = await db.appointment.findMany({ where: { deletedAt: null, status: { in: ["SCHEDULED", "CONFIRMED"] }, startsAt: { gte: now, lt: new Date(now.getTime() + days * 86400_000) } }, include: { patient: { select: { id: true, firstName: true, lastName: true } } }, orderBy: { startsAt: "asc" }, take: 120 });
  const ids = [...new Set(upcoming.map((a) => a.patientId))];
  const past = await db.appointment.findMany({ where: { patientId: { in: ids }, deletedAt: null, startsAt: { lt: now } }, select: { patientId: true, status: true } });
  const hist = new Map<string, { v: number; m: number; c: number }>();
  for (const p of past) { const h = hist.get(p.patientId) ?? { v: 0, m: 0, c: 0 }; if (p.status === "COMPLETED") h.v++; else if (p.status === "MISSED") h.m++; else if (p.status === "CANCELLED") h.c++; hist.set(p.patientId, h); }
  return upcoming.map((a) => {
    const h = hist.get(a.patientId) ?? { v: 0, m: 0, c: 0 };
    const risk = noShowRisk({ priorVisits: h.v, priorMissed: h.m, priorCancelled: h.c, daysBooked: Math.max(0, Math.round((a.startsAt.getTime() - now.getTime()) / 86400_000)), hour: Math.floor(zonedParts(a.startsAt, tz).minutes / 60), unconfirmed: a.status === "SCHEDULED", kind: a.kind });
    return { appointmentId: a.id, patientId: a.patientId, patient: `${a.patient.firstName} ${a.patient.lastName}`, startsAt: a.startsAt, kind: a.kind, risk };
  }).sort((x, y) => y.risk.score - x.risk.score).slice(0, 12);
}
