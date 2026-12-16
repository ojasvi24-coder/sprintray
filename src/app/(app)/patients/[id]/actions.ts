"use server";
import { getActor } from "@/auth/session";
import { ForbiddenError } from "@/auth/permissions";
import { acceptPlanItem, addCondition, planProcedure, removeCondition, removePlanItem, ValidationError } from "@/data/chart";

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

async function run<T extends object>(fn: (a: NonNullable<Awaited<ReturnType<typeof getActor>>>) => Promise<T>): Promise<Result<T>> {
  const actor = await getActor();
  if (!actor) return { ok: false, error: "Your session ended. Sign in again." };
  try { return { ok: true, ...(await fn(actor)) }; }
  catch (e) {
    if (e instanceof ForbiddenError) return { ok: false, error: "Your role cannot do that." };
    if (e instanceof ValidationError) return { ok: false, error: e.message };
    throw e;
  }
}

export async function addConditionAction(patientId: string, tooth: string, condition: string) { return run(async (a) => ({ id: await addCondition(a, patientId, tooth, condition) })); }
export async function removeConditionAction(id: string) { return run(async (a) => { await removeCondition(a, id); return {}; }); }
export async function planAction(patientId: string, tooth: string | null, code: string) { return run(async (a) => ({ id: await planProcedure(a, patientId, tooth, code) })); }
export async function removePlanAction(id: string) { return run(async (a) => { await removePlanItem(a, id); return {}; }); }
export async function acceptAction(itemId: string) { return run(async (a) => ({ caseId: await acceptPlanItem(a, itemId) })); }
