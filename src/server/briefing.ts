import { can } from "@/lib/permissions";
import { zonedParts, zonedToUtc, addDays } from "@/domain/time";
import type { Actor } from "./audit";
import { getAging } from "./billing";
import { getDb } from "./db";
import { getTimeZone } from "./practice";

export interface Briefing {
  patientsToday: number | null;
  claimsAtRisk: { denied: number; stale: number } | null;
  casesWithLab: number | null;
  overdueCents: number | null;
}

const WITH_LAB = ["scan_received", "design_ready", "design_approved", "queued", "printing", "washing", "curing", "qc"];

/** The four numbers a practice checks first thing. Each is null when the role may not read that data, so the card is left out. */
export async function getBriefing(actor: Actor, now = new Date()): Promise<Briefing> {
  const db = getDb();
  const out: Briefing = { patientsToday: null, claimsAtRisk: null, casesWithLab: null, overdueCents: null };
  if (can(actor.role, "schedule.read")) {
    const tz = await getTimeZone();
    const day = zonedParts(now, tz).date;
    const rows = await db.appointment.findMany({ where: { deletedAt: null, status: { notIn: ["CANCELLED", "MISSED"] }, startsAt: { gte: zonedToUtc(day, 0, tz), lt: zonedToUtc(addDays(day, 1), 0, tz) } }, select: { patientId: true } });
    out.patientsToday = new Set(rows.map((r) => r.patientId)).size;
  }
  if (can(actor.role, "billing.read")) {
    // At risk: denied claims, and drafts that have sat for more than a week without being sent.
    const [denied, stale] = await Promise.all([
      db.claim.count({ where: { status: "rejected" } }),
      db.claim.count({ where: { status: "draft", createdAt: { lt: new Date(now.getTime() - 7 * 864e5) } } }),
    ]);
    out.claimsAtRisk = { denied, stale };
    const aging = await getAging(actor, now);
    out.overdueCents = aging.totals["31-60"] + aging.totals["61-90"] + aging.totals["90+"];
  }
  if (can(actor.role, "case.read")) out.casesWithLab = await db.case.count({ where: { state: { in: WITH_LAB } } });
  return out;
}
