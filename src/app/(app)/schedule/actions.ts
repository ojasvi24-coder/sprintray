"use server";
import { revalidatePath } from "next/cache";
import { runAction } from "@/server/action";
import { moveAppointment, setAppointmentStatus } from "@/server/schedule";

export async function moveAppointmentAction(id: string, operatoryId: string, startsAtIso: string) {
  return runAction(async (a) => {
    const r = await moveAppointment(a, id, operatoryId, startsAtIso);
    revalidatePath("/schedule");
    return r;
  });
}

export async function setStatusAction(id: string, status: string) {
  return runAction(async (a) => { const r = await setAppointmentStatus(a, id, status); revalidatePath("/schedule"); return r; });
}
