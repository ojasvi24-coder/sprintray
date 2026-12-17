import { beforeAll, describe, expect, it } from "vitest";
import { freshDb } from "../../test/db";
import { CASE_STATES, type CaseState } from "@/domain/caseMachine";
import { pipelineStatus } from "@/domain/pipeline";
import { zonedParts, zonedToUtc } from "@/domain/time";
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
    const item = await planProcedure(t.dentist, t.ids.scenario.recallA, "46", "D2740");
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
    expect(await refreshDates(t.db, { now: later, dryRun: true })).toMatchObject({ shiftedDays: 7 });
    expect((await t.db.appointment.findUniqueOrThrow({ where: { id: hero.id } })).startsAt).toEqual(hero.startsAt); // dry run changed nothing

    const r = await refreshDates(t.db, { now: later });
    expect(r).toEqual({ shiftedDays: 7, anchor: "2026-12-15", today: "2026-12-22" });
    expect(await counts()).toEqual(before);

    const moved = await t.db.appointment.findUniqueOrThrow({ where: { id: hero.id } });
    expect(moved.startsAt).toEqual(zonedToUtc("2026-12-22", 10 * 60)); // still 10:00 at the practice
    expect(moved.endsAt.getTime() - moved.startsAt.getTime()).toBe(hero.endsAt.getTime() - hero.startsAt.getTime());
    const todays = await t.db.appointment.findMany({ where: { startsAt: { gte: zonedToUtc("2026-12-22", 0), lt: zonedToUtc("2026-12-23", 0) } } });
    expect(todays).toHaveLength(26);
    expect(dayOf((await t.db.case.findUniqueOrThrow({ where: { id: heroCase.id } })).dueAt!)).toBe("2026-12-22");
    expect((await t.db.recall.findUniqueOrThrow({ where: { id: recall.id } })).dueDate > recall.dueDate).toBe(true);
    expect(await t.db.auditLog.findFirst({ where: { entity: "demo_dates" } })).toMatchObject({ detail: "shifted 7 days to 2026-12-22" });

    expect(await refreshDates(t.db, { now: later })).toMatchObject({ shiftedDays: 0 }); // idempotent
  });
  it("keeps clock times across a daylight saving change", async () => {
    // 2027-03-14 is the spring-forward day in the practice's zone. The shift crosses it.
    const hero = await t.db.appointment.findUniqueOrThrow({ where: { id: t.ids.heroAppointmentId } });
    expect(zonedParts(hero.startsAt).minutes).toBe(10 * 60);
    await refreshDates(t.db, { now: zonedToUtc("2027-03-20", 12 * 60) });
    const after = await t.db.appointment.findUniqueOrThrow({ where: { id: hero.id } });
    expect(zonedParts(after.startsAt)).toEqual({ date: "2027-03-20", minutes: 10 * 60 });
  });
});
