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

export const formatTime = (at: Date | string, tz = DEFAULT_TZ) => new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(new Date(at));
export const formatDateTime = (at: Date | string, tz = DEFAULT_TZ) => new Intl.DateTimeFormat("en-US", { timeZone: tz, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(at));
export const formatDay = (date: string) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" }).format(new Date(`${date}T12:00:00Z`));
