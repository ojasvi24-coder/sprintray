import { addDays, isoWeekday } from "./time";

/** What a typed command meant by "when". Any part may be missing. Minutes are after midnight on the practice clock. */
export interface When { date: string | null; part: "morning" | "afternoon" | null; minute: number | null }
export interface Visit { kind: string; minutes: number }
export type Parsed =
  | { kind: "book"; name: string; when: When; visit: Visit }
  | { kind: "chart"; name: string }
  | { kind: "link"; summary: string; href: string; needs?: "billing" | "case" }
  | { kind: "go"; target: string };

export const EXAMPLES = ["book Marisol Iyer tomorrow morning", "open Gordon Lemke's chart", "show denied claims"];

const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const DAY_ABBR: Record<string, number> = { mon: 1, tue: 2, tues: 2, wed: 3, thu: 4, thur: 4, thurs: 4, fri: 5, sat: 6, sun: 7 };
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const weekdayNumber = (w: string) => { const i = DAYS.indexOf(w); return i >= 0 ? i + 1 : DAY_ABBR[w] ?? 0; };
const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Reads a day and a time out of free text, and returns the text with those words removed so a name can be read from the rest.
 * "Tuesday" is the next one on or after today. "next Tuesday" is the Tuesday of the following week, so on a Monday
 * "Tuesday" is tomorrow and "next Tuesday" is eight days away. A bare hour from 1 to 7 is an afternoon hour (clinic hours).
 */
export function parseWhen(input: string, today: string): { when: When; rest: string } {
  let t = ` ${input.toLowerCase().replace(/[,]/g, " ")} `;
  const when: When = { date: null, part: null, minute: null };
  const take = (re: RegExp): RegExpExecArray | null => { const m = re.exec(t); if (m) t = t.replace(m[0], " "); return m; };

  let m: RegExpExecArray | null;
  if ((m = take(/\b(\d{4})-(\d{2})-(\d{2})\b/))) when.date = `${m[1]}-${m[2]}-${m[3]}`;
  else if ((m = take(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/))) { const y = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : Number(today.slice(0, 4)); when.date = `${y}-${pad(Number(m[1]))}-${pad(Number(m[2]))}`; }
  else if ((m = take(new RegExp(`\\b(${MONTHS.map((x) => x.slice(0, 3)).join("|")})[a-z]*\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`)))) {
    const mon = MONTHS.findIndex((x) => x.startsWith(m![1])) + 1; let y = Number(today.slice(0, 4));
    let d = `${y}-${pad(mon)}-${pad(Number(m[2]))}`; if (d < today) { y += 1; d = `${y}-${pad(mon)}-${pad(Number(m[2]))}`; }
    when.date = d;
  }
  else if (take(/\btoday\b/)) when.date = today;
  else if (take(/\b(tomorrow|tmrw|tmw)\b/)) when.date = addDays(today, 1);
  else if ((m = take(/\bin (\d{1,2}) (day|days|week|weeks)\b/))) when.date = addDays(today, Number(m[1]) * (m[2].startsWith("week") ? 7 : 1));
  else if ((m = take(/\b(?:(next|this)\s+)?(monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tues?|wed|thu(?:rs?)?|fri|sat|sun)\b/))) {
    const want = weekdayNumber(m[2]), cur = isoWeekday(today);
    if (m[1] === "next") when.date = addDays(today, (7 - cur + 1) + (want - 1)); // that weekday in the following Monday to Sunday week
    else when.date = addDays(today, (want - cur + 7) % 7);
  }

  if (take(/\b(morning|am slot|first thing)\b(?!\s*\d)/)) when.part = "morning";
  else if (take(/\bafternoon\b/)) when.part = "afternoon";
  else if (take(/\bnoon\b/)) when.minute = 12 * 60;

  if ((m = take(/\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)(?=\W)/))) {
    let h = Number(m[1]) % 12; if (m[3].startsWith("p")) h += 12;
    when.minute = h * 60 + Number(m[2] ?? 0);
  } else if ((m = take(/\b(?:at|@)\s*(\d{1,2})(?::(\d{2}))?(?=\W)/)) || (m = take(/\b([01]?\d|2[0-3]):([0-5]\d)(?=\W)/))) {
    let h = Number(m[1]); if (h >= 1 && h <= 7) h += 12;
    when.minute = h * 60 + Number(m[2] ?? 0);
  }
  if (when.minute !== null && when.part === null) when.part = when.minute < 12 * 60 ? "morning" : "afternoon";
  return { when, rest: t.replace(/\s+/g, " ").trim() };
}

const VISITS: [RegExp, Visit][] = [
  [/\b(crown)\b/, { kind: "Crown prep and seat", minutes: 90 }],
  [/\b(filling)\b/, { kind: "Filling", minutes: 45 }],
  [/\b(cleaning|prophy)\b/, { kind: "Cleaning", minutes: 60 }],
  [/\b(exam|checkup|check-up)\b/, { kind: "Exam", minutes: 30 }],
  [/\b(consult|consultation)\b/, { kind: "Consultation", minutes: 30 }],
];
const FILLER = new Set(["a", "an", "the", "for", "with", "to", "please", "appointment", "appt", "visit", "patient", "book", "schedule", "make", "new", "add", "my", "me", "set", "up", "on", "at", "in", "and", "of", "cleaning", "prophy", "exam", "checkup", "check-up", "crown", "filling", "consult", "consultation", "min", "mins", "minute", "minutes", "slot", "first", "thing", "can", "you", "could", "i", "want", "need", "next", "this", "about"]);
const cleanName = (s: string) => s.split(/\s+/).map((w) => w.replace(/['’]s$/, "").replace(/[^a-z'’-]/g, "")).filter((w) => w.length > 0 && !FILLER.has(w)).join(" ").trim();

export interface Page { label: string; href: string }

/**
 * Turns a typed sentence into one proposed action. Fixed rules, not a language model, so the same words always mean the same
 * thing and it works with no network. It only proposes; the caller shows a card and a person confirms. Returns null when
 * nothing parses. `pages` are the screens this person can open, for "go to" and "open".
 */
export function parseCommand(input: string, today: string, pages: readonly Page[] = []): Parsed | null {
  const raw = input.trim().replace(/\s+/g, " ");
  if (!raw) return null;
  const t = raw.toLowerCase();

  if (/^(please )?(book|schedule|make|set up|add)\b/.test(t) && !/\bclaims?\b/.test(t)) {
    const { when, rest } = parseWhen(t, today);
    const minutes = /\b(\d{2,3})\s*(?:min|mins|minutes)\b/.exec(rest);
    const found = VISITS.find(([re]) => re.test(rest));
    const visit: Visit = found ? { ...found[1] } : { kind: "Cleaning and exam", minutes: 60 };
    if (minutes) visit.minutes = Math.min(240, Math.max(15, Math.round(Number(minutes[1]) / 15) * 15));
    return { kind: "book", name: cleanName(rest.replace(/\b\d{2,3}\s*(?:min|mins|minutes)\b/, " ")), when, visit };
  }

  const go = /^(?:please )?(?:go to|go|open|show|take me to|jump to)\s+(?:the\s+)?(.+)$/.exec(t);
  if (go && !/\b(chart|record|file)\b/.test(t)) {
    const target = go[1].replace(/\b(page|screen|tab)\b/g, "").replace(/\s+/g, " ").trim();
    if (target && pages.some((p) => p.label.toLowerCase() === target || (target.length > 3 && p.label.toLowerCase().includes(target)))) return { kind: "go", target };
  }

  if (/\b(denied|rejected|denials?)\b/.test(t) && /\bclaims?\b|\bdenials?\b/.test(t)) return { kind: "link", summary: "Show denied claims", href: "/claims?status=rejected", needs: "billing" };
  if (/\b(unsent|not sent|draft)\b/.test(t) && /\bclaims?\b/.test(t)) return { kind: "link", summary: "Show claims not yet sent", href: "/claims?status=draft", needs: "billing" };
  if (/\b(unpaid|owe|owes|owing|balances?|overdue|aging|outstanding)\b/.test(t)) return { kind: "link", summary: "Show unpaid balances (aging report)", href: "/billing/aging", needs: "billing" };
  if (/\b(cases?)\b/.test(t) && /\b(lab|production|printing|print)\b/.test(t)) return { kind: "link", summary: "Show cases with the lab", href: "/cases", needs: "case" };
  if (/\brecalls?\b/.test(t)) return { kind: "link", summary: "Show the recall list", href: "/schedule/recalls" };

  const chart = /^(?:please )?(?:open|show|view|pull up|find)\s+(?:the\s+)?(?:chart (?:for|of)\s+)?(.+)$/.exec(t);
  if (chart) {
    const name = cleanName(chart[1].replace(/\b(chart|record|file)\b/g, " "));
    if (name && !/^(claims?|cases?|patients?|inbox|messages|insights|today|team|audit|credits|privacy|fees?|start|schedule)$/.test(name)) return { kind: "chart", name };
  }
  return null;
}
