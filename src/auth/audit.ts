import type { Db } from "@/db/client";
import { auditLog } from "@/db/schema";
import type { Role } from "./permissions";

export interface Actor { id: string; role: Role; name: string }

// Every PHI-style read and write goes through here (see src/data/*).
export async function audit(db: Db, actor: Actor, action: string, entity: string, entityId?: string, detail?: string) {
  await db.insert(auditLog).values({ at: new Date().toISOString(), actorId: actor.id, role: actor.role, action, entity, entityId: entityId ?? null, detail: detail ?? null });
}
