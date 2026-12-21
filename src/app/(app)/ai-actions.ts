"use server";
import { z } from "zod";
import { AI_FEATURES, logAiUse } from "@/modules/ai/claude";
import { runAction } from "@/server/action";

const input = z.object({ feature: z.enum(AI_FEATURES), outcome: z.enum(["shown", "accepted", "rejected"]), mode: z.enum(["ai", "fallback"]), ref: z.string().max(80).optional() });

/** A person accepted or rejected an AI draft. Nothing else happens here: records change only through their own actions. */
export async function aiDecisionAction(raw: unknown) {
  return runAction(async (a) => { const i = input.parse(raw); await logAiUse(a, i.feature, i.outcome, i.mode, i.ref); });
}
