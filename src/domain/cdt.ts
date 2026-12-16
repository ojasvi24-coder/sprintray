// CDT code table for the demo.
//
// LEGAL: CDT codes and descriptors are copyrighted by the American Dental Association. This table
// carries code NUMBERS (needed to show how a claim line links to a case) with my own paraphrased
// labels. It is a small subset, not the CDT. Do not extend it with ADA descriptor text.
//
// VERIFICATION: the code numbers come from general knowledge of the CDT and were NOT checked against
// a licensed CDT copy (the book is paywalled). Verify against a licensed edition before any real use.
//
// ASSUMPTIONS (mine, not SprintRay's and not any payer's): every fee, the coverage class of each
// code, preventive coverage at 100 percent, and the deductible. Edit them here, nowhere else.

export type CdtCategory =
  | "diagnostic" | "preventive" | "restorative" | "fixed_prosthodontics" | "implant"
  | "removable_prosthodontics" | "oral_surgery" | "orthodontic" | "adjunctive";
export type CoverageClass = "preventive" | "basic" | "major";
export type ToothRule = "tooth" | "arch" | "none"; // what the claim line must reference

export interface CdtCode {
  code: string;
  label: string; // paraphrased, not ADA text
  category: CdtCategory;
  coverage: CoverageClass;
  tooth: ToothRule;
  feeCents: number; // assumption
  /** The SprintRay-style case indication this code bills, if it is produced in a case. */
  indication: "crown" | "night_guard" | "surgical_guide" | "retainer" | "denture" | "hybrid_denture" | "aligner_model" | null;
}

const c = (code: string, label: string, category: CdtCategory, coverage: CoverageClass, tooth: ToothRule, feeCents: number, indication: CdtCode["indication"] = null): CdtCode =>
  ({ code, label, category, coverage, tooth, feeCents, indication });

export const CDT_CODES = [
  c("D0120", "Periodic exam", "diagnostic", "preventive", "none", 6500),
  c("D0150", "Comprehensive exam", "diagnostic", "preventive", "none", 9500),
  c("D0220", "Periapical image, first", "diagnostic", "preventive", "tooth", 3500),
  c("D0330", "Panoramic image", "diagnostic", "preventive", "none", 12000),
  c("D1110", "Cleaning, adult", "preventive", "preventive", "none", 12500),
  c("D4341", "Deep cleaning, one quadrant", "preventive", "basic", "none", 28000),
  c("D2391", "Filling, resin, one surface, back tooth", "restorative", "basic", "tooth", 21000),
  c("D2740", "Crown, ceramic", "fixed_prosthodontics", "major", "tooth", 118000, "crown"),
  c("D2799", "Crown, provisional", "fixed_prosthodontics", "basic", "tooth", 28000),
  c("D2950", "Core build-up under a crown", "restorative", "major", "tooth", 26000),
  c("D6010", "Implant body placement", "implant", "major", "tooth", 215000),
  c("D6057", "Custom implant abutment", "implant", "major", "tooth", 82000),
  c("D6058", "Crown on implant abutment, ceramic", "implant", "major", "tooth", 138000, "crown"),
  c("D6190", "Implant guide, surgical or radiographic", "implant", "major", "arch", 48000, "surgical_guide"),
  c("D7140", "Extraction, erupted tooth", "oral_surgery", "basic", "tooth", 24000),
  c("D5110", "Complete denture, upper", "removable_prosthodontics", "major", "arch", 175000, "denture"),
  c("D5120", "Complete denture, lower", "removable_prosthodontics", "major", "arch", 175000, "denture"),
  c("D8680", "Orthodontic retainer", "orthodontic", "basic", "arch", 32000, "retainer"),
  c("D9944", "Night guard, hard, full arch", "adjunctive", "major", "arch", 62000, "night_guard"),
] as const satisfies readonly CdtCode[];

export type CdtCodeNumber = (typeof CDT_CODES)[number]["code"];
const BY_CODE: ReadonlyMap<string, CdtCode> = new Map(CDT_CODES.map((x) => [x.code, x]));

export const isCdtCode = (code: string): code is CdtCodeNumber => BY_CODE.has(code);
export function getCdt(code: string): CdtCode {
  const hit = BY_CODE.get(code);
  if (!hit) throw new Error(`Unknown demo CDT code: ${code}`);
  return hit;
}
/** First code that bills a given case indication (the default for generating a claim line). */
export function codeForIndication(indication: NonNullable<CdtCode["indication"]>): CdtCode {
  const hit = CDT_CODES.find((x) => x.indication === indication);
  if (!hit) throw new Error(`No demo CDT code for indication: ${indication}`);
  return hit;
}

export const PREVENTIVE_COVERAGE = 1.0; // assumption: many plans cover preventive in full
export const DEDUCTIBLE_CENTS = 5000; // assumption; applies to basic and major only

export interface PolicyView {
  annualMax: number; // cents
  usedYtd: number; // cents
  coverageBasic: number; // 0..1
  coverageMajor: number; // 0..1
}
export interface Estimate {
  feeCents: number;
  insuranceCents: number;
  patientCents: number;
  /** True when the annual maximum, not the coverage percentage, limited the payment. */
  cappedByAnnualMax: boolean;
  deductibleAppliedCents: number;
  /** Plain-language lines for the UI, so the breakdown is never a black box. */
  explain: string[];
}

const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;

/**
 * Estimate what insurance pays. Order: deductible (non-preventive), coverage percentage, then the
 * annual maximum cap. Integer cents throughout. This is an estimate, labeled as one wherever shown.
 */
export function estimate(code: string, policy: PolicyView | null, opts: { deductibleRemainingCents?: number } = {}): Estimate {
  const def = getCdt(code);
  const fee = def.feeCents;
  if (!policy) {
    return { feeCents: fee, insuranceCents: 0, patientCents: fee, cappedByAnnualMax: false, deductibleAppliedCents: 0, explain: ["No insurance on file: patient pays the full fee."] };
  }
  const pct = def.coverage === "preventive" ? PREVENTIVE_COVERAGE : def.coverage === "basic" ? policy.coverageBasic : policy.coverageMajor;
  const dedRemaining = Math.max(0, opts.deductibleRemainingCents ?? 0);
  const deductible = def.coverage === "preventive" ? 0 : Math.min(dedRemaining, fee);
  const allowed = fee - deductible;
  const byPct = Math.round(allowed * pct);
  const room = Math.max(0, policy.annualMax - policy.usedYtd);
  const insurance = Math.min(byPct, room);
  const explain = [`Fee ${usd(fee)} (${def.coverage}, assumed ${Math.round(pct * 100)}% coverage).`];
  if (deductible > 0) explain.push(`Deductible ${usd(deductible)} comes off first.`);
  explain.push(`Plan pays ${Math.round(pct * 100)}% of ${usd(allowed)} = ${usd(byPct)}.`);
  if (insurance < byPct) explain.push(`Annual maximum leaves ${usd(room)}, so the plan pays ${usd(insurance)}.`);
  explain.push(`Patient owes ${usd(fee - insurance)}.`);
  return { feeCents: fee, insuranceCents: insurance, patientCents: fee - insurance, cappedByAnnualMax: insurance < byPct, deductibleAppliedCents: deductible, explain };
}
