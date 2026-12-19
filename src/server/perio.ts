import { z } from "zod";
import { assertCan } from "@/lib/permissions";
import { formatDepths, MAX_DEPTH, SITES } from "@/domain/perio";
import { isTooth } from "@/domain/teeth";
import { audit, type Actor } from "./audit";
import { getDb } from "./db";
import { id as idSchema, parse } from "./validate";

const depth = z.number().int().min(0).max(MAX_DEPTH).nullable();
const saveInput = z.object({
  patientId: idSchema,
  teeth: z.array(z.object({ tooth: z.string().refine(isTooth, "Unknown tooth"), depths: z.array(depth).length(SITES.length), bleeding: z.number().int().min(0).max(SITES.length) })).max(32),
});

/** The latest charting for each tooth. */
export async function getPerio(actor: Actor, patientId: string) {
  assertCan(actor.role, "chart.read");
  const db = getDb();
  const pid = parse(idSchema, patientId);
  const rows = await db.perioReading.findMany({ where: { patientId: pid }, orderBy: { recordedAt: "asc" } });
  const latest = new Map(rows.map((r) => [r.tooth, r])); // later rows replace earlier ones
  await audit(db, actor, "read", "perio", pid, `teeth=${latest.size}`);
  return [...latest.values()].map((r) => ({ tooth: r.tooth, depths: r.depths, bleeding: r.bleeding, recordedAt: r.recordedAt.toISOString() }));
}

/** Saves the teeth that have at least one depth. The history is kept: a new charting adds rows. */
export async function savePerio(actor: Actor, raw: unknown) {
  assertCan(actor.role, "clinical.write");
  const i = parse(saveInput, raw);
  const rows = i.teeth.filter((t) => t.depths.some((d) => d !== null));
  const db = getDb();
  const now = new Date();
  if (rows.length) await db.perioReading.createMany({ data: rows.map((t) => ({ patientId: i.patientId, tooth: t.tooth, depths: formatDepths(t.depths), bleeding: Math.min(t.bleeding, t.depths.filter((d) => d !== null).length), recordedAt: now })) });
  await audit(db, actor, "create", "perio", i.patientId, `teeth=${rows.length}`);
  return { saved: rows.length };
}
