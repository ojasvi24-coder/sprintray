"use server";
import { redirect } from "next/navigation";
import { runAction } from "@/server/action";
import { createPatient } from "@/server/patients";

export type FormState = { error: string | null };

export async function createPatientAction(_p: FormState, f: FormData): Promise<FormState> {
  const g = (k: string) => String(f.get(k) ?? "");
  const r = await runAction((a) => createPatient(a, { firstName: g("firstName"), lastName: g("lastName"), birthDate: g("birthDate"), sex: g("sex"), city: g("city") || undefined, state: g("state") || undefined, phone: g("phone") || undefined, email: g("email") || undefined, address1: g("address1") || undefined, guardianName: g("guardianName") || undefined, guardianPhone: g("guardianPhone") || undefined }));
  if (!r.ok) return { error: r.error };
  redirect(`/patients/${r.id}`);
}
