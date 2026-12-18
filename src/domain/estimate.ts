import { estimate, getProcedure, type Estimate } from "./procedures";
import { frequencyHit, type Performed } from "./planRules";
import { usd } from "./money";

export interface Benefits {
  active: boolean;
  remaining: number; // cents left of the annual maximum
  deductible: number;
  deductibleMet: number;
  coverageBasic: number;
  coverageMajor: number;
  waitingMajorUntil: string | null; // ISO date
}
export interface PlanLine { id: string; code: string; tooth: string | null; phase: number }
export interface PlanEstimate {
  lines: Map<string, Estimate>;
  totalFeeCents: number;
  totalInsuranceCents: number;
  totalPatientCents: number;
  remainingAfterCents: number;
}

const noCoverage = (code: string, why: string): Estimate => {
  const fee = getProcedure(code).feeCents;
  return { feeCents: fee, insuranceCents: 0, patientCents: fee, cappedByAnnualMax: false, deductibleAppliedCents: 0, explain: [why, `Patient owes ${usd(fee)}.`] };
};

/**
 * Estimate a whole plan. Lines are priced in phase order and each one consumes what the one before it
 * left: annual maximum, deductible and frequency allowance. So the totals can never promise more than
 * the plan has.
 */
export function estimatePlan(lines: readonly PlanLine[], benefits: Benefits | null, history: readonly Performed[] = [], asOf = new Date()): PlanEstimate {
  const out = new Map<string, Estimate>();
  let remaining = benefits?.remaining ?? 0;
  let dedLeft = benefits ? Math.max(0, benefits.deductible - benefits.deductibleMet) : 0;
  const used: Performed[] = [...history];
  for (const l of [...lines].sort((a, b) => a.phase - b.phase || a.id.localeCompare(b.id))) {
    const def = getProcedure(l.code);
    let e: Estimate;
    if (!benefits) e = estimate(l.code, null);
    else if (!benefits.active) e = noCoverage(l.code, "The plan is not active.");
    else if (def.coverage === "major" && benefits.waitingMajorUntil && new Date(benefits.waitingMajorUntil) > asOf) {
      e = noCoverage(l.code, `Waiting period on major work until ${benefits.waitingMajorUntil}.`);
    } else {
      const hit = frequencyHit(l.code, l.tooth, used, asOf);
      if (hit) e = noCoverage(l.code, `Frequency limit: ${hit.max} per ${hit.months} months${hit.perTooth ? " per tooth" : ""}.`);
      else {
        e = estimate(l.code, { annualMax: remaining, usedYtd: 0, coverageBasic: benefits.coverageBasic, coverageMajor: benefits.coverageMajor }, { deductibleRemainingCents: dedLeft });
        remaining -= e.insuranceCents;
        dedLeft -= e.deductibleAppliedCents;
      }
    }
    used.push({ procedureCode: l.code, tooth: l.tooth, performedAt: asOf.toISOString() });
    out.set(l.id, e);
  }
  const all = [...out.values()];
  const sum = (f: (e: Estimate) => number) => all.reduce((a, e) => a + f(e), 0);
  return { lines: out, totalFeeCents: sum((e) => e.feeCents), totalInsuranceCents: sum((e) => e.insuranceCents), totalPatientCents: sum((e) => e.patientCents), remainingAfterCents: remaining };
}
