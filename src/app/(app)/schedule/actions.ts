"use server";
import { getActor } from "@/auth/session";
import { ForbiddenError } from "@/auth/permissions";
import { ValidationError } from "@/data/chart";
import { moveAppointment } from "@/data/schedule";

export async function moveAppointmentAction(id: string, operatoryId: string, startsAtIso: string): Promise<{ ok: true; from: { operatoryId: string; startsAt: string } } | { ok: false; error: string }> {
  const actor = await getActor();
  if (!actor) return { ok: false, error: "Your session ended. Sign in again." };
  try { return { ok: true, ...(await moveAppointment(actor, id, operatoryId, startsAtIso)) }; }
  catch (e) {
    if (e instanceof ForbiddenError) return { ok: false, error: "Your role cannot reschedule." };
    if (e instanceof ValidationError) return { ok: false, error: e.message };
    throw e;
  }
}
