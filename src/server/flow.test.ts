import { beforeAll, describe, expect, it } from "vitest";
import { freshDb } from "../../test/db";
import { ForbiddenError } from "@/lib/permissions";
import { acceptPlanItem, getChart, planProcedure } from "./chart";
import { advanceCase, getCase } from "./cases";
import { attachRecord, saveNarrative } from "./claims";
import { ValidationError } from "./validate";

let t: Awaited<ReturnType<typeof freshDb>>;
let patient = "";
beforeAll(async () => { t = await freshDb(new Date("2026-12-15T15:00:00Z")); patient = t.ids.scenario.recallA; });

describe("same-day crown, start to finish", () => {
  let caseId = "", itemId = "";

  it("plans a crown, accepts it, and creates exactly one case with a scan attached", async () => {
    itemId = await planProcedure(t.dentist, patient, "46", "SR-401");
    caseId = (await acceptPlanItem(t.dentist, itemId))!;
    expect(caseId).toBeTruthy();
    expect(await acceptPlanItem(t.dentist, itemId)).toBeNull(); // double click creates nothing
    const all = await t.db.case.findMany({ where: { treatmentItemId: itemId } });
    expect(all).toHaveLength(1);
    expect(all[0].meshAssetId).toBeTruthy();
    expect(all[0]).toMatchObject({ state: "planned", status: null });
  });

  it("enforces who may do what", async () => {
    await expect(planProcedure(t.lab, patient, "46", "SR-401")).rejects.toBeInstanceOf(ForbiddenError);
    await advanceCase(t.lab, caseId, "SCAN_RECEIVED");
    await advanceCase(t.lab, caseId, "DESIGN_READY");
    await expect(advanceCase(t.lab, caseId, "DESIGN_APPROVED")).rejects.toBeInstanceOf(ForbiddenError); // clinical sign-off is the dentist's
    await expect(advanceCase(t.dentist, caseId, "QUEUED")).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("rejects illegal and repeated transitions", async () => {
    await expect(advanceCase(t.front, caseId, "BILLED")).rejects.toBeInstanceOf(ValidationError);
    await expect(advanceCase(t.dentist, caseId, "BILLED")).rejects.toBeInstanceOf(ForbiddenError);
    await expect(advanceCase(t.lab, caseId, "DESIGN_READY")).rejects.toBeInstanceOf(ValidationError);
  });

  it("hands off dentist, lab, dentist, front desk and generates the claim line without retyping", async () => {
    await advanceCase(t.dentist, caseId, "DESIGN_APPROVED");
    for (const e of ["QUEUED", "PRINT_STARTED", "PRINT_DONE", "WASH_DONE", "CURE_DONE"] as const) await advanceCase(t.lab, caseId, e);
    expect((await getCase(t.dentist, caseId))!.claim).toBeNull();
    await advanceCase(t.dentist, caseId, "DELIVERED");
    const d = (await getCase(t.dentist, caseId))!;
    expect(d.claim?.status).toBe("draft");
    expect(d.lines).toHaveLength(1);
    expect(d.lines[0]).toMatchObject({ procedureCode: "SR-401", tooth: "46", feeCents: 118000 });
    expect(d.lines[0].materialCostCents).toBeGreaterThan(0);
    await expect(advanceCase(t.front, caseId, "BILLED")).rejects.toThrow(/Claim Shield/);
    expect((await getCase(t.front, caseId))!.case.state).toBe("delivered");
    const claimId = (await getCase(t.front, caseId))!.claim!.id;
    await expect(saveNarrative(t.front, claimId, "Front desk cannot write the clinical narrative.")).rejects.toThrow(/Forbidden/);
    await saveNarrative(t.dentist, claimId, "Fractured cusp under an existing large restoration; full coverage needed.");
    await attachRecord(t.dentist, claimId, "xray");
    await advanceCase(t.front, caseId, "BILLED");
    const after = (await getCase(t.front, caseId))!;
    expect(after.case).toMatchObject({ state: "billed", status: "SEATED" });
    expect(after.claim?.status).toBe("submitted");
    expect(after.timeline.map((e) => e.toState)).toEqual(["planned", "scan_received", "design_ready", "design_approved", "queued", "printing", "washing", "curing", "qc", "delivered", "billed"]);
  });

  it("failed print requeues and counts a reprint", async () => {
    const item = await planProcedure(t.dentist, t.ids.scenario.recallB, "26", "SR-401");
    const c = (await acceptPlanItem(t.dentist, item))!;
    for (const e of ["SCAN_RECEIVED", "DESIGN_READY"] as const) await advanceCase(t.lab, c, e);
    await advanceCase(t.dentist, c, "DESIGN_APPROVED");
    for (const e of ["QUEUED", "PRINT_STARTED", "PRINT_FAILED"] as const) await advanceCase(t.lab, c, e);
    const row = (await getCase(t.lab, c))!.case;
    expect(row.state).toBe("queued");
    expect(row.reprintCount).toBe(1);
  });

  it("hides money from the lab but shows the estimate to the front desk", async () => {
    await expect(getChart(t.lab, patient)).rejects.toBeInstanceOf(ForbiddenError);
    expect((await getChart(t.front, patient))!.plan.some((i) => i.estimate && i.estimate.feeCents > 0)).toBe(true);
  });
});
