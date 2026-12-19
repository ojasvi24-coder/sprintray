import { businessIndex, nearestBusinessDay, zonedParts } from "@/domain/time";
import { audit } from "./audit";
import type { Db } from "./db";

// Every column that holds a point in time or a calendar day of the demo story. The audit log is left alone: it is history.
const TIMESTAMPS: Record<string, string[]> = {
  Appointment: ["startsAt", "endsAt"], Case: ["dueAt", "createdAt"], CaseEvent: ["at"], PrintJob: ["estStart", "estReady"], MaterialUse: ["at"],
  Claim: ["createdAt", "submittedAt"], ClaimAttachment: ["at"], LedgerEntry: ["at"], BenefitSnapshot: ["verifiedAt"],
  ClinicalNote: ["createdAt", "signedAt"], ToothCondition: ["recordedAt"], PerioReading: ["recordedAt"], AiAction: ["at", "decidedAt"],
};
const DAYS: Record<string, string[]> = { Claim: ["dateOfService"], ProcedureHistory: ["performedAt"], Recall: ["dueDate"], ResinLot: ["expires"] };
const QUARANTINE = 20_000; // days; see below

/**
 * Which practice day the data is currently centred on: the day of the same-day crown visit, or failing that
 * the day with the most visits (the seed books 26 on its "today", more than any other day).
 */
export async function findAnchorDay(db: Db, tz: string): Promise<string | null> {
  const hero = await db.appointment.findFirst({ where: { kind: "Same-day crown", deletedAt: null }, orderBy: { startsAt: "desc" } });
  if (hero) return zonedParts(hero.startsAt, tz).date;
  const rows = await db.$queryRawUnsafe<{ d: string }[]>(
    `SELECT to_char("startsAt" AT TIME ZONE $1, 'YYYY-MM-DD') AS d FROM "Appointment" WHERE "deletedAt" IS NULL GROUP BY d ORDER BY count(*) DESC, d LIMIT 1`, tz);
  return rows[0]?.d ?? null;
}

/**
 * Moves the seeded story so the anchor day lands on today, or on the nearest weekday when today is a weekend
 * (Saturday uses Friday, Sunday uses Monday). Nothing is deleted. Returns the number of business days moved
 * (0 when already current) and the day the anchor lands on.
 *
 * The rule: every date moves by the same number of Monday to Friday days, not calendar days. A weekday therefore
 * always lands on a weekday, so no visit can end up on a Saturday or Sunday. Clock times are kept across daylight
 * saving. The weekday of a given visit changes by the shift modulo five (a Tuesday moved three business days is a
 * Friday); only a shift of a whole number of weeks keeps every weekday. A row that was already on a weekend keeps
 * its distance after the Friday before it, so it stays on a weekend and nothing collides.
 *
 * Appointments are moved in two steps through a far-future range, because the database refuses overlapping
 * bookings and a shift would briefly stack a visit on another day's visit in the same chair.
 */
export async function refreshDates(db: Db, opts: { now?: Date; dryRun?: boolean } = {}): Promise<{ shiftedDays: number; anchor: string | null; today: string; target: string }> {
  const tz = (await db.practice.findFirstOrThrow()).timeZone;
  const today = zonedParts(opts.now ?? new Date(), tz).date;
  const target = nearestBusinessDay(today);
  const anchor = await findAnchorDay(db, tz);
  if (!anchor) return { shiftedDays: 0, anchor, today, target };
  const n = businessIndex(target) - businessIndex(anchor);
  if (n === 0 || opts.dryRun) return { shiftedDays: n, anchor, today, target };

  const zone = tz.replace(/'/g, "");
  // A wall-clock time on a date, in the practice zone, moved by n business days. Timestamps keep their clock time across daylight saving.
  const local = (col: string) => `("${col}" AT TIME ZONE '${zone}')`;
  const shifted = (col: string, k: number, back = 0) => `(pg_temp.bshift(${local(col)}::date - ${back}, ${k}) + ${local(col)}::time) AT TIME ZONE '${zone}'`;
  await db.$transaction(async (tx) => {
    // Business-day arithmetic in SQL. Same definition as businessIndex in src/domain/time.ts: Monday 2001-01-01 is 0, a weekend date takes the Friday before it.
    await tx.$executeRawUnsafe(`CREATE OR REPLACE FUNCTION pg_temp.bidx(d date) RETURNS int LANGUAGE sql IMMUTABLE AS 'SELECT floor((d - date ''2001-01-01'')::numeric / 7)::int * 5 + least(extract(isodow FROM d)::int - 1, 4)'`);
    await tx.$executeRawUnsafe(`CREATE OR REPLACE FUNCTION pg_temp.bdate(i int) RETURNS date LANGUAGE sql IMMUTABLE AS 'SELECT date ''2001-01-01'' + floor(i::numeric / 5)::int * 7 + (i - floor(i::numeric / 5)::int * 5)'`);
    await tx.$executeRawUnsafe(`CREATE OR REPLACE FUNCTION pg_temp.bshift(d date, k int) RETURNS date LANGUAGE sql IMMUTABLE AS 'SELECT pg_temp.bdate(pg_temp.bidx(d) + k) + CASE WHEN extract(isodow FROM d) > 5 THEN extract(isodow FROM d)::int - 5 ELSE 0 END'`);
    // Appointments first, out of the way (a plain calendar shift) and then back to their business-day destination.
    const appt = TIMESTAMPS.Appointment;
    await tx.$executeRawUnsafe(`UPDATE "Appointment" SET ${appt.map((c) => `"${c}" = (${local(c)} + make_interval(days => ${QUARANTINE})) AT TIME ZONE '${zone}'`).join(", ")}`);
    await tx.$executeRawUnsafe(`UPDATE "Appointment" SET ${appt.map((c) => `"${c}" = ${shifted(c, n, QUARANTINE)}`).join(", ")}`);
    const rest = Object.entries(TIMESTAMPS).filter(([t]) => t !== "Appointment");
    for (const [table, cols] of rest)
      await tx.$executeRawUnsafe(`UPDATE "${table}" SET ${cols.map((c) => `"${c}" = ${shifted(c, n)}`).join(", ")}`);
    for (const [table, cols] of Object.entries(DAYS))
      await tx.$executeRawUnsafe(`UPDATE "${table}" SET ${cols.map((c) => `"${c}" = to_char(pg_temp.bshift("${c}"::date, ${n}), 'YYYY-MM-DD')`).join(", ")}`);
    await audit(tx, { id: "system", role: "ADMIN", name: "Maintenance script" }, "update", "demo_dates", undefined, `shifted ${n} business days to ${target}`);
  }, { timeout: 60_000 });
  return { shiftedDays: n, anchor, today, target };
}
