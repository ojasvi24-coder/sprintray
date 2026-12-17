"use server";
import { runAction } from "@/server/action";
import { acceptPlanItem, addCondition, planProcedure, removeCondition, removePlanItem } from "@/server/chart";

export async function addConditionAction(patientId: string, tooth: string, condition: string) { return runAction(async (a) => ({ id: await addCondition(a, patientId, tooth, condition) })); }
export async function removeConditionAction(id: string) { return runAction(async (a) => { await removeCondition(a, id); }); }
export async function planAction(patientId: string, tooth: string | null, code: string) { return runAction(async (a) => ({ id: await planProcedure(a, patientId, tooth, code) })); }
export async function removePlanAction(id: string) { return runAction(async (a) => { await removePlanItem(a, id); }); }
export async function acceptAction(itemId: string) { return runAction(async (a) => ({ caseId: await acceptPlanItem(a, itemId) })); }
