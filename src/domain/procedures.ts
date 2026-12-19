// Procedure catalog for the demo, with our own names and internal codes ("SR-nnn").
//
// This is not the ADA CDT. CDT codes and descriptors are owned by the ADA and are not embedded
// here. To bill with real codes, implement ProcedureCodeSet with a licensed code set and pass it to
// setProcedureCodeSet(); nothing else in the app refers to external code numbers.
//
// ASSUMPTIONS (ours, not any payer's): every fee, the coverage class of each procedure, preventive
// coverage at 100 percent, and the deductible. Edit them here, nowhere else.

export type ProcedureCategory =
  | "diagnostic" | "preventive" | "restorative" | "fixed_prosthodontics" | "implant"
  | "removable_prosthodontics" | "oral_surgery" | "orthodontic" | "adjunctive";
export type CoverageClass = "preventive" | "basic" | "major";
export type ToothRule = "tooth" | "arch" | "none"; // what the claim line must reference

export interface Procedure {
  code: string;
  label: string; // paraphrased, not ADA text
  category: ProcedureCategory;
  coverage: CoverageClass;
  tooth: ToothRule;
  feeCents: number; // assumption
  /** The SprintRay-style case indication this code bills, if it is produced in a case. */
  indication: "crown" | "night_guard" | "surgical_guide" | "retainer" | "denture" | "hybrid_denture" | "aligner_model" | null;
}

const c = (code: string, label: string, category: ProcedureCategory, coverage: CoverageClass, tooth: ToothRule, feeCents: number, indication: Procedure["indication"] = null): Procedure =>
  ({ code, label, category, coverage, tooth, feeCents, indication });

export const PROCEDURES = [
  c("SR-101", "Periodic exam", "diagnostic", "preventive", "none", 6500),
  c("SR-102", "Comprehensive exam", "diagnostic", "preventive", "none", 9500),
  c("SR-103", "Periapical image, first", "diagnostic", "preventive", "tooth", 3500),
  c("SR-104", "Panoramic image", "diagnostic", "preventive", "none", 12000),
  c("SR-201", "Cleaning, adult", "preventive", "preventive", "none", 12500),
  c("SR-202", "Deep cleaning, one quadrant", "preventive", "basic", "none", 28000),
  c("SR-301", "Filling, resin, one surface, back tooth", "restorative", "basic", "tooth", 21000),
  c("SR-401", "Crown, ceramic", "fixed_prosthodontics", "major", "tooth", 118000, "crown"),
  c("SR-402", "Crown, provisional", "fixed_prosthodontics", "basic", "tooth", 28000),
  c("SR-302", "Core build-up under a crown", "restorative", "major", "tooth", 26000),
  c("SR-501", "Implant body placement", "implant", "major", "tooth", 215000),
  c("SR-502", "Custom implant abutment", "implant", "major", "tooth", 82000),
  c("SR-503", "Crown on implant abutment, ceramic", "implant", "major", "tooth", 138000, "crown"),
  c("SR-504", "Implant guide, surgical or radiographic", "implant", "major", "arch", 48000, "surgical_guide"),
  c("SR-601", "Extraction, erupted tooth", "oral_surgery", "basic", "tooth", 24000),
  c("SR-701", "Complete denture, upper", "removable_prosthodontics", "major", "arch", 175000, "denture"),
  c("SR-702", "Complete denture, lower", "removable_prosthodontics", "major", "arch", 175000, "denture"),
  c("SR-801", "Orthodontic retainer", "orthodontic", "basic", "arch", 32000, "retainer"),
  c("SR-901", "Night guard, hard, full arch", "adjunctive", "major", "arch", 62000, "night_guard"),
] as const satisfies readonly Procedure[];

export type ProcedureCode = (typeof PROCEDURES)[number]["code"];
const BY_CODE: ReadonlyMap<string, Procedure> = new Map(PROCEDURES.map((x) => [x.code, x]));

/** Adapter point: a licensed external code set (for example the ADA CDT) can be plugged in here. */
export interface ProcedureCodeSet {
  readonly name: string;
  list(): readonly Procedure[];
  /** Maps one of our internal codes to the external code, or null when the set has none. */
  externalCode(internal: string): string | null;
}
export const internalCodeSet: ProcedureCodeSet = { name: "SprintRay Concept internal catalog", list: () => PROCEDURES, externalCode: () => null };
let activeSet: ProcedureCodeSet = internalCodeSet;
export const setProcedureCodeSet = (set: ProcedureCodeSet) => { activeSet = set; };
export const procedureCodeSet = () => activeSet;

export const isProcedureCode = (code: string): code is ProcedureCode => BY_CODE.has(code);
export function getProcedure(code: string): Procedure {
  const hit = BY_CODE.get(code);
  if (!hit) throw new Error(`Unknown procedure code: ${code}`);
  return hit;
}
/** First code that bills a given case indication (the default for generating a claim line). */
export function codeForIndication(indication: NonNullable<Procedure["indication"]>): Procedure {
  const hit = PROCEDURES.find((x) => x.indication === indication);
  if (!hit) throw new Error(`No procedure for indication: ${indication}`);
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
const usdShort = (cents: number) => (cents % 100 === 0 ? `$${(cents / 100).toLocaleString("en-US")}` : usd(cents));

/**
 * Estimate what insurance pays. Order: deductible (non-preventive), coverage percentage, then the
 * annual maximum cap. Integer cents throughout. This is an estimate, labeled as one wherever shown.
 */
export function estimate(code: string, policy: PolicyView | null, opts: { deductibleRemainingCents?: number } = {}): Estimate {
  const def = getProcedure(code);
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
  if (insurance < byPct) {
    explain.push(room === 0
      ? `Annual maximum: ${usdShort(policy.annualMax)}. Used: ${usdShort(policy.usedYtd)}. Remaining: $0. The plan has no benefit left this year, so insurance pays $0.`
      : `Annual maximum leaves ${usd(room)}, so the plan pays ${usd(insurance)}.`);
  }
  explain.push(`Patient owes ${usd(fee - insurance)}.`);
  return { feeCents: fee, insuranceCents: insurance, patientCents: fee - insurance, cappedByAnnualMax: insurance < byPct, deductibleAppliedCents: deductible, explain };
}
