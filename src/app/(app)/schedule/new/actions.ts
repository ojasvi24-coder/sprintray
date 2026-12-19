"use server";
import { redirect } from "next/navigation";
import { zonedToUtc } from "@/domain/time";
import { runAction } from "@/server/action";
import { bookAppointment } from "@/server/booking";
import { getTimeZone } from "@/server/practice";

export type FormState = { error: string | null };

export async function bookAction(_p: FormState, f: FormData): Promise<FormState> {
  const g = (k: string) => String(f.get(k) ?? "");
  const date = g("date"), time = g("time");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return { error: "Choose a date and a time." };
  const tz = await getTimeZone();
  const minutes = Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  const r = await runAction((a) => bookAppointment(a, { patientId: g("patientId"), providerId: g("providerId"), operatoryId: g("operatoryId"), startsAt: zonedToUtc(date, minutes, tz).toISOString(), minutes: Number(g("minutes")), kind: g("kind"), treatmentItemId: g("treatmentItemId") || undefined }));
  if (!r.ok) return { error: r.error };
  redirect(`/schedule?day=${date}`); // back to the day that was booked, not to today
}
