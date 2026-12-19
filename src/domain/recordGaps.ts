// Early warnings: the records a claim will need, checked while the plan is accepted and when a case is delivered,
// not only when the claim is scanned. The same rule data drives it, so the two cannot disagree.
import rules from "./rules/claim-rules.json";
import { getProcedure, isProcedureCode } from "./procedures";
import type { Performed } from "./planRules";
import { payerOf, type Payer } from "./claimRules";

const EXAM_CODES = ["SR-101", "SR-102"];
const XRAY_CODES = ["SR-103", "SR-104"];
const EXAM_WINDOW_DAYS = 365;
const XRAY_WINDOW_DAYS = 36 * 30;

export interface RecordGap { code: string; kind: "exam" | "xray"; message: string }

export interface GapInput {
  procedureCodes: string[];
  carrier: string | null;
  history: Performed[];
  /** A radiograph image attached to the chart counts as an X-ray on file. */
  hasImage: boolean;
  asOf: Date;
}

const within = (h: Performed, codes: string[], days: number, asOf: Date) =>
  codes.includes(h.procedureCode) && asOf.getTime() - new Date(h.performedAt).getTime() <= days * 864e5;

export function recordGaps(input: GapInput): RecordGap[] {
  const payer: Payer = payerOf(input.carrier);
  const xrayRule = rules.find((r) => r.id === "xray") as { codes?: string[] } | undefined;
  const needsXray = new Set(xrayRule?.codes ?? []);
  const hasExam = input.history.some((h) => within(h, EXAM_CODES, EXAM_WINDOW_DAYS, input.asOf));
  const hasXray = input.hasImage || input.history.some((h) => within(h, XRAY_CODES, XRAY_WINDOW_DAYS, input.asOf));
  const out: RecordGap[] = [];
  for (const code of new Set(input.procedureCodes)) {
    if (!isProcedureCode(code)) continue;
    const label = getProcedure(code).label;
    if (!hasExam) out.push({ code, kind: "exam", message: `${label}: no exam on file in the last 12 months. Record an exam before delivery.` });
    if (payer === "insurance" && needsXray.has(code) && !hasXray) out.push({ code, kind: "xray", message: `${label}: no X-ray on file. The insurance claim will be blocked without a pre-op radiograph.` });
  }
  return out;
}
