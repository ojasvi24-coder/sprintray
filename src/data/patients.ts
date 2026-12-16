import { eq, like, or, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { patients, insurancePolicies, medicalItems } from "@/db/schema";
import { audit, type Actor } from "@/auth/audit";
import { assertCan, can } from "@/auth/permissions";

export async function searchPatients(actor: Actor, q: string, limit = 20) {
  assertCan(actor.role, "patient.read");
  const db = getDb();
  const term = `%${q.trim()}%`;
  const rows = await db.select({ id: patients.id, firstName: patients.firstName, lastName: patients.lastName, birthDate: patients.birthDate })
    .from(patients).where(q.trim() ? or(like(patients.lastName, term), like(patients.firstName, term)) : sql`1=1`).orderBy(patients.lastName).limit(limit);
  await audit(db, actor, "search", "patient", undefined, `len=${q.trim().length} n=${rows.length}`); // never the text: it is usually a name
  return rows;
}

// Field-level access: lab techs see identity and case context, never medical history or insurance.
export async function getPatient(actor: Actor, id: string) {
  assertCan(actor.role, "patient.read");
  const db = getDb();
  const [p] = await db.select().from(patients).where(eq(patients.id, id));
  if (!p) return null;
  const medical = can(actor.role, "patient.medical.read") ? await db.select().from(medicalItems).where(eq(medicalItems.patientId, id)) : undefined;
  const insurance = can(actor.role, "patient.insurance.read") ? await db.select().from(insurancePolicies).where(eq(insurancePolicies.patientId, id)) : undefined;
  await audit(db, actor, "read", "patient", id, `fields=base${medical ? ",medical" : ""}${insurance ? ",insurance" : ""}`);
  return { ...p, syntheaId: undefined, medical, insurance };
}
