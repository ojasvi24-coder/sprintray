import { beforeAll, describe, expect, it } from "vitest";
import { freshDb } from "../../test/db";
import { getBriefing } from "./briefing";
import { bookAppointment } from "./booking";
import { addCondition } from "./chart";
import { startProgress } from "./startProgress";
import { zonedToUtc } from "@/domain/time";

let t: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => { t = await freshDb(new Date("2026-12-15T15:00:00Z")); });

describe("Start here progress", () => {
  it("starts at zero on freshly seeded data and ticks as the work is done", async () => {
    expect(Object.values(await startProgress())).toEqual([false, false, false, false, false, false]);
    const patient = await t.db.patient.findFirstOrThrow();
    await addCondition(t.dentist, patient.id, "14", "Caries");
    expect((await startProgress()).chart).toBe(true);
    // a refused booking counts as the conflict step
    const when = zonedToUtc("2027-03-03", 9 * 60).toISOString();
    const args = { patientId: patient.id, providerId: t.ids.providerIds[0], operatoryId: t.ids.operatoryIds[0], startsAt: when, minutes: 30, kind: "Consultation" };
    await bookAppointment(t.front, args);
    expect((await startProgress()).booking).toBe(true);
  });
});

describe("Today briefing", () => {
  it("only includes what the role may read", async () => {
    const lab = await getBriefing(t.lab);
    expect(lab.casesWithLab).not.toBeNull();
    expect(lab.patientsToday).toBeNull();
    expect(lab.overdueCents).toBeNull();
    const admin = await getBriefing(t.front);
    expect(admin.patientsToday).not.toBeNull();
    expect(admin.claimsAtRisk!.denied).toBeGreaterThan(0);
  });
});
