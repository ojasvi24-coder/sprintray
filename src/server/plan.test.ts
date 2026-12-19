import { beforeAll, describe, expect, it } from "vitest";
import { freshDb } from "../../test/db";
import { ForbiddenError } from "@/lib/permissions";
import { declinePlanItem, getChart, reconsiderPlanItem, setPlanPhase } from "./chart";
import { ValidationError } from "./validate";

let t: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => { t = await freshDb(new Date("2026-12-15T15:00:00Z")); });

describe("treatment plan decisions", () => {
  it("declines an item, drops it from the estimate, and lets it come back", async () => {
    const item = await t.db.treatmentItem.findFirstOrThrow({ where: { status: "proposed", deletedAt: null, patient: { policies: { some: {} } } } });
    const before = await getChart(t.dentist, item.patientId);
    await declinePlanItem(t.dentist, item.id);
    const after = await getChart(t.dentist, item.patientId);
    const row = after!.plan.find((i) => i.id === item.id)!;
    expect(row.status).toBe("declined");
    expect(row.estimate).toBeNull();
    expect(after!.gaps.length).toBeLessThanOrEqual(before!.gaps.length);
    await expect(declinePlanItem(t.dentist, item.id)).rejects.toBeInstanceOf(ValidationError);
    await reconsiderPlanItem(t.dentist, item.id);
    expect((await t.db.treatmentItem.findUniqueOrThrow({ where: { id: item.id } })).status).toBe("proposed");
  });
  it("sets a phase between 1 and 3 and rejects the rest", async () => {
    const item = await t.db.treatmentItem.findFirstOrThrow({ where: { status: "proposed", deletedAt: null } });
    await setPlanPhase(t.dentist, item.id, 3);
    expect((await t.db.treatmentItem.findUniqueOrThrow({ where: { id: item.id } })).phase).toBe(3);
    await expect(setPlanPhase(t.dentist, item.id, 4)).rejects.toBeInstanceOf(ValidationError);
  });
  it("is for clinicians only", async () => {
    const item = await t.db.treatmentItem.findFirstOrThrow({ where: { status: "proposed", deletedAt: null } });
    await expect(declinePlanItem(t.front, item.id)).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("accepted items and their cases", () => {
  it("gives every accepted lab item a case, including items that were accepted before cases existed", async () => {
    const item = await t.db.treatmentItem.findFirstOrThrow({ where: { status: "proposed", procedureCode: "SR-401", deletedAt: null } });
    await t.db.treatmentItem.update({ where: { id: item.id }, data: { status: "accepted" } }); // legacy state: accepted, no case
    const chart = await getChart(t.dentist, item.patientId);
    expect(chart!.cases.length).toBeGreaterThan(0);
    expect(chart!.plan.find((i) => i.id === item.id)!.status).toBe("in_case");
    const stray = await t.db.treatmentItem.count({ where: { status: "accepted", procedureCode: { in: ["SR-401", "SR-501", "SR-901", "SR-801"] }, cases: { none: {} } } });
    expect(stray).toBe(0); // the seed has none either
  });
});
