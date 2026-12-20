// Finds allergy mentions in free-text notes so the chart can offer to add them to the allergy list.
// It only reads what the clinician wrote and never infers: no mention, no suggestion.
const SUBSTANCES = [
  "penicillin", "amoxicillin", "ampicillin", "cephalosporin", "sulfa", "sulfonamide", "erythromycin", "clindamycin", "azithromycin",
  "codeine", "morphine", "hydrocodone", "oxycodone", "ibuprofen", "aspirin", "nsaids", "naproxen", "acetaminophen",
  "latex", "lidocaine", "articaine", "epinephrine", "nickel", "iodine", "chlorhexidine", "eugenol", "acrylic", "metal", "shellfish", "peanuts", "tree nuts", "eggs", "adhesive",
] as const;
const ALT = SUBSTANCES.map((s) => s.replace(/ /g, "\\s+")).join("|");
const NEGATED = /\b(?:no|denies|denied|without|negative for|not)\s+(?:known\s+)?(?:drug\s+|medication\s+)?allerg/i;
// "allergic to penicillin and latex", "allergy to latex", "penicillin allergy", "reaction to codeine", "anaphylaxis to latex"
const LIST = `(?:${ALT})(?:\\s*(?:,|and|or|&)\\s*(?:${ALT}))*`;
const PATTERNS = [
  new RegExp(`\\b(?:allerg(?:ic|y|ies)|hypersensitiv\\w*|anaphyla\\w*|reaction|rash|hives)\\s+(?:to|from|with|:)?\\s*(?:\\w+\\s+){0,2}?(${LIST})\\b`, "gi"),
  new RegExp(`\\b(${LIST})\\s+(?:allergy|allergies|allergic|hypersensitivity)\\b`, "gi"),
];
const SPLIT = new RegExp(ALT, "gi");

const title = (s: string) => s.replace(/\s+/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase());

/** Substances a note says the patient is allergic to, in order of first mention, without duplicates. */
export function detectAllergies(text: string): string[] {
  const found: string[] = [];
  for (const sentence of text.split(/(?<=[.;\n])/)) {
    if (NEGATED.test(sentence) && !PATTERNS.some((p) => { p.lastIndex = 0; return p.test(sentence); })) continue;
    for (const re of PATTERNS) {
      re.lastIndex = 0;
      for (const m of sentence.matchAll(re)) for (const sub of m[1].matchAll(SPLIT)) { const label = title(sub[0]); if (!found.includes(label)) found.push(label); }
    }
  }
  return found;
}

/** Mentions that are not yet on the allergy list, compared case-insensitively. */
export function missingAllergies(notes: string[], listed: string[]): string[] {
  const have = listed.map((l) => l.toLowerCase());
  const out: string[] = [];
  for (const body of notes) for (const a of detectAllergies(body)) if (!have.some((h) => h.includes(a.toLowerCase())) && !out.includes(a)) out.push(a);
  return out;
}
