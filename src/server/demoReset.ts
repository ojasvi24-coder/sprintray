import { assertCan } from "@/lib/permissions";
import { demoMode } from "@/lib/demo";
import type { Actor } from "./audit";
import { createDb } from "./db";
import { isSeeded, seed, wipe } from "./seed";
import { runUnscoped } from "./tenancy";
import { ValidationError } from "./validate";

/**
 * Puts the sample practice back to its starting data. Only in demo mode, only for a manager, and only while the database holds
 * nothing but the sample practice: a database that also holds a real practice is never wiped. The caller signs in again afterwards.
 */
export async function resetDemo(actor: Actor) {
  assertCan(actor.role, "team.manage");
  if (!demoMode()) throw new ValidationError("Reset is only available in demo mode.");
  const db = createDb();
  try {
    const practices = await runUnscoped(() => db.practice.findMany({ select: { name: true } }));
    if (practices.length > 1 || (practices.length === 1 && !practices[0].name.endsWith("(fictional)"))) throw new ValidationError("This database holds a practice other than the sample one, so it will not be reset.");
    if (await isSeeded(db)) await wipe(db);
    const r = await seed(db);
    return { patients: r.patients };
  } finally { await db.$disconnect(); }
}
