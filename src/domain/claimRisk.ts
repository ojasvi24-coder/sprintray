import type { Issue } from "./claimRules";

export type RiskLevel = "low" | "medium" | "high";
export interface Risk { level: RiskLevel; reasons: { text: string; fix: string; severity: "block" | "warn" }[]; headline: string }

/**
 * A denial-risk reading from what Claim Shield already found. It is a rules summary, not a prediction from a model:
 * any blocking problem, or a denial already on file, is high; a warning only is medium; nothing found is low.
 */
export function claimRisk(issues: readonly Issue[], status: string, rejectReason?: string | null): Risk {
  const seen = new Set<string>();
  const reasons = issues.filter((i) => { const k = `${i.message}|${i.fix}`; if (seen.has(k)) return false; seen.add(k); return true; }).map((i) => ({ text: i.message, fix: i.fix, severity: i.severity }));
  if (status === "rejected") reasons.unshift({ text: `The carrier denied this claim: ${rejectReason ?? "no reason given"}`, fix: "Fix what the denial names, then resubmit or send an appeal.", severity: "block" });
  const blocks = reasons.filter((r) => r.severity === "block").length;
  const level: RiskLevel = blocks > 0 ? "high" : reasons.length > 0 ? "medium" : "low";
  const headline = level === "high" ? `High risk: ${blocks} thing${blocks > 1 ? "s" : ""} would likely get this denied` : level === "medium" ? "Medium risk: worth a second look before sending" : "Low risk: the checks pass";
  return { level, reasons, headline };
}
