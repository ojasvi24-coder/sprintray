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

// CDT codes, fees and insurance coverage live in ./procedures.ts.

export const KIT_FOR_INDICATION: Record<string, "standard" | "arch" | "duo"> = {
  crown: "arch", night_guard: "arch", surgical_guide: "arch", retainer: "arch", aligner_model: "standard", hybrid_denture: "duo", denture: "duo",
};
export const MATERIAL_FOR_INDICATION: Record<string, string> = {
  crown: "Permanent crown resin", night_guard: "Night guard resin", surgical_guide: "Surgical guide resin",
  retainer: "Clear retainer resin", aligner_model: "Model resin", hybrid_denture: "Hybrid denture resin", denture: "Denture base resin",
};

// Print preparation estimates. ASSUMPTIONS, not specifications of any printer or resin: they are planning
// defaults so the numbers on the case page are in the right range. Edit here to match your own equipment.
export const PRINT_PREP = {
  plateMm: [120, 68] as [number, number], // usable build plate footprint
  maxHeightMm: 75, // usable build height
  layerMm: 0.05,
  secondsPerLayer: 8, // exposure plus peel and lift, averaged
  resinWasteFactor: 1.15, // supports, raft and film left on the part
};
