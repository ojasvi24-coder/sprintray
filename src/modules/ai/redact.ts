/**
 * PHI minimization for text and data that would leave the server for a hosted model.
 * Two layers: (1) every tool returns only the fields the answer needs, and (2) this scrub removes
 * identifiers that should never be sent, and swaps patient names for stable tokens.
 * Provider calls are the only consumer; the mock provider runs locally and sees everything the tools return.
 */
const PATTERNS: [RegExp, string][] = [
  [/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]"],
  [/(?:\+?1[ .-]?)?\(?\b\d{3}\)?[ .-]\d{3}[ .-]\d{4}\b/g, "[phone]"],
  [/\b\d{3}-\d{2}-\d{4}\b/g, "[id]"],
  [/\b(?:born|dob|date of birth)[:\s]+\d{4}-\d{2}-\d{2}\b/gi, "[birth date]"],
  [/\b\d{1,5}\s+(?:[A-Z][a-z]+\s){1,3}(?:Street|St|Avenue|Ave|Road|Rd|Drive|Dr|Lane|Ln|Boulevard|Blvd|Court|Ct)\b\.?/g, "[address]"],
  [/\b(?:member|policy|subscriber|group)\s*(?:id|number|no\.?|#)?[:\s]*[A-Z0-9-]{6,}\b/gi, "[insurance id]"],
];
export function scrubText(s: string): string { return PATTERNS.reduce((t, [re, to]) => t.replace(re, to), s); }

/** Keys that are removed from any object before it is shown to a model, whatever the tool returned. */
export const DENY_KEYS = new Set(["birthDate", "dob", "phone", "email", "address", "street", "memberId", "ssn", "syntheaId", "passwordHash"]);
export function stripDenied<T>(value: T): T {
  if (Array.isArray(value)) return value.map(stripDenied) as T;
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).filter(([k]) => !DENY_KEYS.has(k)).map(([k, v]) => [k, stripDenied(v)])) as T;
  return typeof value === "string" ? (scrubText(value) as T) : value;
}

/** Replaces patient names with Patient A, Patient B. The map stays on the server so replies can be restored. */
export class Pseudonymizer {
  private byName = new Map<string, string>();
  private byToken = new Map<string, string>();
  register(name: string) {
    if (!name || this.byName.has(name)) return;
    const token = `Patient ${String.fromCharCode(65 + (this.byName.size % 26))}${this.byName.size >= 26 ? Math.floor(this.byName.size / 26) : ""}`;
    this.byName.set(name, token); this.byToken.set(token, name);
  }
  tokenize(text: string): string {
    let out = text;
    for (const [name, token] of [...this.byName].sort((a, b) => b[0].length - a[0].length)) out = out.split(name).join(token);
    return out;
  }
  restore(text: string): string {
    let out = text;
    for (const [token, name] of [...this.byToken].sort((a, b) => b[0].length - a[0].length)) out = out.split(token).join(name);
    return out;
  }
}

/** What a hosted provider may see for one tool result: denied keys removed, text scrubbed, names tokenized. */
export function forProvider(result: unknown, names: Pseudonymizer): unknown {
  const stripped = stripDenied(result);
  return JSON.parse(names.tokenize(JSON.stringify(stripped)));
}
