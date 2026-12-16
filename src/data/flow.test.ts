import { beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { createDb, type Db } from "@/db/client";
import { runMigrations, seed } from "@/db/seed";
import * as s from "@/db/schema";
import type { Actor } from "@/auth/audit";
import { ForbiddenError } from "@/auth/permissions";
import { acceptPlanItem, getChart, planProcedure, ValidationError } from "./chart";
import { advanceCase, getCase } from "./cases";
import { attachRecord, saveNarrative } from "./claims";
import { moveAppointment } from "./schedule";

const dentist: Actor = { id: "u_dentist", name: "Dr. Priya Raman", role: "dentist" };
const front: Actor = { id: "u_front", name: "Sam Okafor", role: "front_desk" };
const lab: Actor = { id: "u_lab", name: "Dana Whitfield", role: "lab_tech" };
let db: Db;

beforeAll(async () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "sp-flow-")), "t.db");
  const made = createDb("file:" + f.split(path.sep).join("/"));
  db = made.db;
  (globalThis as unknown as { __practiceDb: unknown }).__practiceDb = made; // data layer uses getDb()
  await runMigrations(db);
  await seed(db, { now: new Date("2026-12-15T07:00:00") });
});

describe("same-day crown, start to finish", () => {
  let caseId = "", itemId = "";

  it("plans a crown, accepts it, and creates exactly one case with a scan attached", async () => {
    itemId = await planProcedure(dentist, "pt_05", "46", "D2740");
    const first = await acceptPlanItem(dentist, itemId);
    expect(first).toMatch(/^case_/);
    caseId = first!;
    expect(await acceptPlanItem(dentist, itemId)).toBeNull(); // double click creates nothing
    const all = await db.select().from(s.cases).where(eq(s.cases.treatmentItemId, itemId));
    expect(all).toHaveLength(1);
    expect(all[0].meshAssetId).toBeTruthy();
    expect(all[0].state).toBe("planned");
  });

  it("enforces who may do what", async () => {
    await expect(planProcedure(lab, "pt_05", "46", "D2740")).rejects.toBeInstanceOf(ForbiddenError);
    await advanceCase(lab, caseId, "SCAN_RECEIVED");
    await advanceCase(lab, caseId, "DESIGN_READY");
    await expect(advanceCase(lab, caseId, "DESIGN_APPROVED")).rejects.toBeInstanceOf(ForbiddenError); // clinical sign-off is the dentist's
    await expect(advanceCase(dentist, caseId, "QUEUED")).rejects.toBeInstanceOf(ForbiddenError); // not yet legal and not their job
  });

  it("rejects illegal and repeated transitions", async () => {
    await expect(advanceCase(front, caseId, "BILLED")).rejects.toBeInstanceOf(ValidationError); // allowed role, illegal from this stage
    await expect(advanceCase(dentist, caseId, "BILLED")).rejects.toBeInstanceOf(ForbiddenError);
    await expect(advanceCase(lab, caseId, "DESIGN_READY")).rejects.toBeInstanceOf(ValidationError); // stale double click
  });

  it("hands off dentist, lab, dentist, front desk and generates the claim line without retyping", async () => {
    await advanceCase(dentist, caseId, "DESIGN_APPROVED");
    for (const e of ["QUEUED", "PRINT_STARTED", "PRINT_DONE", "WASH_DONE", "CURE_DONE"] as const) await advanceCase(lab, caseId, e);
    expect((await getCase(dentist, caseId))!.claim).toBeNull();
    await advanceCase(dentist, caseId, "DELIVERED");
    const d = (await getCase(dentist, caseId))!;
    expect(d.claim?.status).toBe("draft");
    expect(d.lines).toHaveLength(1);
    expect(d.lines[0]).toMatchObject({ cdtCode: "D2740", tooth: "46", feeCents: 118000 });
    expect(d.lines[0].materialCostCents).toBeGreaterThan(0);
    await expect(advanceCase(front, caseId, "BILLED")).rejects.toThrow(/Claim Shield/); // no narrative or X-ray yet
    expect((await getCase(front, caseId))!.case.state).toBe("delivered");
    const claimId = (await getCase(front, caseId))!.claim!.id;
    await saveNarrative(front, claimId, "Fractured cusp under an existing large restoration; full coverage needed.");
    await attachRecord(front, claimId, "xray");
    await advanceCase(front, caseId, "BILLED");
    const after = (await getCase(front, caseId))!;
    expect(after.case.state).toBe("billed");
    expect(after.claim?.status).toBe("submitted");
    expect(after.timeline.map((t) => t.toState)).toEqual(["planned", "scan_received", "design_ready", "design_approved", "queued", "printing", "washing", "curing", "qc", "delivered", "billed"]);
  });

  it("failed print requeues and counts a reprint", async () => {
    const id2 = await planProcedure(dentist, "pt_06", "26", "D2740");
    const c2 = (await acceptPlanItem(dentist, id2))!;
    for (const e of ["SCAN_RECEIVED", "DESIGN_READY"] as const) await advanceCase(lab, c2, e);
    await advanceCase(dentist, c2, "DESIGN_APPROVED");
    for (const e of ["QUEUED", "PRINT_STARTED", "PRINT_FAILED"] as const) await advanceCase(lab, c2, e);
    const row = (await getCase(lab, c2))!.case;
    expect(row.state).toBe("queued");
    expect(row.reprintCount).toBe(1);
  });
});

describe("role-aware reads and the schedule", () => {
  it("hides money from the lab tech but shows the estimate to the front desk", async () => {
    const forLab = await getChart(lab, "pt_05");
    expect(forLab!.plan.every((i) => i.estimate === null)).toBe(true);
    const forFront = await getChart(front, "pt_05");
    expect(forFront!.plan.some((i) => i.estimate && i.estimate.feeCents > 0)).toBe(true);
  });
  it("refuses a double-booking and lets a valid move through", async () => {
    const hero = (await db.select().from(s.appointments).where(eq(s.appointments.id, "ap_hero")))[0];
    const other = (await db.select().from(s.appointments)).find((a) => a.operatoryId === "op_2" && a.status === "scheduled" && a.id !== hero.id)!;
    await expect(moveAppointment(front, other.id, "op_1", hero.startsAt)).rejects.toBeInstanceOf(ValidationError);
    await expect(moveAppointment(lab, other.id, "op_2", other.startsAt)).rejects.toBeInstanceOf(ForbiddenError);
    const late = new Date(hero.startsAt); late.setUTCDate(late.getUTCDate() + 40);
    const res = await moveAppointment(front, other.id, "op_2", late.toISOString());
    expect(res.from.operatoryId).toBe("op_2");
  });
});
