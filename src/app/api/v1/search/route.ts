import { NextResponse } from "next/server";
import { getActor } from "@/auth/session";
import { getDb } from "@/db/client";
import { cases, patients } from "@/db/schema";
import { audit } from "@/auth/audit";
import { can } from "@/auth/permissions";

// Palette preload: names only, so the client can filter without a round trip per keystroke.
export async function GET() {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  if (!can(actor.role, "patient.read")) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const db = getDb();
  const ps = await db.select({ id: patients.id, f: patients.firstName, l: patients.lastName, b: patients.birthDate }).from(patients).orderBy(patients.lastName);
  const names = new Map(ps.map((p) => [p.id, `${p.f} ${p.l}`]));
  const cs = can(actor.role, "case.read") ? await db.select().from(cases) : [];
  await audit(db, actor, "search", "palette", undefined, `patients=${ps.length} cases=${cs.length}`);
  return NextResponse.json({
    patients: ps.map((p) => ({ id: p.id, name: `${p.f} ${p.l}`, born: p.b })),
    cases: cs.map((c) => ({ id: c.id, label: `${c.indication.replace("_", " ")}`, patient: names.get(c.patientId) ?? "", state: c.state })),
  });
}
