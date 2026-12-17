import type { Role } from "@/lib/permissions";
import type { Db } from "./db";

export interface Actor { id: string; role: Role; name: string }
export type Diff = { before: Record<string, unknown> | null; after: Record<string, unknown> | null };

/** Only the fields that changed, so the diff stays small and readable. */
export function changes(before: object, after: object): Diff {
  const b = before as Record<string, unknown>, a = after as Record<string, unknown>;
  const keys = Object.keys(a).filter((k) => JSON.stringify(b[k]) !== JSON.stringify(a[k]));
  return { before: Object.fromEntries(keys.map((k) => [k, b[k] ?? null])), after: Object.fromEntries(keys.map((k) => [k, a[k] ?? null])) };
}

// Every read of a patient record and every write goes through here.
export async function audit(db: Pick<Db, "auditLog">, actor: Actor, action: string, entity: string, entityId?: string, detail?: string, diff?: Diff) {
  await db.auditLog.create({
    data: {
      actorId: actor.id, role: actor.role, action, entity, entityId: entityId ?? null, detail: detail ?? null,
      diff: diff ? JSON.parse(JSON.stringify(diff)) : undefined,
    },
  });
}
export const created = (after: object): Diff => ({ before: null, after: after as Record<string, unknown> });
export const removed = (before: object): Diff => ({ before: before as Record<string, unknown>, after: null });
