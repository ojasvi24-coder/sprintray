"use server";
import { revalidatePath } from "next/cache";
import { markHandled } from "@/modules/portal/inbox";
import { runAction } from "@/server/action";

export async function markHandledAction(id: string) { return runAction(async (a) => { await markHandled(a, id); revalidatePath("/inbox"); }); }
