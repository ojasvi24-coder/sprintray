import type { Role } from "@/lib/permissions";
import type { Db } from "./db";
import { visitorId } from "./visitor";

export interface Actor { id: string; role: Role; name: string }
export type Diff = { before: Record<string, unknown> | null; after: Record<string, unknown> | null };

/** Only the fields that changed, so the diff stays small and readable. */
export function changes(before: object, after: object): Diff {
  const b = before as Record<string, unknown>, a = after as Record<string, unknown>;
  const keys = Object.keys(a).filter((k) => JSON.stringify(b[k]) !== JSON.stringify(a[k]));
  return { before: Object.fromEntries(keys.map((k) => [k, b[k] ?? null])), after: Object.fromEntries(keys.map((k) => [k, a[k] ?? null])) };
}

/**
 * One page load can reach the same read twice: a streamed render and its refetch, a prefetch followed by the visit,
 * or two components asking for the same record. Identical reads by the same person inside this window are one event.
 * Writes are never merged. The window is short, so a real second look a moment later still shows up.
 */
export const READ_DEDUPE_MS = 2000;
const recentReads: Map<string, number> = ((globalThis as { __auditReads?: Map<string, number> }).__auditReads ??= new Map());

/** True when this read repeats one that was just recorded. */
export function isRepeatRead(actor: Actor, action: string, entity: string, entityId: string | undefined, detail: string | undefined, now = Date.now()): boolean {
  if (action !== "read") return false;
  const key = `${actor.id}|${entity}|${entityId ?? ""}|${detail ?? ""}`;
  const last = recentReads.get(key);
  recentReads.set(key, now);
  if (recentReads.size > 2000) for (const [k, t] of recentReads) if (now - t > READ_DEDUPE_MS) recentReads.delete(k);
  return last !== undefined && now - last < READ_DEDUPE_MS;
}

// Every read of a patient record and every write goes through here.
export async function audit(db: Pick<Db, "auditLog">, actor: Actor, action: string, entity: string, entityId?: string, detail?: string, diff?: Diff) {
  if (isRepeatRead(actor, action, entity, entityId, detail)) return;
  await db.auditLog.create({
    data: {
      actorId: actor.id, role: actor.role, action, entity, entityId: entityId ?? null, detail: detail ?? null, sessionId: await visitorId(),
      diff: diff ? JSON.parse(JSON.stringify(diff)) : undefined,
    },
  });
}
export const created = (after: object): Diff => ({ before: null, after: after as Record<string, unknown> });
export const removed = (before: object): Diff => ({ before: before as Record<string, unknown>, after: null });
