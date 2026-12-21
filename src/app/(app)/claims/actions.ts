"use server";
import { revalidatePath } from "next/cache";
import { attachRecord, draftNarrativeFor, decideAppeal, draftAppeal, saveNarrative, setSurfaces, submitClaim } from "@/server/claims";
import { runAction } from "@/server/action";
import type { Attachment } from "@/domain/claimRules";

const done = () => revalidatePath("/claims", "layout");

export async function saveNarrativeAction(id: string, text: string) { return runAction(async (a) => { await saveNarrative(a, id, text); done(); }); }
export async function attachAction(id: string, kind: Attachment) { return runAction(async (a) => { await attachRecord(a, id, kind); done(); }); }
export async function surfacesAction(id: string, lineId: string, surfaces: string) { return runAction(async (a) => { await setSurfaces(a, id, lineId, surfaces); done(); }); }
export async function submitClaimAction(id: string) { return runAction(async (a) => { await submitClaim(a, id); done(); }); }
export async function draftAppealAction(id: string) { return runAction(async (a) => { await draftAppeal(a, id); done(); }); }
export async function decideAppealAction(actionId: string, accept: boolean) { return runAction(async (a) => { await decideAppeal(a, actionId, accept); done(); }); }

export async function insurancePaymentAction(input: unknown) {
  return runAction(async (a) => { const { postInsurancePayment } = await import("@/server/billing"); await postInsurancePayment(a, input); done(); revalidatePath("/insights"); revalidatePath("/patients", "layout"); revalidatePath("/billing", "layout"); });
}

export async function draftNarrativeAction(id: string, existing: string) {
  return runAction(async (a) => { const r = await draftNarrativeFor(a, id, existing); const { logAiUse } = await import("@/modules/ai/claude"); await logAiUse(a, "claim-shield", "shown", "fallback", id); return r; });
}
