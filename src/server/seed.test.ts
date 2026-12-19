import { beforeAll, describe, expect, it } from "vitest";
import { freshDb } from "../../test/db";
import { CASE_STATES, type CaseState } from "@/domain/caseMachine";
import { pipelineStatus } from "@/domain/pipeline";
import { isoWeekday, zonedParts, zonedToUtc } from "@/domain/time";
import { advanceCase } from "./cases";
import { acceptPlanItem, planProcedure } from "./chart";
import { findAnchorDay, refreshDates } from "./refreshDates";

let t: Awaited<ReturnType<typeof freshDb>>;
const seedNow = new Date("2026-12-15T15:00:00Z");
beforeAll(async () => { t = await freshDb(seedNow); });

describe("case status stays in step with the workflow stage", () => {
  const check = async () => {
    const rows = await t.db.case.findMany();
    expect(rows.length).toBeGreaterThan(10);
    for (const c of rows) {
      expect(CASE_STATES).toContain(c.state);
      expect(c.status, `${c.id} at ${c.state}`).toBe(pipelineStatus(c.state as CaseState));
    }
  };
  it("holds for every seeded case", check);
  it("holds after cases are created and advanced", async () => {
    const item = await planProcedure(t.dentist, t.ids.scenario.recallA, "46", "SR-401");
    const id = (await acceptPlanItem(t.dentist, item))!;
    await advanceCase(t.lab, id, "SCAN_RECEIVED");
    await advanceCase(t.lab, id, "DESIGN_READY");
    await advanceCase(t.dentist, id, "DESIGN_APPROVED");
    await advanceCase(t.lab, id, "QUEUED");
    await check();
    expect(await t.db.case.count({ where: { status: "MILLING" } })).toBe(0);
  });
});

describe("db:refresh-dates", () => {
  const dayOf = (d: Date) => zonedParts(d).date;
  it("moves the seed day to today without losing or duplicating anything", async () => {
    const counts = async () => ({ appts: await t.db.appointment.count(), cases: await t.db.case.count(), audit: await t.db.auditLog.count({ where: { entity: { not: "demo_dates" } } }) });
    const before = await counts();
    const hero = await t.db.appointment.findUniqueOrThrow({ where: { id: t.ids.heroAppointmentId } });
    const heroCase = await t.db.case.findUniqueOrThrow({ where: { id: t.ids.heroCaseId } });
    const recall = await t.db.recall.findFirstOrThrow({ orderBy: { dueDate: "asc" } });
    expect(await findAnchorDay(t.db, "America/Los_Angeles")).toBe("2026-12-15");

    const later = new Date("2026-12-22T15:00:00Z"); // seven days on
    expect(await refreshDates(t.db, { now: later, dryRun: true })).toMatchObject({ shiftedDays: 5, target: "2026-12-22" }); // five business days is exactly one week
    expect((await t.db.appointment.findUniqueOrThrow({ where: { id: hero.id } })).startsAt).toEqual(hero.startsAt); // dry run changed nothing

    const r = await refreshDates(t.db, { now: later });
    expect(r).toEqual({ shiftedDays: 5, anchor: "2026-12-15", today: "2026-12-22", target: "2026-12-22" });
    expect(await counts()).toEqual(before);

    const moved = await t.db.appointment.findUniqueOrThrow({ where: { id: hero.id } });
    expect(moved.startsAt).toEqual(zonedToUtc("2026-12-22", 10 * 60)); // still 10:00 at the practice
    expect(moved.endsAt.getTime() - moved.startsAt.getTime()).toBe(hero.endsAt.getTime() - hero.startsAt.getTime());
    const todays = await t.db.appointment.findMany({ where: { startsAt: { gte: zonedToUtc("2026-12-22", 0), lt: zonedToUtc("2026-12-23", 0) } } });
    expect(todays).toHaveLength(26);
    expect(dayOf((await t.db.case.findUniqueOrThrow({ where: { id: heroCase.id } })).dueAt!)).toBe("2026-12-22");
    expect((await t.db.recall.findUniqueOrThrow({ where: { id: recall.id } })).dueDate > recall.dueDate).toBe(true);
    expect(await t.db.auditLog.findFirst({ where: { entity: "demo_dates" } })).toMatchObject({ detail: "shifted 5 business days to 2026-12-22" });

    expect(await refreshDates(t.db, { now: later })).toMatchObject({ shiftedDays: 0 }); // idempotent
  });
  it("keeps clock times across a daylight saving change", async () => {
    // 2027-03-14 is the spring-forward day in the practice's zone. The shift crosses it. 2027-03-22 is a Monday.
    const hero = await t.db.appointment.findUniqueOrThrow({ where: { id: t.ids.heroAppointmentId } });
    expect(zonedParts(hero.startsAt).minutes).toBe(10 * 60);
    await refreshDates(t.db, { now: zonedToUtc("2027-03-22", 12 * 60) });
    const after = await t.db.appointment.findUniqueOrThrow({ where: { id: hero.id } });
    expect(zonedParts(after.startsAt)).toEqual({ date: "2027-03-22", minutes: 10 * 60 });
  });
});

describe("db:refresh-dates and weekends", () => {
  // The seed day is Tuesday 2026-12-15. Run dates: Friday 12-18, Saturday 12-19, Sunday 12-20.
  const cases: [name: string, run: string, target: string, businessDays: number][] = [
    ["a Friday", "2026-12-18", "2026-12-18", 3],
    ["a Saturday, which uses the Friday before", "2026-12-19", "2026-12-18", 3],
    ["a Sunday, which uses the Monday after", "2026-12-20", "2026-12-21", 4],
  ];
  it.each(cases)("run on %s: no visit lands on a weekend, the day's 26 visits move to the target, clock times are kept", async (_n, run, target, businessDays) => {
    const u = await freshDb(seedNow);
    const clockTimes = async () => (await u.db.appointment.findMany()).map((a) => zonedParts(a.startsAt).minutes).sort((a, b) => a - b);
    const before = await clockTimes();
    const hero = await u.db.appointment.findUniqueOrThrow({ where: { id: u.ids.heroAppointmentId } });
    expect(isoWeekday(zonedParts(hero.startsAt).date)).toBe(2); // the seed day is a Tuesday

    const now = zonedToUtc(run, 12 * 60);
    expect(await refreshDates(u.db, { now, dryRun: true })).toEqual({ shiftedDays: businessDays, anchor: "2026-12-15", today: run, target });
    expect(await u.db.appointment.findUniqueOrThrow({ where: { id: hero.id } })).toMatchObject({ startsAt: hero.startsAt }); // dry run changed nothing

    await refreshDates(u.db, { now });
    const all = await u.db.appointment.findMany();
    const days = all.map((a) => zonedParts(a.startsAt).date);
    expect(days.filter((d) => isoWeekday(d) >= 6)).toEqual([]); // the rule: never a weekend
    expect(all.filter((a) => zonedParts(a.endsAt).date !== zonedParts(a.startsAt).date)).toEqual([]);
    expect(days.filter((d) => d === target)).toHaveLength(26);
    expect(await clockTimes()).toEqual(before);
    const moved = await u.db.appointment.findUniqueOrThrow({ where: { id: hero.id } });
    expect(zonedParts(moved.startsAt)).toEqual({ date: target, minutes: 10 * 60 });
    expect(zonedParts((await u.db.case.findUniqueOrThrow({ where: { id: u.ids.heroCaseId } })).dueAt!).date).toBe(target);
    expect(await refreshDates(u.db, { now })).toMatchObject({ shiftedDays: 0 }); // running it again does nothing
  }, 120_000); // each case reseeds about 200 patients and a year of visits
});

describe("plausible sample coverage", () => {
  it("never gives Medicare or dual eligibility to anyone under 65", async () => {
    const { freshDb } = await import("../../test/db");
    const t = await freshDb(new Date("2026-12-15T15:00:00Z"));
    const rows = await t.db.insurancePolicy.findMany({ where: { carrier: { in: ["Medicare", "Dual Eligible"] } }, include: { patient: true } });
    for (const r of rows) expect(2026 - Number(r.patient.birthDate.slice(0, 4))).toBeGreaterThanOrEqual(65);
  });
});
