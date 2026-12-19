import { beforeAll, describe, expect, it } from "vitest";
import { freshDb } from "../../test/db";
import { scopeArgs } from "./tenancy";
import { runUnscoped, runWithPractice } from "./tenancy";

let t: Awaited<ReturnType<typeof freshDb>>;
let a: string, b: string, patientA: string, patientB: string;

beforeAll(async () => {
  t = await freshDb(new Date("2026-12-15T15:00:00Z"));
  a = (await t.db.practice.findFirstOrThrow()).id;
  b = (await t.db.practice.create({ data: { name: "Second Practice", timeZone: "America/Chicago" } })).id;
  patientA = (await t.db.patient.findFirstOrThrow({ where: { practiceId: a } })).id;
  patientB = (await t.db.patient.create({ data: { practiceId: b, firstName: "Zed", lastName: "Other", birthDate: "1990-01-01", sex: "F" } })).id;
  await t.db.ledgerEntry.createMany({ data: [{ patientId: patientB, kind: "CHARGE", amountCents: 12300, at: new Date(), memo: "b charge" } as never] }).catch(() => {});
});

describe("practice scoping", () => {
  it("lists only the rows of the practice in scope", async () => {
    const inA = await runWithPractice(a, () => t.db.patient.findMany({ select: { id: true, practiceId: true } }));
    expect(inA.length).toBeGreaterThan(100);
    expect(inA.every((p) => p.practiceId === a)).toBe(true);
    const inB = await runWithPractice(b, () => t.db.patient.findMany({ select: { id: true } }));
    expect(inB.map((p) => p.id)).toEqual([patientB]);
  });
  it("hides another practice's row from findUnique, even with its exact id", async () => {
    expect(await runWithPractice(a, () => t.db.patient.findUnique({ where: { id: patientB } }))).toBeNull();
    expect(await runWithPractice(b, () => t.db.patient.findUnique({ where: { id: patientA } }))).toBeNull();
    expect((await runWithPractice(a, () => t.db.patient.findUnique({ where: { id: patientA } })))?.id).toBe(patientA);
  });
  it("cannot update or delete another practice's row", async () => {
    await expect(runWithPractice(a, () => t.db.patient.update({ where: { id: patientB }, data: { city: "Hacked" } }))).rejects.toThrow();
    expect((await runWithPractice(a, () => t.db.patient.updateMany({ where: { id: patientB }, data: { city: "Hacked" } }))).count).toBe(0);
    expect((await runWithPractice(a, () => t.db.patient.deleteMany({ where: { id: patientB } }))).count).toBe(0);
    expect((await runUnscoped(() => t.db.patient.findUniqueOrThrow({ where: { id: patientB } }))).city).toBeNull();
  });
  it("scopes child tables through their patient", async () => {
    const seenByA = await runWithPractice(a, () => t.db.recall.findMany({ select: { patientId: true } }));
    expect(seenByA.length).toBeGreaterThan(0);
    expect(seenByA.every((r) => r.patientId !== patientB)).toBe(true);
    expect(await runWithPractice(b, () => t.db.treatmentItem.count())).toBe(0);
    expect(await runWithPractice(b, () => t.db.caseEvent.count())).toBe(0);
    expect(await runWithPractice(b, () => t.db.claimLine.count())).toBe(0);
  });
  it("counts, aggregates and groups inside the practice only", async () => {
    expect(await runWithPractice(b, () => t.db.appointment.count())).toBe(0);
    expect(await runWithPractice(b, () => t.db.case.count())).toBe(0);
    const g = await runWithPractice(b, () => t.db.appointment.groupBy({ by: ["status"], _count: true }));
    expect(g).toEqual([]);
  });
  it("stamps the practice on rows it creates, and ignores a forged one in a where clause", async () => {
    const row = await runWithPractice(b, () => t.db.operatory.create({ data: { name: "Op 1", sortOrder: 1 } as never }));
    expect(row.practiceId).toBe(b);
    expect(await runWithPractice(a, () => t.db.operatory.findUnique({ where: { id: row.id } }))).toBeNull();
    // asking for the other practice by filter still returns nothing, because the scope is ANDed on
    expect(await runWithPractice(a, () => t.db.patient.findMany({ where: { practiceId: b } }))).toEqual([]);
  });
  it("keeps the audit log per practice", async () => {
    await runWithPractice(b, () => t.db.auditLog.create({ data: { actorId: "x", role: "ADMIN", action: "test", entity: "e" } }));
    expect(await runWithPractice(a, () => t.db.auditLog.count({ where: { action: "test" } }))).toBe(0);
    expect(await runWithPractice(b, () => t.db.auditLog.count({ where: { action: "test" } }))).toBe(1);
  });
  it("shares sample images but not another practice's uploads", async () => {
    const shared = await runWithPractice(b, () => t.db.imagingAsset.count({ where: { kind: "pano" } }));
    expect(shared).toBeGreaterThan(0);
    await runWithPractice(a, () => t.db.imagingAsset.create({ data: { key: "upload-x.stl", kind: "mesh", src: "/x", dataset: "Uploaded scan", license: "x", sourceUrl: "x" } }));
    expect(await runWithPractice(b, () => t.db.imagingAsset.count({ where: { key: "upload-x.stl" } }))).toBe(0);
    expect(await runWithPractice(a, () => t.db.imagingAsset.count({ where: { key: "upload-x.stl" } }))).toBe(1);
  });
  it("lets only the practice itself be read as a practice", async () => {
    expect((await runWithPractice(b, () => t.db.practice.findMany())).map((p) => p.id)).toEqual([b]);
  });
});

describe("scopeArgs", () => {
  it("keeps a unique field at the top level so update and findUnique stay valid", () => {
    const out = scopeArgs("Patient", "findUnique", { where: { id: "p1" } }, "pr1") as { where: Record<string, unknown> };
    expect(out.where.id).toBe("p1");
    expect(out.where.AND).toEqual([{ practiceId: "pr1" }]);
  });
  it("does not touch shared reference data", () => {
    const args = { where: { code: "SR-101" } };
    expect(scopeArgs("ProcedureType", "findMany", args, "pr1")).toBe(args);
  });
});
