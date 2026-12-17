import { z } from "zod";
import { assertCan } from "@/lib/permissions";
import { addDays, zonedToUtc } from "@/domain/time";
import { audit, type Actor } from "./audit";
import { getDb } from "./db";
import { getTimeZone } from "./practice";

export const AUDIT_PAGE = 50;
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined);
const text = z.string().max(60).optional().catch(undefined);
export const auditFilter = z.object({ user: text, action: text, entity: text, from: day, to: day, page: z.coerce.number().int().min(0).catch(0) });

export async function listAudit(actor: Actor, raw: Record<string, string | undefined> = {}) {
  assertCan(actor.role, "audit.read");
  const f = auditFilter.parse(raw);
  const db = getDb(), tz = await getTimeZone();
  // Dates are days on the practice's clock; "to" includes that whole day.
  const where = {
    actorId: f.user || undefined, action: f.action || undefined, entity: f.entity || undefined,
    at: { gte: f.from ? zonedToUtc(f.from, 0, tz) : undefined, lt: f.to ? zonedToUtc(addDays(f.to, 1), 0, tz) : undefined },
  };
  const total = await db.auditLog.count({ where });
  const rows = await db.auditLog.findMany({ where, orderBy: [{ at: "desc" }, { id: "desc" }], take: AUDIT_PAGE, skip: f.page * AUDIT_PAGE });
  const users = await db.user.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } });
  const actions = (await db.auditLog.findMany({ distinct: ["action"], select: { action: true }, orderBy: { action: "asc" } })).map((r) => r.action);
  const entities = (await db.auditLog.findMany({ distinct: ["entity"], select: { entity: true }, orderBy: { entity: "asc" } })).map((r) => r.entity);
  await audit(db, actor, "read", "audit_log", undefined, `n=${rows.length}`);
  return { filter: f, rows, total, users, actions, entities, timeZone: tz };
}
