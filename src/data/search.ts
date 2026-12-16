import { eq, inArray, like, or } from "drizzle-orm";
import { getDb } from "@/db/client";
import { cases, patients } from "@/db/schema";
import { audit, type Actor } from "@/auth/audit";
import { assertCan, can } from "@/auth/permissions";

const LIMIT = 8;

/**
 * Palette search. Runs on the server with a row limit so it stays fast on a few thousand patients.
 * The search text is never written to the audit log: it is usually a patient name (PHI).
 */
export async function paletteSearch(actor: Actor, raw: string) {
  assertCan(actor.role, "patient.read");
  const q = raw.trim().slice(0, 60).replace(/[%_]/g, "");
  if (!q) return { patients: [], cases: [] };
  const db = getDb();
  const [first, ...rest] = q.split(/\s+/);
  const match = rest.length
    ? or(like(patients.lastName, `${rest.join(" ")}%`), like(patients.lastName, `${q}%`))
    : or(like(patients.lastName, `${first}%`), like(patients.firstName, `${first}%`));
  const ps = await db.select({ id: patients.id, f: patients.firstName, l: patients.lastName, b: patients.birthDate })
    .from(patients).where(match).orderBy(patients.lastName, patients.firstName).limit(LIMIT);
  const cs = can(actor.role, "case.read") && ps.length
    ? await db.select({ id: cases.id, indication: cases.indication, state: cases.state, pid: cases.patientId })
        .from(cases).innerJoin(patients, eq(patients.id, cases.patientId)).where(inArray(cases.patientId, ps.map((p) => p.id))).limit(LIMIT)
    : [];
  const names = new Map(ps.map((p) => [p.id, `${p.f} ${p.l}`]));
  await audit(db, actor, "search", "palette", undefined, `len=${q.length} patients=${ps.length} cases=${cs.length}`);
  return {
    patients: ps.map((p) => ({ id: p.id, name: `${p.f} ${p.l}`, born: p.b })),
    cases: cs.map((c) => ({ id: c.id, label: c.indication.replace(/_/g, " "), patient: names.get(c.pid) ?? "", state: c.state })),
  };
}
