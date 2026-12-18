import { assertCan } from "@/lib/permissions";
import { eligibilityProvider, type EligibilityProvider } from "@/adapters/eligibility";
import { frequencyHit } from "@/domain/planRules";
import { getProcedure, isProcedureCode } from "@/domain/procedures";
import { usd } from "@/domain/money";
import { audit, created, type Actor } from "./audit";
import { getDb, type Db } from "./db";

export type Snapshot = NonNullable<Awaited<ReturnType<Db["benefitSnapshot"]["findFirst"]>>>;
const FRESH_MS = 24 * 3600_000;
const LOW_REMAINING = 20000;

/** Newest snapshot per patient, in one query. */
export async function latestSnapshots(db: Db, patientIds: string[]) {
  const rows = patientIds.length ? await db.benefitSnapshot.findMany({ where: { patientId: { in: patientIds } }, orderBy: { version: "asc" } }) : [];
  return new Map<string, Snapshot>(rows.map((r) => [r.patientId, r]));
}
export const snapshotIssues = (s: Snapshot): string[] => s.issues;
export const isFresh = (s: Snapshot | undefined, now = new Date()) => !!s && now.getTime() - s.verifiedAt.getTime() < FRESH_MS;

/** Verify everyone booked in the next `hours` who has no check from the last 24. Each check is a new version. */
export async function verifyUpcoming(actor: Actor, opts: { now?: Date; hours?: number; provider?: EligibilityProvider } = {}) {
  assertCan(actor.role, "eligibility.verify");
  const db = getDb();
  const now = opts.now ?? new Date();
  const to = new Date(now.getTime() + (opts.hours ?? 48) * 3600_000);
  const appts = await db.appointment.findMany({
    where: { deletedAt: null, startsAt: { gte: now, lt: to }, status: { notIn: ["CANCELLED", "MISSED", "COMPLETED"] } },
    orderBy: { startsAt: "asc" }, include: { procedureType: true },
  });
  const ids = [...new Set(appts.map((a) => a.patientId))];
  const prior = await latestSnapshots(db, ids);
  const due = ids.filter((id) => !isFresh(prior.get(id), now));
  if (!due.length) return { checked: 0, attention: 0 };

  const policies = new Map((await db.insurancePolicy.findMany({ where: { patientId: { in: due } } })).map((p) => [p.patientId, p]));
  const history = await db.procedureHistory.findMany({ where: { patientId: { in: due } } });
  const provider = opts.provider ?? eligibilityProvider;
  let attention = 0, checked = 0;

  for (const patientId of due) {
    const pol = policies.get(patientId);
    if (!pol) continue;
    const appt = appts.find((a) => a.patientId === patientId)!;
    const r = await provider.check({ carrier: pol.carrier, memberId: pol.memberId, annualMaxCents: pol.annualMax, usedYtdCents: pol.usedYtd, dateOfService: appt.startsAt.toISOString() });
    const code = appt.procedureType && isProcedureCode(appt.procedureType.code) ? appt.procedureType.code : null;
    const issues: string[] = [];
    if (r.error) issues.push(r.error);
    else {
      if (!r.active) issues.push("Plan is not active");
      if (r.remainingCents === 0) issues.push("Annual maximum used up");
      else if (r.remainingCents < LOW_REMAINING) issues.push(`Only ${usd(r.remainingCents)} of the annual maximum left`);
      if (code && r.waitingMajorUntil && getProcedure(code).coverage === "major") issues.push(`Waiting period on major work until ${r.waitingMajorUntil}`);
      if (code && frequencyHit(code, null, history.filter((h) => h.patientId === patientId), appt.startsAt)) issues.push(`Frequency limit reached for ${code}`);
    }
    const status = r.error ? "failed" : issues.length ? "attention" : "verified";
    if (status !== "verified") attention++;
    checked++;
    const data = {
      patientId, version: (prior.get(patientId)?.version ?? 0) + 1, verifiedAt: now, mode: provider.mode, status,
      active: r.active, annualMax: r.annualMaxCents, remaining: r.remainingCents, deductible: r.deductibleCents, deductibleMet: r.deductibleMetCents,
      waitingMajorUntil: r.waitingMajorUntil, issues,
    };
    const row = await db.benefitSnapshot.create({ data });
    await audit(db, actor, "create", "benefit_snapshot", row.id, `patient=${patientId} status=${status} mode=${provider.mode}`, created(data));
  }
  return { checked, attention };
}
