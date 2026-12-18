import { getDb } from "@/server/db";
import { getTimeZone } from "@/server/practice";
import { zonedParts } from "@/domain/time";
import { usd } from "@/domain/money";

export interface Series { label: string; value: number }
export interface MetricResult { id: string; title: string; headline: string; detail: string; series: Series[]; unit: "usd" | "percent" | "count" | "hours" }
export interface MetricDef { id: string; title: string; question: string; keywords: string[]; run(now: Date): Promise<MetricResult> }

const MONTHS = 6;
const monthKey = (d: Date, tz: string) => zonedParts(d, tz).date.slice(0, 7);
const monthLabel = (k: string) => new Date(`${k}-15T12:00:00Z`).toLocaleString("en-US", { month: "short", timeZone: "UTC" });
function lastMonths(now: Date, tz: string): string[] {
  const [y, m] = monthKey(now, tz).split("-").map(Number);
  return Array.from({ length: MONTHS }, (_, i) => { const t = (y * 12 + (m - 1)) - (MONTHS - 1 - i); return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`; });
}

async function ledgerByMonth(now: Date, kinds: string[]) {
  const tz = await getTimeZone();
  const months = lastMonths(now, tz);
  const rows = await getDb().ledgerEntry.findMany({ where: { kind: { in: kinds }, at: { gte: new Date(now.getTime() - 200 * 86400_000), lte: now } }, select: { at: true, amountCents: true } });
  const sums = new Map(months.map((m) => [m, 0]));
  for (const r of rows) { const k = monthKey(r.at, tz); if (sums.has(k)) sums.set(k, sums.get(k)! + Math.abs(r.amountCents)); }
  return months.map((m) => ({ label: monthLabel(m), value: sums.get(m)! / 100 }));
}

export const METRICS: MetricDef[] = [
  {
    id: "production", title: "Production", question: "How much did we produce each month?", keywords: ["production", "produced", "revenue", "charges", "billed", "income"],
    async run(now) {
      const series = await ledgerByMonth(now, ["charge"]);
      const total = series.reduce((n, s) => n + s.value, 0);
      return { id: "production", title: "Production", headline: usd(Math.round(series[series.length - 1].value * 100)), detail: `Charges posted this month. ${usd(Math.round(total * 100))} over the last ${MONTHS} months.`, series, unit: "usd" };
    },
  },
  {
    id: "collections", title: "Collections", question: "How much did we collect each month?", keywords: ["collect", "payments", "paid", "cash"],
    async run(now) {
      const series = await ledgerByMonth(now, ["insurance_payment", "patient_payment"]);
      const total = series.reduce((n, s) => n + s.value, 0);
      return { id: "collections", title: "Collections", headline: usd(Math.round(series[series.length - 1].value * 100)), detail: `Insurance and patient payments this month. ${usd(Math.round(total * 100))} over ${MONTHS} months.`, series, unit: "usd" };
    },
  },
  {
    id: "noshow", title: "No-show rate", question: "What is our no-show rate?", keywords: ["no-show", "noshow", "no show", "missed", "broken", "cancel"],
    async run(now) {
      const tz = await getTimeZone();
      const months = lastMonths(now, tz);
      const rows = await getDb().appointment.findMany({ where: { deletedAt: null, startsAt: { gte: new Date(now.getTime() - 200 * 86400_000), lt: now }, status: { in: ["COMPLETED", "MISSED", "CHECKED_IN", "IN_PROGRESS"] } }, select: { startsAt: true, status: true } });
      const held = new Map(months.map((m) => [m, 0])); const missed = new Map(months.map((m) => [m, 0]));
      for (const r of rows) { const k = monthKey(r.startsAt, tz); if (!held.has(k)) continue; held.set(k, held.get(k)! + 1); if (r.status === "MISSED") missed.set(k, missed.get(k)! + 1); }
      const series = months.map((m) => ({ label: monthLabel(m), value: held.get(m)! ? Math.round((missed.get(m)! / held.get(m)!) * 1000) / 10 : 0 }));
      const totalHeld = [...held.values()].reduce((a, b) => a + b, 0); const totalMissed = [...missed.values()].reduce((a, b) => a + b, 0);
      const rate = totalHeld ? Math.round((totalMissed / totalHeld) * 1000) / 10 : 0;
      return { id: "noshow", title: "No-show rate", headline: `${rate}%`, detail: `${totalMissed} missed of ${totalHeld} scheduled visits in the last ${MONTHS} months.`, series, unit: "percent" };
    },
  },
  {
    id: "turnaround", title: "Case turnaround", question: "How long do cases take from scan to delivery?", keywords: ["turnaround", "turn around", "how long", "delivery", "delivered", "lead time", "speed"],
    async run(now) {
      const tz = await getTimeZone();
      const months = lastMonths(now, tz);
      const events = await getDb().caseEvent.findMany({ where: { type: { in: ["SCAN_RECEIVED", "DELIVERED"] }, at: { lte: now } }, select: { caseId: true, type: true, at: true } });
      const by = new Map<string, { s?: Date; d?: Date }>();
      for (const e of events) { const v = by.get(e.caseId) ?? {}; if (e.type === "SCAN_RECEIVED") v.s = e.at; else v.d = e.at; by.set(e.caseId, v); }
      const perMonth = new Map(months.map((m) => [m, [] as number[]])); const all: number[] = [];
      for (const v of by.values()) { if (!v.s || !v.d || v.d < v.s) continue; const h = (v.d.getTime() - v.s.getTime()) / 3600_000; all.push(h); perMonth.get(monthKey(v.d, tz))?.push(h); }
      const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : 0);
      return { id: "turnaround", title: "Case turnaround", headline: `${avg(all)} h`, detail: `Average hours from scan received to delivered across ${all.length} finished cases.`, series: months.map((m) => ({ label: monthLabel(m), value: avg(perMonth.get(m)!) })), unit: "hours" };
    },
  },
  {
    id: "printers", title: "Printer use", question: "How busy is the print queue?", keywords: ["printer", "printers", "print", "queue", "utilization", "utilisation", "resin"],
    async run() {
      const db = getDb();
      const [jobs, tanks] = await Promise.all([db.printJob.groupBy({ by: ["status"], _count: { _all: true } }), db.resinTank.findMany({ select: { material: true, capacityMl: true, remainingMl: true } })]);
      const n = (s: string) => jobs.find((j) => j.status === s)?._count._all ?? 0;
      const byMat = new Map<string, { cap: number; rem: number }>();
      for (const t of tanks) { const v = byMat.get(t.material) ?? { cap: 0, rem: 0 }; v.cap += t.capacityMl; v.rem += t.remainingMl; byMat.set(t.material, v); }
      const series = [...byMat.entries()].map(([label, v]) => ({ label, value: v.cap ? Math.round(((v.cap - v.rem) / v.cap) * 100) : 0 }));
      return { id: "printers", title: "Printer use", headline: `${n("printing")} printing`, detail: `${n("queued")} queued, ${n("printing")} printing, ${n("done")} finished. Bars show resin used per material (percent of tank capacity).`, series, unit: "percent" };
    },
  },
  {
    id: "unpaid", title: "Open balances", question: "Which patients owe us money?", keywords: ["owe", "owes", "balance", "balances", "outstanding", "unpaid", "receivable", "ar"],
    async run() {
      const rows = await getDb().ledgerEntry.groupBy({ by: ["patientId"], _sum: { amountCents: true } });
      const owing = rows.filter((r) => (r._sum.amountCents ?? 0) > 0).sort((a, b) => (b._sum.amountCents ?? 0) - (a._sum.amountCents ?? 0));
      const total = owing.reduce((n, r) => n + (r._sum.amountCents ?? 0), 0);
      const pts = await getDb().patient.findMany({ where: { id: { in: owing.slice(0, 5).map((r) => r.patientId) } }, select: { id: true, firstName: true, lastName: true } });
      const name = (id: string) => { const p = pts.find((x) => x.id === id); return p ? `${p.firstName} ${p.lastName[0]}.` : "Patient"; };
      return { id: "unpaid", title: "Open balances", headline: usd(total), detail: `${owing.length} accounts carry a balance. Largest five shown.`, series: owing.slice(0, 5).map((r) => ({ label: name(r.patientId), value: (r._sum.amountCents ?? 0) / 100 })), unit: "usd" };
    },
  },
];

export const getMetric = (id: string) => METRICS.find((m) => m.id === id);
