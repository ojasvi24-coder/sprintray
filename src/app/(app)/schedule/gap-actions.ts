"use server";
import { revalidatePath } from "next/cache";
import { markSlotBooked, offerSlot } from "@/modules/ai/gapFiller";
import { runAction } from "@/server/action";

export async function offerSlotAction(input: unknown) { return runAction(async (a) => { await offerSlot(a, input); revalidatePath("/schedule"); }); }
export async function slotBookedAction(id: string) { return runAction(async (a) => { await markSlotBooked(a, id); revalidatePath("/schedule"); }); }
