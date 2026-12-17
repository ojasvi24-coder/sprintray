"use server";
import { runAction } from "@/server/action";
import { advanceCase } from "@/server/cases";
import type { CaseEvent } from "@/domain/caseMachine";

export async function advanceCaseAction(id: string, type: CaseEvent["type"], reason?: string) {
  return runAction(async (a) => ({ state: await advanceCase(a, id, type, reason) }));
}
