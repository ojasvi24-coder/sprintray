import { assertCan, can } from "@/lib/permissions";
import { audit, type Actor } from "./audit";
import { getDb } from "./db";

const LIMIT = 8;

/**
 * Palette search with a row limit. Roles without patient access (lab) get cases only.
 * The search text is never written to the audit log: it is usually a patient name.
 */
export async function paletteSearch(actor: Actor, raw: string) {
  assertCan(actor.role, "case.read");
  const q = raw.trim().slice(0, 60).replace(/[%_]/g, "");
  if (!q) return { patients: [], cases: [] };
  const db = getDb();
  const [first, ...rest] = q.split(/\s+/);
  const starts = (v: string) => ({ startsWith: v, mode: "insensitive" as const });
  const name = rest.length
    ? { OR: [{ lastName: starts(rest.join(" ")) }, { lastName: starts(q) }] }
    : { OR: [{ lastName: starts(first) }, { firstName: starts(first) }] };
  const ps = await db.patient.findMany({ where: { deletedAt: null, ...name }, orderBy: [{ lastName: "asc" }, { firstName: "asc" }], take: LIMIT, select: { id: true, firstName: true, lastName: true, birthDate: true } });
  const cs = ps.length ? await db.case.findMany({ where: { patientId: { in: ps.map((p) => p.id) } }, take: LIMIT, select: { id: true, type: true, state: true, patientId: true } }) : [];
  const names = new Map(ps.map((p) => [p.id, `${p.firstName} ${p.lastName}`]));
  const patients = can(actor.role, "patient.read") ? ps : [];
  await audit(db, actor, "read", "patient_search", undefined, `len=${q.length} patients=${patients.length} cases=${cs.length}`);
  return {
    patients: patients.map((p) => ({ id: p.id, name: names.get(p.id)!, born: p.birthDate })),
    cases: cs.map((c) => ({ id: c.id, label: c.type.replace(/_/g, " "), patient: names.get(c.patientId) ?? "", state: c.state })),
  };
}
