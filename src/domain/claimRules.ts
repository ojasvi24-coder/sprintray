// Claim Shield: a pre-submission scanner. The rules are data (rules/claim-rules.json); the checks are here.
// The limits are demo ASSUMPTIONS, not any payer's published policy.
import rules from "./rules/claim-rules.json";
import { getCdt, isCdtCode } from "./cdt";
import { frequencyHit, type Performed } from "./planRules";
import { isTooth } from "./teeth";

export type Attachment = "xray" | "perio_chart";
export interface ScanInput {
  lines: { cdtCode: string; tooth: string | null; surfaces: string | null }[];
  narrative: string | null;
  attachments: Attachment[];
  dateOfService: string;
  history: Performed[];
  asOf?: Date;
}
export interface Issue { ruleId: string; severity: "block" | "warn"; message: string; fix: string; action?: "narrative" | "surfaces" | Attachment }

export const MIN_NARRATIVE = 20;

export function scanClaim(input: ScanInput): Issue[] {
  const asOf = input.asOf ?? new Date();
  const hasNarrative = (input.narrative?.trim().length ?? 0) >= MIN_NARRATIVE;
  const found: Issue[] = [];
  for (const rule of rules) {
    for (const line of input.lines) {
      if (!isCdtCode(line.cdtCode)) continue;
      if ("codes" in rule && rule.codes && !rule.codes.includes(line.cdtCode)) continue;
      const issue = (extra: Partial<Issue> = {}) => found.push({
        ruleId: rule.id, severity: rule.severity as Issue["severity"],
        message: `${line.cdtCode}${line.tooth ? ` on ${line.tooth}` : ""} ${rule.message}`, fix: rule.fix, ...extra,
      });
      switch (rule.type) {
        case "narrative_required": if (!hasNarrative) issue({ action: "narrative" }); break;
        case "attachment_required": if (!input.attachments.includes(rule.attachment as Attachment)) issue({ action: rule.attachment as Attachment }); break;
        case "frequency":
          // A narrative cannot lift the limit, but it turns a sure denial into a reviewable claim.
          if (frequencyHit(line.cdtCode, line.tooth, input.history, new Date(input.dateOfService))) issue(hasNarrative ? { severity: "warn" } : { action: "narrative" });
          break;
        case "bundled":
          if (line.cdtCode === rule.code && input.lines.some((o) => o.cdtCode === rule.with && o.tooth === line.tooth)) issue();
          break;
        case "tooth_required": if (getCdt(line.cdtCode).tooth === "tooth" && !(line.tooth && isTooth(line.tooth))) issue(); break;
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
