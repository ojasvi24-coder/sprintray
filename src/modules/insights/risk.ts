/**
 * No-show risk, rules-based and explainable. Weights are hand-set, not trained.
 * It is a planning aid for the front desk, not a judgement about a person.
 */
export interface RiskInput {
  priorVisits: number;
  priorMissed: number;
  priorCancelled: number;
  daysBooked: number; // lead time between booking and visit
  hour: number; // local start hour
  unconfirmed: boolean;
  kind: string;
}
export interface RiskResult { score: number; level: "low" | "medium" | "high"; reasons: string[] }

export function noShowRisk(i: RiskInput): RiskResult {
  let s = 0.08;
  const reasons: string[] = [];
  if (i.priorVisits === 0) { s += 0.1; reasons.push("First visit with the practice"); }
  if (i.priorMissed > 0) { s += Math.min(0.45, 0.22 * i.priorMissed); reasons.push(`${i.priorMissed} missed visit${i.priorMissed > 1 ? "s" : ""} before`); }
  if (i.priorCancelled > 1) { s += 0.08; reasons.push("Several earlier cancellations"); }
  if (i.daysBooked > 30) { s += 0.08; reasons.push("Booked more than a month ahead"); }
  if (i.hour <= 8) { s += 0.05; reasons.push("Early morning slot"); }
  if (i.unconfirmed) { s += 0.1; reasons.push("Not confirmed yet"); }
  if (/recall|hygiene|cleaning/i.test(i.kind)) { s += 0.04; reasons.push("Routine visits are missed more often than treatment visits"); }
  const score = Math.min(0.95, Math.round(s * 100) / 100);
  return { score, level: score >= 0.4 ? "high" : score >= 0.22 ? "medium" : "low", reasons };
}
