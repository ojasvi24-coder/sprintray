"use server";
import { redirect } from "next/navigation";
import { zonedToUtc } from "@/domain/time";
import { runAction } from "@/server/action";
import { BookingConflict, bookAppointment } from "@/server/booking";
import { getTimeZone } from "@/server/practice";

/** The conflict carries the next free time so the form can offer it in one click. */
export type FormState = { error: string | null; nextTime?: { time: string; label: string } };

export async function bookAction(_p: FormState, f: FormData): Promise<FormState> {
  const g = (k: string) => String(f.get(k) ?? "");
  const date = g("date"), time = g("overrideTime") || g("time");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return { error: "Choose a date and a time." };
  const tz = await getTimeZone();
  const minutes = Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  const r = await runAction(async (a) => {
    try { await bookAppointment(a, { patientId: g("patientId"), providerId: g("providerId"), operatoryId: g("operatoryId"), startsAt: zonedToUtc(date, minutes, tz).toISOString(), minutes: Number(g("minutes")), kind: g("kind"), treatmentItemId: g("treatmentItemId") || undefined }); return {}; }
    catch (e) { if (e instanceof BookingConflict) return { conflict: { message: e.message, next: e.next } }; throw e; }
  });
  if (!r.ok) return { error: r.error };
  if ("conflict" in r && r.conflict) { const c = r.conflict as { message: string; next: { time: string; label: string } | null }; return { error: c.message, nextTime: c.next ?? undefined }; }
  redirect(`/schedule?day=${date}`); // back to the day that was booked, not to today
}
