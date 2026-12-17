import { beforeAll, describe, expect, it } from "vitest";
import { freshDb } from "../../test/db";
import { ForbiddenError } from "@/lib/permissions";
import { listAudit } from "./auditLog";
import { getClinicalNotes, getPatient, updatePatient } from "./patients";

let t: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => { t = await freshDb(new Date("2026-12-15T15:00:00Z")); });

describe("patient records", () => {
  it("writes an audit row with a diff when demographics change", async () => {
    const id = t.ids.heroPatientId;
    const before = (await t.db.patient.findUniqueOrThrow({ where: { id } })).city;
    await updatePatient(t.front, id, { city: "Testville" });
    const row = (await t.db.auditLog.findFirst({ where: { entity: "patient", action: "update" } }))!;
    expect(row).toMatchObject({ entityId: id, actorId: t.front.id });
    expect(row.diff).toEqual({ before: { city: before }, after: { city: "Testville" } });
    await expect(updatePatient(t.front, id, { sex: "F" })).rejects.toThrow(); // not a demographic field this path edits
    await expect(updatePatient(t.dentist, id, { city: "x" })).rejects.toBeInstanceOf(ForbiddenError);
  });
  it("audits reads and keeps clinical notes from the lab and the front desk", async () => {
    const id = t.ids.scenario.maxedOut;
    await expect(getClinicalNotes(t.lab, id)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(getClinicalNotes(t.front, id)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(getPatient(t.lab, id)).rejects.toBeInstanceOf(ForbiddenError);
    expect(await getClinicalNotes(t.dentist, id)).toHaveLength(1);
    expect(await t.db.auditLog.count({ where: { entity: "clinical_note", entityId: id, actorId: t.dentist.id } })).toBe(1);
  });
  it("filters the audit log by user and entity, for the admin only", async () => {
    const page = await listAudit(t.admin, { user: t.front.id, entity: "patient" });
    expect(page.total).toBeGreaterThan(0);
    expect(page.rows.every((r) => r.actorId === t.front.id && r.entity === "patient")).toBe(true);
    expect((await listAudit(t.admin, { to: "2000-01-01" })).total).toBe(0);
    await expect(listAudit(t.dentist)).rejects.toBeInstanceOf(ForbiddenError);
  });
});
