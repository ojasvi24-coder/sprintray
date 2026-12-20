// Days the practice is closed for a US holiday. Computed from the calendar, so there is no list to keep up to date.
// A holiday that falls on a Saturday is observed on Friday and one on a Sunday on Monday, as most offices do.
const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const dow = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay();
/** The nth (1-based) given weekday of a month, or the last one when n is -1. Weekday 0 is Sunday. */
function nth(y: number, m: number, weekday: number, n: number): string {
  if (n > 0) { const first = (weekday - dow(y, m, 1) + 7) % 7; return iso(y, m, 1 + first + (n - 1) * 7); }
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return iso(y, m, last - ((dow(y, m, last) - weekday + 7) % 7));
}
function observed(y: number, m: number, d: number): string {
  const w = dow(y, m, d);
  if (w === 6) return new Date(Date.UTC(y, m - 1, d - 1, 12)).toISOString().slice(0, 10);
  if (w === 0) return new Date(Date.UTC(y, m - 1, d + 1, 12)).toISOString().slice(0, 10);
  return iso(y, m, d);
}

export function holidaysOf(y: number): Map<string, string> {
  const out = new Map<string, string>();
  const add = (date: string, name: string) => { if (!out.has(date)) out.set(date, name); };
  add(observed(y, 1, 1), "New Year's Day");
  add(nth(y, 1, 1, 3), "Martin Luther King Jr. Day");
  add(nth(y, 2, 1, 3), "Presidents' Day");
  add(nth(y, 5, 1, -1), "Memorial Day");
  add(observed(y, 6, 19), "Juneteenth");
  add(observed(y, 7, 4), "Independence Day");
  add(nth(y, 9, 1, 1), "Labor Day");
  add(nth(y, 11, 4, 4), "Thanksgiving");
  add(observed(y, 12, 25), "Christmas Day");
  return out;
}

/** The holiday name for a YYYY-MM-DD date, or null when the practice is open. */
export function holidayName(date: string): string | null {
  const y = Number(date.slice(0, 4));
  // An observed New Year's Day can land in the previous December, so check the neighbouring year too.
  return holidaysOf(y).get(date) ?? holidaysOf(y + 1).get(date) ?? holidaysOf(y - 1).get(date) ?? null;
}
