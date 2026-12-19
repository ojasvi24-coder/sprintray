import { beforeAll, describe, expect, it } from "vitest";
import { freshDb } from "../../test/db";
import { zonedParts, zonedToUtc } from "@/domain/time";
import { ForbiddenError } from "@/lib/permissions";
import { moveAppointment } from "./schedule";
import { ValidationError } from "./validate";

const now = new Date("2026-12-15T15:00:00Z"); // a Tuesday, 07:00 at the practice
const at = (hour: number, minute = 0) => zonedToUtc("2026-12-15", hour * 60 + minute).toISOString();
let t: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => { t = await freshDb(now); });

const today = async () => (await t.db.appointment.findMany({ where: { startsAt: { gte: new Date(at(0)), lt: new Date(at(24)) } } }));
const find = async (op: number, hour: number, minute = 0) => (await today()).find((a) => a.operatoryId === t.ids.operatoryIds[op - 1] && a.startsAt.toISOString() === at(hour, minute))!;

describe("seed", () => {
  it("books exactly 26 visits today on the practice clock, including weekends", async () => {
    expect(await today()).toHaveLength(26);
    expect((await today()).every((a) => zonedParts(a.startsAt).date === "2026-12-15")).toBe(true);
  });
});

describe("conflict detection on the server", () => {
  it("rejects a move onto another visit in the same operatory", async () => {
    const a = await find(1, 12, 45);
    await expect(moveAppointment(t.front, a.id, a.operatoryId, at(14, 30))).rejects.toThrow("Op 1 is already booked then.");
  });
  it("rejects a move that double-books the provider in another operatory", async () => {
    // Put one of Op 1's provider's visits in Op 4, then try to book that provider again in Op 2 at the same time.
    const a = await find(1, 13, 45); // provider of Op 1
    const op4 = t.ids.operatoryIds[3];
    await moveAppointment(t.front, a.id, op4, at(17, 0));
    const b = await find(1, 14, 30);
    await expect(moveAppointment(t.front, b.id, t.ids.operatoryIds[1], at(17, 0))).rejects.toThrow("That provider is already booked then.");
  });
  it("is also enforced by the database itself", async () => {
    const [a, b] = [await find(1, 12, 45), await find(1, 15, 45)];
    await expect(t.db.appointment.update({ where: { id: b.id }, data: { startsAt: a.startsAt, endsAt: a.endsAt } })).rejects.toThrow(/no_overlap|23P01/);
  });
  it("validates input and refuses roles that may not schedule", async () => {
    const a = await find(2, 10, 30);
    await expect(moveAppointment(t.front, "nope", a.operatoryId, at(16))).rejects.toBeInstanceOf(ValidationError);
    await expect(moveAppointment(t.front, a.id, a.operatoryId, "tomorrow")).rejects.toBeInstanceOf(ValidationError);
    await expect(moveAppointment(t.lab, a.id, a.operatoryId, at(16))).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("audit log", () => {
  it("records who changed an appointment, with before and after", async () => {
    const a = await find(2, 11, 30);
    await moveAppointment(t.front, a.id, a.operatoryId, at(16, 30));
    const row = (await t.db.auditLog.findFirst({ where: { entity: "appointment", entityId: a.id, action: "update" }, orderBy: { at: "desc" } }))!;
    expect(row).toMatchObject({ actorId: t.front.id, role: "FRONT_DESK" });
    expect(row.diff).toMatchObject({ before: { startsAt: a.startsAt.toISOString() }, after: { startsAt: at(16, 30) } });
  });
  it("cannot be edited or deleted", async () => {
    await expect(t.db.auditLog.updateMany({ data: { action: "x" } })).rejects.toThrow();
    await expect(t.db.auditLog.deleteMany()).rejects.toThrow();
  });
});

describe("visit status flow", () => {
  it("moves a visit forward one legal step at a time and refuses the rest", async () => {
    const { setAppointmentStatus } = await import("./schedule");
    const a = (await t.db.appointment.findMany({ where: { status: "SCHEDULED", deletedAt: null }, take: 1 }))[0];
    expect((await setAppointmentStatus(t.front, a.id, "CONFIRMED")).status).toBe("confirmed");
    await expect(setAppointmentStatus(t.front, a.id, "COMPLETED")).rejects.toBeInstanceOf(ValidationError);
    await setAppointmentStatus(t.front, a.id, "CHECKED_IN");
    await setAppointmentStatus(t.front, a.id, "IN_PROGRESS");
    await setAppointmentStatus(t.front, a.id, "COMPLETED");
    await expect(setAppointmentStatus(t.front, a.id, "CANCELLED")).rejects.toBeInstanceOf(ValidationError);
    await expect(setAppointmentStatus(t.lab, a.id, "CONFIRMED")).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("recall list", () => {
  it("lists open recalls most overdue first with days overdue on the practice calendar", async () => {
    const { listRecalls } = await import("./recalls");
    const rows = await listRecalls(t.front, now);
    expect(rows.length).toBeGreaterThan(0);
    const dates = rows.map((r) => r.dueDate);
    expect([...dates].sort()).toEqual(dates);
    for (const r of rows) expect(r.overdueDays).toBe(Math.max(0, Math.floor((Date.parse("2026-12-15") - Date.parse(r.dueDate)) / 864e5)));
  });
});
