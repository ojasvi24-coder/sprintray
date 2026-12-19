"use server";
import { revalidatePath } from "next/cache";
import { runAction } from "@/server/action";
import { updatePatient } from "@/server/patients";
import { acceptPlanItem, addCondition, declinePlanItem, reconsiderPlanItem, setPlanPhase, planProcedure, removeCondition, removePlanItem } from "@/server/chart";

export async function addConditionAction(patientId: string, tooth: string, condition: string, detail?: { surfaces?: string; note?: string }) { return runAction(async (a) => ({ id: await addCondition(a, patientId, tooth, condition, detail) })); }
export async function removeConditionAction(id: string) { return runAction(async (a) => { await removeCondition(a, id); }); }
export async function planAction(patientId: string, tooth: string | null, code: string) { return runAction(async (a) => ({ id: await planProcedure(a, patientId, tooth, code) })); }
export async function removePlanAction(id: string) { return runAction(async (a) => { await removePlanItem(a, id); }); }
export async function acceptAction(itemId: string) { return runAction(async (a) => ({ caseId: await acceptPlanItem(a, itemId) })); }
export async function updateDemographicsAction(patientId: string, input: unknown) {
  return runAction(async (a) => { await updatePatient(a, patientId, input); revalidatePath(`/patients/${patientId}`); });
}

export async function signSoapAction(input: unknown) {
  return runAction(async (a) => { const { signSoapNote } = await import("@/modules/clinical/server"); const r = await signSoapNote(a, input); revalidatePath("/patients", "layout"); return r; });
}

export async function recordPaymentAction(input: unknown) {
  return runAction(async (a) => { const { recordPayment } = await import("@/server/billing"); await recordPayment(a, input); revalidatePath("/patients", "layout"); revalidatePath("/insights"); });
}

export async function declineAction(itemId: string) { return runAction(async (a) => { await declinePlanItem(a, itemId); }); }
export async function reconsiderAction(itemId: string) { return runAction(async (a) => { await reconsiderPlanItem(a, itemId); }); }
export async function phaseAction(itemId: string, phase: number) { return runAction(async (a) => { await setPlanPhase(a, itemId, phase); }); }

export async function savePerioAction(input: unknown) {
  return runAction(async (a) => { const { savePerio } = await import("@/server/perio"); const r = await savePerio(a, input); revalidatePath(`/patients/${(input as { patientId: string }).patientId}`); return r; });
}

export async function addMedicalAction(input: unknown) {
  return runAction(async (a) => { const { addMedicalItem } = await import("@/server/patients"); await addMedicalItem(a, input); revalidatePath(`/patients/${(input as { patientId: string }).patientId}`); });
}
export async function removeMedicalAction(patientId: string, itemId: string) {
  return runAction(async (a) => { const { removeMedicalItem } = await import("@/server/patients"); await removeMedicalItem(a, itemId); revalidatePath(`/patients/${patientId}`); });
}
