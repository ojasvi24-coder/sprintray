import { toothName } from "./teeth";

export interface NarrativeFinding { tooth: string; condition: string; surfaces?: string | null; note?: string | null }
export interface NarrativeLine { label: string; tooth: string | null }

/**
 * A medical-necessity draft built only from what is recorded: the finding, its surfaces, the dentist's own note
 * and the procedure requested. Nothing is inferred or invented (no "extensive decay" or "little tooth remains"
 * unless the dentist wrote it), and text already in the box is never replaced: the draft is appended.
 */
export interface Cited { text: string; source: string }

export function draftNarrative(lines: readonly NarrativeLine[], findings: readonly NarrativeFinding[], existing = "", show: (fdi: string) => string = (t) => t): { text: string; missing: string[]; cited: Cited[]; chartTeeth: { tooth: string; shown: string }[] } {
  const parts: string[] = [];
  const cited: Cited[] = [];
  const missing: string[] = [];
  const chartTeeth: { tooth: string; shown: string }[] = [];
  for (const l of lines) {
    const where = l.tooth ? `tooth ${show(l.tooth)} (${toothName(l.tooth)})` : "the treated area";
    const fs = l.tooth ? findings.filter((f) => f.tooth === l.tooth) : [];
    if (fs.length === 0) { if (l.tooth) chartTeeth.push({ tooth: l.tooth, shown: show(l.tooth) }); missing.push(l.tooth ? `No finding is recorded for tooth ${show(l.tooth)}. Chart one before sending.` : `${l.label} has no tooth.`); continue; }
    const found = fs.map((f) => `${f.condition.toLowerCase()}${f.surfaces ? ` on surfaces ${f.surfaces}` : ""}`).join("; ");
    const notes = fs.map((f) => f.note?.trim()).filter(Boolean).join(" ");
    let s = `Found on ${where}: ${found}. ${l.label} is requested to treat this finding.`;
    if (notes) s += ` Clinician note: ${notes}`;
    else missing.push(`Add the clinician's note on the remaining tooth structure for tooth ${show(l.tooth!)} if the payer needs it.`);
    parts.push(s);
    cited.push({ text: s, source: `Chart, tooth ${show(l.tooth!)}: ${found}${notes ? `; note: ${notes}` : ""}` });
  }
  const draft = parts.join("\n");
  const kept = existing.trim();
  const text = kept ? (draft && !kept.includes(draft) ? `${kept}\n\n${draft}` : kept) : draft;
  return { text, missing, cited, chartTeeth };
}
