// FDI two-digit notation. Upper row left to right as the clinician faces the patient: 18..11 | 21..28.
export const UPPER = ["18", "17", "16", "15", "14", "13", "12", "11", "21", "22", "23", "24", "25", "26", "27", "28"] as const;
export const LOWER = ["48", "47", "46", "45", "44", "43", "42", "41", "31", "32", "33", "34", "35", "36", "37", "38"] as const;
export const ALL_TEETH: readonly string[] = [...UPPER, ...LOWER];
export const isTooth = (t: string) => ALL_TEETH.includes(t);

const QUADRANT: Record<string, "UR" | "UL" | "LL" | "LR"> = { "1": "UR", "2": "UL", "3": "LL", "4": "LR" };
/** FDI to the quadrant and 1-8 position used by the ProsthoObjects3D annotations. */
export function toDatasetNotation(fdi: string) { return { quadrant: QUADRANT[fdi[0]], tooth: Number(fdi[1]) }; }

const NAMES = ["", "central incisor", "lateral incisor", "canine", "first premolar", "second premolar", "first molar", "second molar", "third molar"];
export const toothName = (fdi: string) => `${["", "upper right", "upper left", "lower left", "lower right"][Number(fdi[0])]} ${NAMES[Number(fdi[1])]}`;

export type ConditionTone = "ok" | "warn" | "error" | "info" | "muted";
export function conditionTone(c: string): ConditionTone {
  const s = c.toLowerCase();
  if (s.includes("caries") || s.includes("fractur")) return "error";
  if (s.includes("planned")) return "warn";
  if (s.includes("missing")) return "muted";
  if (s.includes("implant") || s.includes("crown")) return "info";
  return "ok";
}
export const CONDITION_CHOICES = ["Caries", "Filling", "Crown", "Root canal", "Implant", "Missing", "Fractured cusp"] as const;

// Surfaces: M mesial, O occlusal, D distal, B buccal, L lingual. Stored in this fixed order, each once.
export const SURFACES = ["M", "O", "D", "B", "L"] as const;
export function normalizeSurfaces(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const up = raw.toUpperCase();
  if (/[^MODBL]/.test(up)) throw new Error("Surfaces are M, O, D, B or L.");
  const out = SURFACES.filter((s) => up.includes(s)).join("");
  return out || null;
}

// Numbering. The chart is stored in FDI. Universal (1 to 32, upper right molar to lower right molar) is the US default on screen.
const FDI_ORDER = [...["18", "17", "16", "15", "14", "13", "12", "11", "21", "22", "23", "24", "25", "26", "27", "28"], ...["38", "37", "36", "35", "34", "33", "32", "31", "41", "42", "43", "44", "45", "46", "47", "48"]];
export type Numbering = "universal" | "fdi";
export const toUniversal = (fdi: string) => String(FDI_ORDER.indexOf(fdi) + 1);
export const fromUniversal = (u: string) => FDI_ORDER[Number(u) - 1];
export const showTooth = (fdi: string, mode: Numbering) => (mode === "universal" && isTooth(fdi) ? toUniversal(fdi) : fdi);

export type ToothKind = "incisor" | "canine" | "premolar" | "molar";
export const toothKind = (fdi: string): ToothKind => { const n = Number(fdi[1]); return n <= 2 ? "incisor" : n === 3 ? "canine" : n <= 5 ? "premolar" : "molar"; };
