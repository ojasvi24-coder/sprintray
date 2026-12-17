"use server";
import { revalidatePath } from "next/cache";
import { runAction } from "@/server/action";
import { verifyUpcoming } from "@/server/eligibility";
import { markRecallContacted, signNote } from "@/server/today";

const done = () => revalidatePath("/", "layout");

export async function verifyUpcomingAction() { return runAction(async (a) => { await verifyUpcoming(a); done(); }); }
export async function recallContactedAction(id: string) { return runAction(async (a) => { await markRecallContacted(a, id); done(); }); }
export async function signNoteAction(id: string) { return runAction(async (a) => { await signNote(a, id); done(); }); }
