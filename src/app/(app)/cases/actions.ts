"use server";
import { getActor } from "@/auth/session";
import { ForbiddenError } from "@/auth/permissions";
import { ValidationError } from "@/data/chart";
import { advanceCase } from "@/data/cases";
import type { CaseEvent } from "@/domain/caseMachine";

export async function advanceCaseAction(id: string, type: CaseEvent["type"], reason?: string): Promise<{ ok: true; state: string } | { ok: false; error: string }> {
  const actor = await getActor();
  if (!actor) return { ok: false, error: "Your session ended. Sign in again." };
  try { return { ok: true, state: await advanceCase(actor, id, type, reason) }; }
  catch (e) {
    if (e instanceof ForbiddenError) return { ok: false, error: "Your role cannot do that step. It belongs to another role." };
    if (e instanceof ValidationError) return { ok: false, error: e.message };
    throw e;
  }
}
