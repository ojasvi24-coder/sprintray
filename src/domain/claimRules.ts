// Claim Shield: a pre-submission scanner. The rules are data (rules/claim-rules.json); the checks are here.
// The limits are demo ASSUMPTIONS, not any payer's published policy.
import rules from "./rules/claim-rules.json";
import { getProcedure, isProcedureCode } from "./procedures";
import { frequencyHit, type Performed } from "./planRules";
import { isTooth, showTooth, type Numbering } from "./teeth";

export type Attachment = "xray" | "perio_chart";
export type Payer = "insurance" | "self_pay";
/** A claim with no carrier, or the self-pay placeholder, is billed to the patient and has no payer rules. */
export function payerOf(carrier: string | null | undefined): Payer { return !carrier || /^self[\s_-]?pay$/i.test(carrier.trim()) ? "self_pay" : "insurance"; }

export interface ScanInput {
  payer?: Payer;
  lines: { procedureCode: string; tooth: string | null; surfaces: string | null }[];
  narrative: string | null;
  attachments: Attachment[];
  dateOfService: string;
  history: Performed[];
  asOf?: Date;
  numbering?: Numbering;
}
export interface Issue { ruleId: string; severity: "block" | "warn"; message: string; fix: string; action?: "narrative" | "surfaces" | Attachment }

export const MIN_NARRATIVE = 20;

export function scanClaim(input: ScanInput): Issue[] {
  const asOf = input.asOf ?? new Date();
  const hasNarrative = (input.narrative?.trim().length ?? 0) >= MIN_NARRATIVE;
  const found: Issue[] = [];
  const payer = input.payer ?? "insurance";
  for (const rule of rules) {
    if ("payers" in rule && rule.payers && !(rule.payers as string[]).includes(payer)) continue;
    for (const line of input.lines) {
      if (!isProcedureCode(line.procedureCode)) continue;
      if ("codes" in rule && rule.codes && !rule.codes.includes(line.procedureCode)) continue;
      const issue = (extra: Partial<Issue> = {}) => found.push({
        ruleId: rule.id, severity: rule.severity as Issue["severity"],
        message: `${line.procedureCode}${line.tooth ? ` on ${showTooth(line.tooth, input.numbering ?? "fdi")}` : ""} ${rule.message}`, fix: rule.fix, ...extra,
      });
      switch (rule.type) {
        case "narrative_required": if (!hasNarrative) issue({ action: "narrative" }); break;
        case "attachment_required": if (!input.attachments.includes(rule.attachment as Attachment)) issue({ action: rule.attachment as Attachment }); break;
        case "frequency":
          // A narrative cannot lift the limit, but it turns a sure denial into a reviewable claim.
          if (frequencyHit(line.procedureCode, line.tooth, input.history, new Date(input.dateOfService))) issue(hasNarrative ? { severity: "warn" } : { action: "narrative" });
          break;
        case "bundled":
          if (line.procedureCode === rule.code && input.lines.some((o) => o.procedureCode === rule.with && o.tooth === line.tooth)) issue();
          break;
        case "tooth_required": if (getProcedure(line.procedureCode).tooth === "tooth" && !(line.tooth && isTooth(line.tooth))) issue(); break;
        case "posterior_only": if (line.tooth && /^[1-4][1-3]$/.test(line.tooth)) issue(); break;
        case "surface_count": if ((line.surfaces ?? "").length !== rule.count) issue({ action: "surfaces" }); break;
        case "timely_filing": {
          const age = Math.floor((asOf.getTime() - new Date(input.dateOfService).getTime()) / 864e5);
          if (age > rule.warnDays!) issue(age > rule.limitDays! ? {} : { severity: "warn" });
          break;
        }
      }
    }
  }
  return found;
}
export const blocking = (issues: Issue[]) => issues.filter((i) => i.severity === "block");
