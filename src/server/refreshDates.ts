import { zonedParts } from "@/domain/time";
import { audit } from "./audit";
import type { Db } from "./db";

// Every column that holds a point in time or a calendar day of the demo story. The audit log is left alone: it is history.
const TIMESTAMPS: Record<string, string[]> = {
  Appointment: ["startsAt", "endsAt"], Case: ["dueAt", "createdAt"], CaseEvent: ["at"], PrintJob: ["estStart", "estReady"], MaterialUse: ["at"],
  Claim: ["createdAt", "submittedAt"], ClaimAttachment: ["at"], LedgerEntry: ["at"], BenefitSnapshot: ["verifiedAt"],
  ClinicalNote: ["createdAt", "signedAt"], ToothCondition: ["recordedAt"], AiAction: ["at", "decidedAt"],
};
const DAYS: Record<string, string[]> = { Claim: ["dateOfService"], ProcedureHistory: ["performedAt"], Recall: ["dueDate"], ResinLot: ["expires"] };
const QUARANTINE = 20_000; // days; see below

const dayNumber = (d: string) => Math.round(Date.parse(`${d}T00:00:00Z`) / 86_400_000);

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
 * Moves the seeded story so the anchor day becomes today, keeping wall-clock times across daylight saving.
 * Nothing is deleted. Returns the number of days moved (0 when already current).
 *
 * Appointments are moved in two steps through a far-future range, because the database refuses overlapping
 * bookings and a one-day shift would briefly stack a visit on the next day's visit in the same chair.
 */
export async function refreshDates(db: Db, opts: { now?: Date; dryRun?: boolean } = {}): Promise<{ shiftedDays: number; anchor: string | null; today: string }> {
  const tz = (await db.practice.findFirstOrThrow()).timeZone;
  const today = zonedParts(opts.now ?? new Date(), tz).date;
  const anchor = await findAnchorDay(db, tz);
  if (!anchor) return { shiftedDays: 0, anchor, today };
  const n = dayNumber(today) - dayNumber(anchor);
  if (n === 0 || opts.dryRun) return { shiftedDays: n, anchor, today };

  const wall = (col: string, days: number) => `("${col}" AT TIME ZONE '${tz.replace(/'/g, "")}' + make_interval(days => ${days})) AT TIME ZONE '${tz.replace(/'/g, "")}'`;
  await db.$transaction(async (tx) => {
    // Appointments first, out of the way and back, then everything else once.
    const appt = TIMESTAMPS.Appointment;
    for (const days of [QUARANTINE, n - QUARANTINE])
      await tx.$executeRawUnsafe(`UPDATE "Appointment" SET ${appt.map((c) => `"${c}" = ${wall(c, days)}`).join(", ")}`);
    const rest = Object.entries(TIMESTAMPS).filter(([t]) => t !== "Appointment");
    for (const [table, cols] of rest)
      await tx.$executeRawUnsafe(`UPDATE "${table}" SET ${cols.map((c) => `"${c}" = ${wall(c, n)}`).join(", ")}`);
    for (const [table, cols] of Object.entries(DAYS))
      await tx.$executeRawUnsafe(`UPDATE "${table}" SET ${cols.map((c) => `"${c}" = to_char("${c}"::date + ${n}, 'YYYY-MM-DD')`).join(", ")}`);
    await audit(tx, { id: "system", role: "ADMIN", name: "Maintenance script" }, "update", "demo_dates", undefined, `shifted ${n} days to ${today}`);
  }, { timeout: 60_000 });
  return { shiftedDays: n, anchor, today };
}
