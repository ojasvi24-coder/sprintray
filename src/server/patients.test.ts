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

describe("contact details", () => {
  it("saves phone, email, address and guardian on a new patient and rejects bad ones", async () => {
    const { createPatient } = await import("./patients");
    const { freshDb } = await import("../../test/db");
    const t = await freshDb(new Date("2026-12-15T15:00:00Z"));
    const ok = await createPatient(t.front, { firstName: "Contact", lastName: "Fictional", birthDate: "2015-04-01", sex: "F", phone: "(555) 010-0199", email: "guardian@example.test", address1: "1 Maple St", guardianName: "Pat Fictional", guardianPhone: "555 010 0100" });
    const row = await t.db.patient.findUniqueOrThrow({ where: { id: ok.id } });
    expect(row).toMatchObject({ phone: "(555) 010-0199", email: "guardian@example.test", guardianName: "Pat Fictional" });
    await expect(createPatient(t.front, { firstName: "Bad", lastName: "Phone", birthDate: "2000-01-01", sex: "F", phone: "call me" })).rejects.toThrow(/digits/);
    await expect(createPatient(t.front, { firstName: "Bad", lastName: "Email", birthDate: "2000-01-01", sex: "F", email: "nope" })).rejects.toThrow(/email/i);
  });
});

describe("allergies, conditions and medications", () => {
  it("lets a dentist add and remove each kind, refuses duplicates and non-clinical roles", async () => {
    const { addMedicalItem, removeMedicalItem } = await import("./patients");
    const p = await t.db.patient.findFirstOrThrow();
    const id = await addMedicalItem(t.dentist, { patientId: p.id, kind: "allergy", label: "Latex" });
    await expect(addMedicalItem(t.dentist, { patientId: p.id, kind: "allergy", label: "latex" })).rejects.toThrow(/already listed/);
    await expect(addMedicalItem(t.front, { patientId: p.id, kind: "allergy", label: "Nuts" })).rejects.toThrow();
    await removeMedicalItem(t.dentist, id);
    expect(await t.db.medicalItem.count({ where: { id } })).toBe(0);
  });
});
