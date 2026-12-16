import { and, asc, gte, inArray, lt } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { getDb, type Db } from "@/db/client";
import { appointments, benefitSnapshots, insurancePolicies, procedureHistory } from "@/db/schema";
import { audit, type Actor } from "@/auth/audit";
import { assertCan } from "@/auth/permissions";
import { eligibilityProvider, type EligibilityProvider } from "@/adapters/eligibility";
import { getCdt, isCdtCode } from "@/domain/cdt";
import { frequencyHit } from "@/domain/planRules";
import { isActive } from "@/domain/schedule";
import { usd } from "@/domain/money";

export type Snapshot = typeof benefitSnapshots.$inferSelect;
const FRESH_MS = 24 * 3600_000;
const LOW_REMAINING = 20000;

/** Newest snapshot per patient, in one query. */
export async function latestSnapshots(db: Db, patientIds: string[]) {
  const map = new Map<string, Snapshot>();
  if (!patientIds.length) return map;
  const rows = await db.select().from(benefitSnapshots).where(inArray(benefitSnapshots.patientId, patientIds)).orderBy(asc(benefitSnapshots.version));
  for (const r of rows) map.set(r.patientId, r);
  return map;
}

export const snapshotIssues = (s: Snapshot): string[] => JSON.parse(s.issues);
export const isFresh = (s: Snapshot | undefined, now = new Date()) => !!s && now.getTime() - new Date(s.verifiedAt).getTime() < FRESH_MS;

/**
 * Verify everyone booked in the next `hours` (48 by default) who has no check from the last 24 hours.
 * Each check is stored as a new version.
 */
export async function verifyUpcoming(actor: Actor, opts: { now?: Date; hours?: number; provider?: EligibilityProvider } = {}) {
  assertCan(actor.role, "eligibility.verify");
  const db = getDb();
  const now = opts.now ?? new Date();
  const to = new Date(now.getTime() + (opts.hours ?? 48) * 3600_000);
  const appts = (await db.select().from(appointments).where(and(gte(appointments.startsAt, now.toISOString()), lt(appointments.startsAt, to.toISOString())))
    .orderBy(appointments.startsAt)).filter((a) => isActive(a.status) && a.status !== "completed");
  const ids = [...new Set(appts.map((a) => a.patientId))];
  const prior = await latestSnapshots(db, ids);
  const due = ids.filter((id) => !isFresh(prior.get(id), now));
  if (!due.length) return { checked: 0, attention: 0 };

  const policies = new Map((await db.select().from(insurancePolicies).where(inArray(insurancePolicies.patientId, due))).map((p) => [p.patientId, p]));
  const history = await db.select().from(procedureHistory).where(inArray(procedureHistory.patientId, due));
  const provider = opts.provider ?? eligibilityProvider;
  let attention = 0;

  for (const patientId of due) {
    const pol = policies.get(patientId);
    if (!pol) continue;
    const appt = appts.find((a) => a.patientId === patientId)!;
    const r = await provider.check({ carrier: pol.carrier, memberId: pol.memberId, annualMaxCents: pol.annualMax, usedYtdCents: pol.usedYtd, dateOfService: appt.startsAt });
    const code = appt.note && isCdtCode(appt.note) ? appt.note : null;
    const issues: string[] = [];
    if (r.error) issues.push(r.error);
    else {
      if (!r.active) issues.push("Plan is not active");
      if (r.remainingCents === 0) issues.push("Annual maximum used up");
      else if (r.remainingCents < LOW_REMAINING) issues.push(`Only ${usd(r.remainingCents)} of the annual maximum left`);
      if (code && r.waitingMajorUntil && getCdt(code).coverage === "major") issues.push(`Waiting period on major work until ${r.waitingMajorUntil}`);
      if (code && frequencyHit(code, null, history.filter((h) => h.patientId === patientId), new Date(appt.startsAt))) issues.push(`Frequency limit reached for ${code}`);
    }
    const status = r.error ? "failed" : issues.length ? "attention" : "verified";
    if (status !== "verified") attention++;
    const id = `bs_${randomUUID().slice(0, 8)}`;
    await db.insert(benefitSnapshots).values({
      id, patientId, version: (prior.get(patientId)?.version ?? 0) + 1, verifiedAt: now.toISOString(), mode: provider.mode, status,
      active: r.active, annualMax: r.annualMaxCents, remaining: r.remainingCents, deductible: r.deductibleCents, deductibleMet: r.deductibleMetCents,
      waitingMajorUntil: r.waitingMajorUntil, issues: JSON.stringify(issues),
    });
    await audit(db, actor, "write", "benefit_snapshot", id, `patient=${patientId} status=${status} mode=${provider.mode}`);
  }
  return { checked: due.length, attention };
}
