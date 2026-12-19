// Instants are stored in UTC. Everything a person sees is in the practice's time zone, not the browser's.
export const DEFAULT_TZ = "America/Los_Angeles";

/** Calendar date (YYYY-MM-DD) and minutes after midnight of an instant, as read on a clock in `tz`. */
export function zonedParts(at: Date | string, tz = DEFAULT_TZ): { date: string; minutes: number } {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date(at)).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
}

/** The instant at which a clock in `tz` shows `date` plus `minutes`. */
export function zonedToUtc(date: string, minutes: number, tz = DEFAULT_TZ): Date {
  const wall = Date.parse(`${date}T00:00:00Z`) + minutes * 60_000;
  const offset = (t: number) => { const p = zonedParts(new Date(t), tz); return Date.parse(`${p.date}T00:00:00Z`) + p.minutes * 60_000 - t; };
  const first = wall - offset(wall);
  return new Date(wall - offset(first)); // second pass settles daylight saving changes
}

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** 1 = Monday ... 7 = Sunday, for a calendar date (YYYY-MM-DD). */
export function isoWeekday(date: string): number {
  const d = new Date(`${date}T00:00:00Z`).getUTCDay();
  return d === 0 ? 7 : d;
}
export const isWeekend = (date: string) => isoWeekday(date) >= 6;

/** The date itself on a weekday; Saturday goes back to Friday and Sunday forward to Monday (the closer one). */
export function nearestBusinessDay(date: string): string {
  const w = isoWeekday(date);
  return w === 6 ? addDays(date, -1) : w === 7 ? addDays(date, 1) : date;
}

/**
 * Position of a date in a count of Monday to Friday days (Monday 2001-01-01 is 0). A weekend date takes the index of the
 * Friday before it. Moving data by a whole number of these steps moves a weekday to a weekday.
 */
export function businessIndex(date: string): number {
  const n = Math.round(Date.parse(`${date}T00:00:00Z`) / 86_400_000) - Math.round(Date.parse("2001-01-01T00:00:00Z") / 86_400_000);
  return Math.floor(n / 7) * 5 + Math.min(isoWeekday(date) - 1, 4);
}

export const formatTime = (at: Date | string, tz = DEFAULT_TZ) => new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(new Date(at));
export const formatDateTime = (at: Date | string, tz = DEFAULT_TZ) => new Intl.DateTimeFormat("en-US", { timeZone: tz, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(at));
export const formatDay = (date: string) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" }).format(new Date(`${date}T12:00:00Z`));

/** "2026-09-17" (or a full ISO timestamp) as "Sep 17, 2026". A calendar date has no time zone, so it is read as written. */
export function friendlyDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12)).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

/** A moment (ISO timestamp) as its calendar date on the practice's clock, in the friendly format. */
export function friendlyInstant(at: string | Date, tz: string): string { return friendlyDate(zonedParts(at, tz).date); }

/** The date itself on a weekday; a weekend date moves forward to Monday. The practice books weekdays only. */
export function nextWorkingDay(date: string): string {
  const w = isoWeekday(date);
  return w === 6 ? addDays(date, 2) : w === 7 ? addDays(date, 1) : date;
}
