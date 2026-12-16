import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { auditLog } from "@/db/schema";
import { audit, type Actor } from "@/auth/audit";
import { assertCan } from "@/auth/permissions";

export const AUDIT_PAGE = 50;

export async function listAudit(actor: Actor, opts: { actorId?: string; entityId?: string; page?: number } = {}) {
  assertCan(actor.role, "audit.read");
  const db = getDb();
  const where = and(opts.actorId ? eq(auditLog.actorId, opts.actorId) : undefined, opts.entityId ? eq(auditLog.entityId, opts.entityId) : undefined);
  const rows = await db.select().from(auditLog).where(where).orderBy(desc(auditLog.id)).limit(AUDIT_PAGE).offset(Math.max(0, opts.page ?? 0) * AUDIT_PAGE);
  await audit(db, actor, "read", "audit_log", undefined, `n=${rows.length}`);
  return rows;
}
