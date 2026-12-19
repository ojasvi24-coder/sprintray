"use server";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { runAction } from "@/server/action";
import { changeRole, invite, revokeInvitation, setActive } from "@/modules/org/team";

export type InviteState = { error: string | null; link: string | null };

export async function inviteAction(_prev: InviteState, formData: FormData): Promise<InviteState> {
  const h = await headers();
  const proto = h.get("x-forwarded-proto") ?? (process.env.NODE_ENV === "production" ? "https" : "http");
  const origin = `${proto}://${h.get("x-forwarded-host") ?? h.get("host") ?? "localhost"}`;
  const r = await runAction((actor) => invite(actor, { email: formData.get("email"), role: formData.get("role") }, origin));
  if (!r.ok) return { error: r.error, link: null };
  revalidatePath("/admin/team");
  return { error: null, link: r.link };
}

export async function revokeAction(formData: FormData) {
  await runAction((a) => revokeInvitation(a, String(formData.get("id"))));
  revalidatePath("/admin/team");
}
export async function roleAction(formData: FormData) {
  const role = z.enum(["DENTIST", "HYGIENIST", "FRONT_DESK", "LAB_TECH", "ADMIN"]).parse(formData.get("role"));
  await runAction((a) => changeRole(a, String(formData.get("id")), role));
  revalidatePath("/admin/team");
}
export async function activeAction(formData: FormData) {
  await runAction((a) => setActive(a, String(formData.get("id")), formData.get("active") === "true"));
  revalidatePath("/admin/team");
}
