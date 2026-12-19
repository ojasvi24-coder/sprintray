"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { runAction } from "@/server/action";
import { addOperatory, addProvider, finishSetup, removeSetupItem } from "@/modules/org/setup";

export type SetupState = { error: string | null };

export async function addChairAction(_p: SetupState, f: FormData): Promise<SetupState> {
  const r = await runAction((a) => addOperatory(a, { name: f.get("name") }));
  if (r.ok) revalidatePath("/setup");
  return { error: r.ok ? null : r.error };
}
export async function addProviderAction(_p: SetupState, f: FormData): Promise<SetupState> {
  const r = await runAction((a) => addProvider(a, { name: f.get("name"), kind: f.get("kind") }));
  if (r.ok) revalidatePath("/setup");
  return { error: r.ok ? null : r.error };
}
export async function removeAction(f: FormData) {
  const kind = f.get("kind") === "provider" ? "provider" : "operatory";
  await runAction((a) => removeSetupItem(a, kind, String(f.get("id"))));
  revalidatePath("/setup");
}
export async function finishAction(): Promise<SetupState> {
  const r = await runAction((a) => finishSetup(a));
  if (!r.ok) return { error: r.error };
  redirect("/manager");
}
