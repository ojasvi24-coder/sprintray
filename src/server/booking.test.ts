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
    const r = await bookAppointment(t.front, { patientId: item.patientId, providerId: t.ids.providerIds[0], operatoryId: t.ids.operatoryIds[0], startsAt: when(9), minutes: 90, kind: "Crown prep", treatmentItemId: item.id });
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
