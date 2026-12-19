"use client";
import { useActionState, useState } from "react";
import { btnPrimary } from "@/components/ui";
import { kindForCode, VISIT_TYPES, visitMinutes } from "@/domain/visits";
import { bookAction, type FormState } from "./actions";

const LENGTHS = [15, 30, 45, 60, 90, 120, 180];
interface Item { id: string; label: string; code: string; minutes: number }

export function BookForm({ patientId, items, providers, operatories }: { patientId: string; items: Item[]; providers: { id: string; name: string }[]; operatories: { id: string; name: string }[] }) {
  const [s, action, pending] = useActionState<FormState, FormData>(bookAction, { error: null });
  const [kind, setKind] = useState(VISIT_TYPES[0].kind);
  const [minutes, setMinutes] = useState(visitMinutes(VISIT_TYPES[0].kind));
  const [itemId, setItemId] = useState("");
  const field = "mt-1 block w-full min-h-11 rounded-sm border border-line bg-raised px-3";
  // Picking a plan item sets the visit type and the length from the procedure. Both can still be changed.
  const pickItem = (id: string) => {
    setItemId(id);
    const it = items.find((i) => i.id === id);
    if (it) { setKind(kindForCode(it.code)); setMinutes(it.minutes); }
  };
  const pickKind = (k: string) => { setKind(k); setMinutes(visitMinutes(k)); };
  const lengths = LENGTHS.includes(minutes) ? LENGTHS : [...LENGTHS, minutes].sort((a, b) => a - b);
  return (
    <form action={action} className="space-y-3 max-w-md">
      <input type="hidden" name="patientId" value={patientId} />
      {items.length > 0 && (
        <label className="block text-sm">Treatment plan item (optional)
          <select name="treatmentItemId" value={itemId} onChange={(e) => pickItem(e.target.value)} className={field}>
            <option value="">Not linked to the plan</option>
            {items.map((i) => <option key={i.id} value={i.id}>{i.label}</option>)}
          </select>
        </label>
      )}
      <label className="block text-sm">Visit type<select name="kind" value={kind} onChange={(e) => pickKind(e.target.value)} className={field}>{VISIT_TYPES.map((v) => <option key={v.kind}>{v.kind}</option>)}</select></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm">Date<input name="date" type="date" required className={field} /></label>
        <label className="block text-sm">Start time<input name="time" type="time" required step={900} className={field} /></label>
      </div>
      <label className="block text-sm">Length<select name="minutes" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} className={field}>{lengths.map((m) => <option key={m} value={m}>{m} minutes</option>)}</select></label>
      <label className="block text-sm">Provider<select name="providerId" required className={field}>{providers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label className="block text-sm">Chair<select name="operatoryId" required className={field}>{operatories.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
      {s.error && <p role="alert" className="text-sm text-danger">{s.error}</p>}
      <button disabled={pending} className={btnPrimary}>{pending ? "Booking..." : "Book visit"}</button>
    </form>
  );
}
