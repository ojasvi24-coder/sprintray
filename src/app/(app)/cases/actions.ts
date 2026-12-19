"use server";
import { runAction } from "@/server/action";
import { deliveryGaps } from "@/server/recordGaps";
import { advanceCase } from "@/server/cases";
import type { CaseEvent } from "@/domain/caseMachine";

export async function advanceCaseAction(id: string, type: CaseEvent["type"], reason?: string) {
  return runAction(async (a) => { const state = await advanceCase(a, id, type, reason); return { state, warnings: type === "DELIVERED" ? (await deliveryGaps(id)).map((g) => g.message) : [] }; });
}
