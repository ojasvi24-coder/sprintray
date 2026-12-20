import { beforeAll, describe, expect, it } from "vitest";
import { freshDb } from "../../test/db";
import { kindForCode, VISIT_TYPES, visitMinutes } from "@/domain/visits";
import { zonedToUtc } from "@/domain/time";
import { bookAppointment } from "./booking";
import { ValidationError } from "./validate";

let t: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => { t = await freshDb(new Date("2026-12-15T15:00:00Z")); });

describe("default visit lengths", () => {
  it("gives every visit type a length and a fallback for unknown types", () => {
    for (const v of VISIT_TYPES) expect(visitMinutes(v.kind)).toBe(v.minutes);
    expect(visitMinutes("Crown prep")).toBeGreaterThan(visitMinutes("Filling"));
    expect(visitMinutes("something else")).toBe(60);
    expect(kindForCode("SR-401")).toBe("Crown prep");
  });
});

describe("booking against a treatment plan item", () => {
  const when = (h: number) => zonedToUtc("2027-03-02", h * 60).toISOString();
  it("links the visit to the item and copies the procedure type", async () => {
    const item = await t.db.treatmentItem.findFirstOrThrow({ where: { status: "proposed", deletedAt: null } });
    const r = await bookAppointment(t.front, { patientId: item.patientId, providerId: t.ids.providerIds[0], operatoryId: t.ids.operatoryIds[0], startsAt: when(9), minutes: 90, kind: kindForCode(item.procedureCode), treatmentItemId: item.id });
    const row = await t.db.appointment.findUniqueOrThrow({ where: { id: r.id } });
    expect(row.treatmentItemId).toBe(item.id);
    expect(row.procedureTypeId).toBe(item.procedureTypeId);
  });
  it("refuses an item that belongs to another patient", async () => {
    const item = await t.db.treatmentItem.findFirstOrThrow({ where: { deletedAt: null } });
    const other = await t.db.patient.findFirstOrThrow({ where: { id: { not: item.patientId } } });
    await expect(bookAppointment(t.front, { patientId: other.id, providerId: t.ids.providerIds[1], operatoryId: t.ids.operatoryIds[1], startsAt: when(11), minutes: 60, kind: "Filling", treatmentItemId: item.id })).rejects.toBeInstanceOf(ValidationError);
  });
});

describe("conflicts say who, when and what is free next", () => {
  const when = (h: number, m = 0) => zonedToUtc("2027-03-03", h * 60 + m).toISOString();
  it("names the booked visit and offers the next free slot, which then books", async () => {
    const { BookingConflict } = await import("./booking");
    const p = await t.db.patient.findFirstOrThrow();
    const other = await t.db.patient.findFirstOrThrow({ where: { id: { not: p.id } } });
    await bookAppointment(t.front, { patientId: other.id, providerId: t.ids.providerIds[0], operatoryId: t.ids.operatoryIds[0], startsAt: when(14), minutes: 90, kind: "Crown prep" });
    const err = await bookAppointment(t.front, { patientId: p.id, providerId: t.ids.providerIds[1], operatoryId: t.ids.operatoryIds[0], startsAt: when(14, 30), minutes: 60, kind: "Filling" }).catch((e) => e);
    expect(err).toBeInstanceOf(BookingConflict);
    expect(err.message).toMatch(/2:00 PM to 3:30 PM with /);
    expect(err.message).toContain(other.firstName);
    expect(err.message).toMatch(/Next free slot: 8:00 AM/); // the earliest opening that fits, not the one after the clash
    expect(err.next.time).toBe("08:00");
    await bookAppointment(t.front, { patientId: p.id, providerId: t.ids.providerIds[1], operatoryId: t.ids.operatoryIds[0], startsAt: err.next.startsAt, minutes: 60, kind: "Filling" });
  });
});
describe("working days", () => {
  it("opens on Monday when today is a weekend", async () => {
    const { nextWorkingDay } = await import("@/domain/time");
    expect(nextWorkingDay("2026-12-19")).toBe("2026-12-21"); // Saturday
    expect(nextWorkingDay("2026-12-20")).toBe("2026-12-21"); // Sunday
    expect(nextWorkingDay("2026-12-18")).toBe("2026-12-18"); // Friday
  });
});

describe("a visit type must fit the plan item it is linked to", () => {
  it("refuses a cleaning linked to a crown, and allows the crown visit", async () => {
    const { planProcedure } = await import("./chart");
    const patient = await t.db.patient.findFirstOrThrow();
    const itemId = await planProcedure(t.dentist, patient.id, "36", "SR-401");
    const base = { patientId: patient.id, providerId: t.ids.providerIds[0], operatoryId: t.ids.operatoryIds[2], minutes: 60, treatmentItemId: itemId };
    const err = await bookAppointment(t.front, { ...base, startsAt: zonedToUtc("2027-04-06", 9 * 60).toISOString(), kind: "Hygiene visit" }).catch((e) => e);
    expect(err).toBeInstanceOf(ValidationError);
    expect(err.message).toMatch(/does not match the linked crown item/);
    await bookAppointment(t.front, { ...base, startsAt: zonedToUtc("2027-04-06", 9 * 60).toISOString(), kind: "Crown prep" });
  });
});
