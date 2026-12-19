import { PROCEDURES } from "@/domain/procedures";

export interface SoapDraft { subjective: string; objective: string; assessment: string; plan: string; unsorted: string; suggestedProcedures: { code: string; label: string; why: string }[] }

/**
 * Demo mode: sorts what the clinician said into S, O, A and P by keywords. It is not a model and it does not
 * interpret anything. The Assessment section only repeats sentences the clinician labeled as an assessment;
 * otherwise it is left for the clinician. Nothing here is a diagnosis.
 */
const S = /\b(patient|pt)\s+(reports?|states?|says?|complains?|notes?|mentions?|denies)\b|\b(pain|sensitiv\w*|hurts?|ache|aching|discomfort|swelling reported)\b/i;
const O = /\b(exam\w*|prob\w+|pockets?|radiograph\w*|x-?rays?|bitewings?|mobility|findings?|observed|visible|noted|bleeding on|margins?|occlusion|percussion|palpation|probing|cold (test|testing)|thermal|ept|electric pulp|bite test|transillumination|negative|positive|wnl|within normal limits|tooth \d{1,2}\b)/i;
const A = /^\s*(assessment|impression|diagnosis|dx)\b[:\- ]*/i;
const P = /\b(plan|will|recommend\w*|schedule[d]?|return|follow[- ]?up|next visit|refer\w*|prescrib\w*|discussed|advised|agree[sd]?|agreement|consent\w*|proceed\w*|accept\w*|decline[sd]?|wishes to|would like to|questions answered|treatment options)\b/i;

const KEYWORDS: [RegExp, string][] = [
  [/\bcomprehensive exam\b/i, "SR-102"], [/\b(periodic|recall) exam\b/i, "SR-101"], [/\bperiapical\b/i, "SR-103"], [/\b(panoramic|pano)\b/i, "SR-104"],
  [/\bdeep clean\w*|scaling|root planing\b/i, "SR-202"], [/\b(cleaning|prophy\w*)\b/i, "SR-201"], [/\b(filling|restoration|composite)\b/i, "SR-301"],
  [/\bbuild-?up|core build\b/i, "SR-302"], [/\bprovisional\b/i, "SR-402"], [/\bcrown\b/i, "SR-401"], [/\bimplant\b/i, "SR-501"], [/\bextract\w*\b/i, "SR-601"],
  [/\bcomplete denture\b/i, "SR-701"], [/\bretainer\b/i, "SR-801"], [/\b(night ?guard|occlusal guard)\b/i, "SR-901"],
];

const sentences = (t: string) => t.replace(/\s+/g, " ").split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter(Boolean);

export function draftSoap(transcript: string): SoapDraft {
  const out = { s: [] as string[], o: [] as string[], a: [] as string[], p: [] as string[], u: [] as string[] };
  for (const sent of sentences(transcript.slice(0, 6000))) {
    if (A.test(sent)) out.a.push(sent.replace(A, "").trim() || sent);
    else if (P.test(sent) && !S.test(sent)) out.p.push(sent);
    else if (S.test(sent)) out.s.push(sent);
    else if (O.test(sent)) out.o.push(sent);
    else out.u.push(sent);
  }
  const seen = new Set<string>(), suggested: SoapDraft["suggestedProcedures"] = [];
  for (const [re, code] of KEYWORDS) {
    const m = transcript.match(re);
    if (!m || seen.has(code)) continue;
    const def = PROCEDURES.find((x) => x.code === code);
    if (!def) continue;
    seen.add(code);
    suggested.push({ code, label: def.label, why: `The word "${m[0]}" appears in the transcript` });
  }
  return {
    subjective: out.s.join(" "), objective: out.o.join(" "), plan: out.p.join(" "), unsorted: out.u.join(" "),
    assessment: out.a.length ? out.a.join(" ") : "",
    suggestedProcedures: suggested,
  };
}

/** The note body that is saved when the clinician signs. Sections the clinician left empty are marked so. */
export function noteBody(d: Pick<SoapDraft, "subjective" | "objective" | "assessment" | "plan">): string {
  const sec = (h: string, t: string) => `${h}: ${t.trim() || "[not recorded]"}`;
  return [sec("S", d.subjective), sec("O", d.objective), sec("A", d.assessment), sec("P", d.plan)].join("\n");
}

export const PLACEHOLDER = /clinician to complete|\[not recorded\]/i;
const SECTION_NAMES = { subjective: "Subjective", objective: "Objective", assessment: "Assessment", plan: "Plan" } as const;

/** Sections that are empty or still hold placeholder text. A note with any of these cannot be signed. */
export function incompleteSections(d: Pick<SoapDraft, "subjective" | "objective" | "assessment" | "plan">): string[] {
  return (Object.keys(SECTION_NAMES) as (keyof typeof SECTION_NAMES)[]).filter((k) => !d[k].trim() || PLACEHOLDER.test(d[k])).map((k) => SECTION_NAMES[k]);
}

/** The same check for a stored body in the S:/O:/A:/P: format written by noteBody. Free-text legacy notes pass only if they name no placeholder. */
export function incompleteBody(body: string): string[] {
  const names: Record<string, string> = { S: "Subjective", O: "Objective", A: "Assessment", P: "Plan" };
  if (!/^S: /m.test(body)) return PLACEHOLDER.test(body) ? ["Note"] : [];
  return Object.keys(names).filter((k) => { const m = body.match(new RegExp(`^${k}: (.*)$`, "m")); return !m || !m[1].trim() || PLACEHOLDER.test(m[1]); }).map((k) => names[k]);
}
