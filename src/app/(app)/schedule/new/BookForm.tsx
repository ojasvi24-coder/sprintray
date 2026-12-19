"use client";
import { useActionState } from "react";
import { btnPrimary } from "@/components/ui";
import { bookAction, type FormState } from "./actions";

export const KINDS = ["Exam and cleaning", "Hygiene visit", "Filling", "Crown prep", "Same-day crown", "Night guard delivery", "Retainer fitting", "Emergency exam", "Consultation"];

export function BookForm({ patientId, providers, operatories }: { patientId: string; providers: { id: string; name: string }[]; operatories: { id: string; name: string }[] }) {
  const [s, action, pending] = useActionState<FormState, FormData>(bookAction, { error: null });
  const field = "mt-1 block w-full min-h-11 rounded-sm border border-line bg-raised px-3";
  return (
    <form action={action} className="space-y-3 max-w-md">
      <input type="hidden" name="patientId" value={patientId} />
      <label className="block text-sm">Visit type<select name="kind" className={field}>{KINDS.map((k) => <option key={k}>{k}</option>)}</select></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm">Date<input name="date" type="date" required className={field} /></label>
        <label className="block text-sm">Start time<input name="time" type="time" required step={900} className={field} /></label>
      </div>
      <label className="block text-sm">Length<select name="minutes" defaultValue="60" className={field}>{[15, 30, 45, 60, 90, 120, 180].map((m) => <option key={m} value={m}>{m} minutes</option>)}</select></label>
      <label className="block text-sm">Provider<select name="providerId" required className={field}>{providers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label className="block text-sm">Chair<select name="operatoryId" required className={field}>{operatories.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
      {s.error && <p role="alert" className="text-sm text-danger">{s.error}</p>}
      <button disabled={pending} className={btnPrimary}>{pending ? "Booking..." : "Book visit"}</button>
    </form>
  );
}
