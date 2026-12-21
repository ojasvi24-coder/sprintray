import { SNAP_MIN } from "@/domain/schedule";
import { addDays, formatTime, isWeekend, zonedParts, zonedToUtc } from "@/domain/time";
import { getDb } from "./db";
import { getTimeZone } from "./practice";

/**
 * The one definition of "is this time free". The booking form's conflict message, the Copilot, the gap filler and the
 * command bar all read from here, so they cannot disagree. A visit needs its chair AND its provider free for the whole
 * visit, inside opening hours, and not in the past.
 */
export const OPEN_MIN = 8 * 60;
export const CLOSE_MIN = 17 * 60;

type Db = ReturnType<typeof getDb>;
export interface FreeSlot {
  operatoryId: string; room: string; providerId: string; provider: string;
  date: string; minute: number; startsAt: string; endsAt: string; label: string; gapMinutes: number;
}
export interface Gap { operatoryId: string; room: string; providerId: string; date: string; from: number; to: number; minutes: number; startsAt: string; fromLabel: string; toLabel: string }

const round = (m: number) => Math.ceil(m / SNAP_MIN) * SNAP_MIN;

/** Each chair with the provider who works it most (by past bookings). */
export async function chairs(db: Db) {
  const [ops, providers, pairs] = await Promise.all([
    db.operatory.findMany({ orderBy: { sortOrder: "asc" } }),
    db.provider.findMany({ select: { id: true, name: true } }),
    db.appointment.groupBy({ by: ["operatoryId", "providerId"], _count: true }),
  ]);
  return ops.flatMap((op) => {
    const best = pairs.filter((g) => g.operatoryId === op.id).sort((a, b) => b._count - a._count)[0];
    const pr = providers.find((p) => p.id === best?.providerId);
    return pr ? [{ operatoryId: op.id, room: op.name, providerId: pr.id, provider: pr.name }] : [];
  });
}

/** Free spans (minutes after midnight) for one chair and provider on one day. Weekends and the past are empty. */
export async function freeSpans(db: Db, date: string, operatoryId: string, providerId: string, tz: string, now = new Date()): Promise<{ start: number; end: number }[]> {
  if (isWeekend(date)) return [];
  const dayStart = zonedToUtc(date, 0, tz), dayEnd = zonedToUtc(addDays(date, 1), 0, tz);
  const rows = await db.appointment.findMany({
    where: { deletedAt: null, status: { notIn: ["CANCELLED", "MISSED"] }, startsAt: { lt: dayEnd }, endsAt: { gt: dayStart }, OR: [{ operatoryId }, { providerId }] },
    select: { startsAt: true, endsAt: true }, orderBy: { startsAt: "asc" },
  });
  const nowP = zonedParts(now, tz);
  let from = OPEN_MIN;
  if (date < nowP.date) return [];
  if (date === nowP.date) from = Math.max(from, round(nowP.minutes));
  const spans: { start: number; end: number }[] = [];
  let cursor = from;
  for (const r of rows) {
    const s = Math.max(0, Math.round((r.startsAt.getTime() - dayStart.getTime()) / 60_000)), e = Math.round((r.endsAt.getTime() - dayStart.getTime()) / 60_000);
    if (s - cursor >= SNAP_MIN) spans.push({ start: cursor, end: Math.min(s, CLOSE_MIN) });
    cursor = Math.max(cursor, round(e));
  }
  if (CLOSE_MIN - cursor >= SNAP_MIN) spans.push({ start: cursor, end: CLOSE_MIN });
  return spans.filter((s) => s.end > s.start);
}

/** True when the whole visit fits. This is what Approve ends up checking in bookAppointment. */
export async function isFree(db: Db, operatoryId: string, providerId: string, startsAt: Date, minutes: number, now = new Date()): Promise<boolean> {
  const tz = await getTimeZone();
  const p = zonedParts(startsAt, tz);
  const spans = await freeSpans(db, p.date, operatoryId, providerId, tz, now);
  return spans.some((s) => s.start <= p.minutes && p.minutes + minutes <= s.end);
}

/** Every open stretch of at least `minMinutes` on a day, across all chairs. */
export async function gapsOn(db: Db, date: string, minMinutes: number, now = new Date()): Promise<Gap[]> {
  const tz = await getTimeZone();
  const out: Gap[] = [];
  for (const c of await chairs(db)) {
    for (const s of await freeSpans(db, date, c.operatoryId, c.providerId, tz, now)) {
      if (s.end - s.start < minMinutes) continue;
      const startsAt = zonedToUtc(date, s.start, tz);
      out.push({ operatoryId: c.operatoryId, room: c.room, providerId: c.providerId, date, from: s.start, to: s.end, minutes: s.end - s.start, startsAt: startsAt.toISOString(), fromLabel: formatTime(startsAt, tz), toLabel: formatTime(zonedToUtc(date, s.end, tz), tz) });
    }
  }
  return out.sort((a, b) => a.from - b.from || a.room.localeCompare(b.room));
}

export interface SlotWish { minutes: number; part?: "morning" | "afternoon" | null; minute?: number | null }

/**
 * Starting times that fit a visit of `wish.minutes` on a day. With a requested minute, a slot starts exactly there when it fits.
 * Otherwise each open stretch offers its first fitting start inside the requested part of the day.
 */
export async function slotsOn(db: Db, date: string, wish: SlotWish, now = new Date()): Promise<FreeSlot[]> {
  const tz = await getTimeZone();
  const lo = wish.part === "afternoon" ? 12 * 60 : OPEN_MIN, hi = wish.part === "morning" ? 12 * 60 : CLOSE_MIN;
  const out: FreeSlot[] = [];
  for (const c of await chairs(db)) {
    for (const s of await freeSpans(db, date, c.operatoryId, c.providerId, tz, now)) {
      let start: number | null = null;
      if (wish.minute != null) { if (s.start <= wish.minute && wish.minute + wish.minutes <= s.end) start = wish.minute; }
      else { const t = round(Math.max(s.start, lo)); if (t < hi && t + wish.minutes <= s.end) start = t; }
      if (start === null) continue;
      const at = zonedToUtc(date, start, tz);
      out.push({ ...c, date, minute: start, startsAt: at.toISOString(), endsAt: new Date(at.getTime() + wish.minutes * 60_000).toISOString(), label: formatTime(at, tz), gapMinutes: s.end - s.start });
    }
  }
  return out.sort((a, b) => a.minute - b.minute || a.room.localeCompare(b.room));
}

/** The next business days from a date, nearest first, for scanning. */
export function businessDaysFrom(date: string, n: number): string[] {
  const out: string[] = []; let d = date;
  while (out.length < n) { if (!isWeekend(d)) out.push(d); d = addDays(d, 1); }
  return out;
}

/**
 * Nearest slots to a wish: the same day first, closest to the wanted time, then later days. At most `limit`.
 * Used when the exact request does not fit, so the person always gets real options.
 */
export async function nearestSlots(db: Db, date: string, wish: SlotWish, limit = 3, now = new Date()): Promise<FreeSlot[]> {
  const aim = wish.minute ?? (wish.part === "afternoon" ? 13 * 60 : 9 * 60);
  const found: FreeSlot[] = [];
  for (const d of businessDaysFrom(date, 8)) {
    const day = await slotsOn(db, d, { minutes: wish.minutes }, now);
    day.sort((a, b) => Math.abs(a.minute - aim) - Math.abs(b.minute - aim));
    // one per chair at most is fine, but keep distinct start times
    const seen = new Set<number>();
    for (const s of day) { if (seen.has(s.minute)) continue; seen.add(s.minute); found.push(s); if (found.length >= limit) return found; }
  }
  return found;
}
