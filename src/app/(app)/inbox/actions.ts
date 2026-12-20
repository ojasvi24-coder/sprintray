"use server";
import { revalidatePath } from "next/cache";
import { markHandled, replyToRequest } from "@/modules/portal/inbox";
import { runAction } from "@/server/action";

export async function markHandledAction(id: string) { return runAction(async (a) => { await markHandled(a, id); revalidatePath("/inbox"); }); }
export async function replyAction(id: string, text: string) { return runAction(async (a) => { await replyToRequest(a, id, text); revalidatePath("/inbox"); }); }
