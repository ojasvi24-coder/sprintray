// ASSUMPTIONS, not SprintRay specifications. Durations and costs are illustrative defaults,
// editable in one place. Per SprintRay marketing, most appliances print in under an hour; the
// numbers below are my own planning estimates and are labeled as such in the UI.
export const PRINT_MINUTES: Record<string, number> = {
  crown: 22, night_guard: 45, surgical_guide: 35, retainer: 30, aligner_model: 50, hybrid_denture: 55, denture: 60,
};
export const WASH_MINUTES = 6;
export const CURE_MINUTES = 8;
export const QC_MINUTES = 5;
export const RESIN_COST_CENTS_PER_ML = 55; // assumption
export const RESIN_ML_PER_UNIT: Record<string, number> = {
  crown: 3.5, night_guard: 14, surgical_guide: 9, retainer: 6, aligner_model: 11, hybrid_denture: 32, denture: 38,
};

// CDT is copyrighted by the ADA. The demo uses a handful of code numbers with my own paraphrased labels.
export const DEMO_CODES = {
  D2740: { label: "Crown, ceramic", indication: "crown", feeCents: 118000, class: "major" },
  D9944: { label: "Night guard, hard, full arch", indication: "night_guard", feeCents: 62000, class: "major" },
  D6190: { label: "Surgical guide for implant placement", indication: "surgical_guide", feeCents: 48000, class: "major" },
  D8680: { label: "Orthodontic retainer", indication: "retainer", feeCents: 32000, class: "basic" },
  D5110: { label: "Complete denture, upper", indication: "denture", feeCents: 175000, class: "major" },
  D0150: { label: "Comprehensive exam", indication: null, feeCents: 9500, class: "basic" },
  D1110: { label: "Cleaning, adult", indication: null, feeCents: 12500, class: "basic" },
  D2391: { label: "Filling, resin, one surface", indication: null, feeCents: 21000, class: "basic" },
} as const;
export type DemoCode = keyof typeof DEMO_CODES;

export const KIT_FOR_INDICATION: Record<string, "standard" | "arch" | "duo"> = {
  crown: "arch", night_guard: "arch", surgical_guide: "arch", retainer: "arch", aligner_model: "standard", hybrid_denture: "duo", denture: "duo",
};
export const MATERIAL_FOR_INDICATION: Record<string, string> = {
  crown: "Permanent crown resin", night_guard: "Night guard resin", surgical_guide: "Surgical guide resin",
  retainer: "Clear retainer resin", aligner_model: "Model resin", hybrid_denture: "Hybrid denture resin", denture: "Denture base resin",
};
