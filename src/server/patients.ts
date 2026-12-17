import { z } from "zod";
import { assertCan, can } from "@/lib/permissions";
import { audit, changes, type Actor } from "./audit";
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

const demographics = z.object({
  firstName: z.string().trim().min(1).max(80).optional(),
  lastName: z.string().trim().min(1).max(80).optional(),
  city: z.string().trim().max(80).nullable().optional(),
  state: z.string().trim().max(80).nullable().optional(),
}).strict();

/** Demographics only. There is no screen for this yet; the permission and audit path exist and are tested. */
export async function updatePatient(actor: Actor, patientId: string, input: unknown) {
  assertCan(actor.role, "patient.demographics.write");
  const data = parse(demographics, input);
  const db = getDb();
  const before = await db.patient.findFirst({ where: { id: parse(idSchema, patientId), ...live } });
  if (!before) throw new ValidationError("Patient not found");
  const after = await db.patient.update({ where: { id: before.id }, data });
  await audit(db, actor, "update", "patient", before.id, undefined, changes(before, after));
  return after;
}
