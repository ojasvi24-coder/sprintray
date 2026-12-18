"use server";
import { revalidatePath } from "next/cache";
import { simulateSend } from "@/modules/comms/server";
import { runAction } from "@/server/action";

export async function simulateSendAction(patientId: string, templateId: string) {
  return runAction(async (a) => { await simulateSend(a, patientId, templateId); revalidatePath("/comms"); });
}
