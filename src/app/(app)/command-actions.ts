"use server";
import { revalidatePath } from "next/cache";
import { confirmBooking, findPeople, planBooking, resolveCommand, type Plan, type PersonRow, type Resolved } from "@/server/commandBar";
import { runAction } from "@/server/action";
import { assertCan } from "@/lib/permissions";
import { logAiUse } from "@/modules/ai/claude";

export async function planBookingAction(input: unknown) { return runAction<{ plan: Plan }>(async (a) => ({ plan: await planBooking(a, input) })); }
export async function findPeopleAction(name: string) { return runAction<{ people: PersonRow[] }>(async (a) => { assertCan(a.role, "patient.read"); return { people: (await findPeople(a, String(name).slice(0, 60))).slice(0, 6) }; }); }
export async function confirmBookingAction(input: unknown) {
  return runAction<{ id: string; date: string }>(async (a) => {
    const r = await confirmBooking(a, input);
    await logAiUse(a, "command-bar", "accepted", "fallback", r.id);
    revalidatePath("/schedule");
    return { id: r.id, date: r.date };
  });
}

export async function resolveCommandAction(text: string) { return runAction<{ resolved: Resolved }>(async (a) => ({ resolved: await resolveCommand(a, text) })); }
