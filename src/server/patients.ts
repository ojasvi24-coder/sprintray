import { z } from "zod";
import { assertCan, can } from "@/lib/permissions";
import { audit, changes, created, type Actor } from "./audit";
import { getDb } from "./db";
import { id as idSchema, parse, ValidationError } from "./validate";

const live = { deletedAt: null };

export async function searchPatients(actor: Actor, q: string, limit = 20) {
  assertCan(actor.role, "patient.read");
  const term = parse(z.string().max(60), q).trim();
  const db = getDb();
  const rows = await db.patient.findMany({
    where: { ...live, ...(term ? { OR: [{ lastName: { contains: term, mode: "insensitive" } }, { firstName: { contains: term, mode: "insensitive" } }] } : {}) },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }], take: limit,
    select: { id: true, firstName: true, lastName: true, birthDate: true },
  });
  await audit(db, actor, "read", "patient_list", undefined, `len=${term.length} n=${rows.length}`); // never the text: it is usually a name
  return rows;
}

export async function openCaseCounts(actor: Actor) {
  assertCan(actor.role, "case.read");
  const rows = await getDb().case.groupBy({ by: ["patientId"], where: { state: { notIn: ["delivered", "billed"] } }, _count: true });
  return new Map(rows.map((r) => [r.patientId, r._count]));
}

// Field-level access: medical history and insurance only for roles that may see them.
export async function getPatient(actor: Actor, patientId: string) {
  assertCan(actor.role, "patient.read");
  const db = getDb();
  const p = await db.patient.findFirst({ where: { id: parse(idSchema, patientId), ...live } });
  if (!p) return null;
  const medical = can(actor.role, "patient.medical.read") ? await db.medicalItem.findMany({ where: { patientId: p.id } }) : undefined;
  const insurance = can(actor.role, "patient.insurance.read") ? await db.insurancePolicy.findMany({ where: { patientId: p.id } }) : undefined;
  await audit(db, actor, "read", "patient", p.id, `fields=base${medical ? ",medical" : ""}${insurance ? ",insurance" : ""}`);
  return { ...p, syntheaId: undefined, medical, insurance };
}

export async function getClinicalNotes(actor: Actor, patientId: string) {
  assertCan(actor.role, "notes.read");
  const db = getDb();
  const rows = await db.clinicalNote.findMany({ where: { patientId: parse(idSchema, patientId) }, orderBy: { createdAt: "desc" } });
  await audit(db, actor, "read", "clinical_note", patientId, `n=${rows.length}`);
  return rows;
}

const phoneField = z.string().trim().max(30).regex(/^[0-9+().\-\s]*$/, "Use digits, spaces and + ( ) - only.").nullable().optional();
const contact = {
  phone: phoneField,
  email: z.string().trim().max(120).refine((v) => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Enter a valid email.").nullable().optional(),
  address1: z.string().trim().max(120).nullable().optional(),
  postalCode: z.string().trim().max(12).nullable().optional(),
  guardianName: z.string().trim().max(80).nullable().optional(),
  guardianPhone: phoneField,
};
const demographics = z.object({
  firstName: z.string().trim().min(1).max(80).optional(),
  lastName: z.string().trim().min(1).max(80).optional(),
  city: z.string().trim().max(80).nullable().optional(),
  state: z.string().trim().max(80).nullable().optional(),
  ...contact,
}).strict();

/** Demographics only. There is no screen for this yet; the permission and audit path exist and are tested. */
export async function updatePatient(actor: Actor, patientId: string, input: unknown) {
  assertCan(actor.role, "patient.demographics.write");
  const parsed = parse(demographics, input);
  const data = Object.fromEntries(Object.entries(parsed).map(([k, v]) => [k, typeof v === "string" && v === "" && !["firstName", "lastName"].includes(k) ? null : v]));
  const db = getDb();
  const before = await db.patient.findFirst({ where: { id: parse(idSchema, patientId), ...live } });
  if (!before) throw new ValidationError("Patient not found");
  const after = await db.patient.update({ where: { id: before.id }, data });
  await audit(db, actor, "update", "patient", before.id, undefined, changes(before, after));
  return after;
}

const newPatient = z.object({
  firstName: z.string().trim().min(1, "Enter a first name.").max(60),
  lastName: z.string().trim().min(1, "Enter a last name.").max(60),
  birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the birth date.").refine((d) => { const t = Date.parse(`${d}T00:00:00Z`); return !Number.isNaN(t) && t < Date.now() && t > Date.parse("1890-01-01T00:00:00Z"); }, "That birth date is not valid."),
  sex: z.enum(["F", "M", "O"], { error: "Choose one." }),
  city: z.string().trim().max(60).optional(),
  state: z.string().trim().max(30).optional(),
  phone: phoneField, email: contact.email, address1: contact.address1, postalCode: contact.postalCode, guardianName: contact.guardianName, guardianPhone: phoneField,
});

export async function createPatient(actor: Actor, raw: unknown) {
  assertCan(actor.role, "patient.demographics.write");
  const input = parse(newPatient, raw);
  const db = getDb();
  const practice = await db.practice.findFirstOrThrow({ select: { id: true } });
  const dupe = await db.patient.findFirst({ where: { ...live, firstName: { equals: input.firstName, mode: "insensitive" }, lastName: { equals: input.lastName, mode: "insensitive" }, birthDate: input.birthDate }, select: { id: true } });
  if (dupe) throw new ValidationError("A patient with that name and birth date already exists.");
  const row = await db.patient.create({ data: { practiceId: practice.id, ...input, city: input.city || null, state: input.state || null, phone: input.phone || null, email: input.email || null, address1: input.address1 || null, postalCode: input.postalCode || null, guardianName: input.guardianName || null, guardianPhone: input.guardianPhone || null } });
  await audit(db, actor, "create", "patient", row.id, undefined, created({ firstName: input.firstName, lastName: input.lastName }));
  return { id: row.id };
}

const medicalSchema = z.object({ patientId: idSchema, kind: z.enum(["allergy", "condition", "medication"]), label: z.string().trim().min(2, "Enter at least 2 characters.").max(80) });

/** Allergies, conditions and medications are clinical facts: only roles that write the chart may change them. */
export async function addMedicalItem(actor: Actor, input: unknown) {
  assertCan(actor.role, "clinical.write");
  const data = parse(medicalSchema, input);
  const db = getDb();
  await db.patient.findFirstOrThrow({ where: { id: data.patientId, ...live } });
  const dupe = await db.medicalItem.findFirst({ where: { patientId: data.patientId, kind: data.kind, label: { equals: data.label, mode: "insensitive" } } });
  if (dupe) throw new ValidationError(`${data.label} is already listed.`);
  const row = await db.medicalItem.create({ data });
  await audit(db, actor, "create", "medical_item", row.id, `patient=${data.patientId} kind=${data.kind}`, created(data));
  return row.id;
}

export async function removeMedicalItem(actor: Actor, itemId: string) {
  assertCan(actor.role, "clinical.write");
  const db = getDb();
  const row = await db.medicalItem.findFirstOrThrow({ where: { id: parse(idSchema, itemId) } });
  await db.medicalItem.delete({ where: { id: row.id } });
  await audit(db, actor, "delete", "medical_item", row.id, `patient=${row.patientId} kind=${row.kind}`);
}
