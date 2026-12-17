"use server";
import { revalidatePath } from "next/cache";
import { runAction } from "@/server/action";
import { moveAppointment } from "@/server/schedule";

export async function moveAppointmentAction(id: string, operatoryId: string, startsAtIso: string) {
  return runAction(async (a) => {
    const r = await moveAppointment(a, id, operatoryId, startsAtIso);
    revalidatePath("/schedule");
    return r;
  });
}
