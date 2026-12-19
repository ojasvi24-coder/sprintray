import { beforeAll, describe, expect, it } from "vitest";
import { freshDb } from "../../test/db";
import { formatDepths, parseDepths, perioSummary } from "@/domain/perio";
import { ForbiddenError } from "@/lib/permissions";
import { getPerio, savePerio } from "./perio";
import { ValidationError } from "./validate";

let t: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => { t = await freshDb(new Date("2026-12-15T15:00:00Z")); });

describe("perio chart", () => {
  it("round-trips depths and summarizes deep pockets and bleeding", () => {
    expect(parseDepths(formatDepths([3, 2, null, 5, 6, 3]))).toEqual([3, 2, null, 5, 6, 3]);
    expect(perioSummary([{ depths: "3,3,3,5,6,3", bleeding: 2 }, { depths: "2,2,2,2,2,2", bleeding: 0 }])).toEqual({ teeth: 2, sites: 12, deep: 2, bleeding: 2, bleedingPct: 17 });
  });
  it("saves only charted teeth, keeps history, and returns the latest per tooth", async () => {
    const p = await t.db.patient.findFirstOrThrow();
    const blank = [null, null, null, null, null, null];
    expect((await savePerio(t.dentist, { patientId: p.id, teeth: [{ tooth: "16", depths: [3, 3, 4, 3, 3, 4], bleeding: 1 }, { tooth: "17", depths: blank, bleeding: 0 }] })).saved).toBe(1);
    await savePerio(t.dentist, { patientId: p.id, teeth: [{ tooth: "16", depths: [4, 5, 6, 3, 3, 4], bleeding: 3 }] });
    const latest = await getPerio(t.dentist, p.id);
    expect(latest).toHaveLength(1);
    expect(latest[0]).toMatchObject({ tooth: "16", depths: "4,5,6,3,3,4", bleeding: 3 });
    expect(await t.db.perioReading.count({ where: { patientId: p.id, tooth: "16" } })).toBe(2);
  });
  it("rejects impossible values and roles that cannot write", async () => {
    const p = await t.db.patient.findFirstOrThrow();
    await expect(savePerio(t.dentist, { patientId: p.id, teeth: [{ tooth: "16", depths: [99, 3, 3, 3, 3, 3], bleeding: 0 }] })).rejects.toBeInstanceOf(ValidationError);
    await expect(savePerio(t.dentist, { patientId: p.id, teeth: [{ tooth: "99", depths: [3, 3, 3, 3, 3, 3], bleeding: 0 }] })).rejects.toBeInstanceOf(ValidationError);
    await expect(savePerio(t.front, { patientId: p.id, teeth: [] })).rejects.toBeInstanceOf(ForbiddenError);
  });
});
