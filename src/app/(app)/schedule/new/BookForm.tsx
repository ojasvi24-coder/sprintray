"use client";
import { useActionState, useRef, useState } from "react";
import { btnPrimary, btnSecondary } from "@/components/ui";
import { kindForCode, needsHygienist, VISIT_TYPES, visitMinutes } from "@/domain/visits";
import { bookAction, type FormState } from "./actions";

const LENGTHS = [15, 30, 45, 60, 90, 120, 180];
interface Item { id: string; label: string; code: string; minutes: number }
interface Provider { id: string; name: string; kind: string }

/** Every field is controlled, so a conflict or a validation error never clears what was typed. */
export function BookForm({ patientId, items, providers, operatories, myProviderId, initialDate }: { patientId: string; items: Item[]; providers: Provider[]; operatories: { id: string; name: string }[]; myProviderId: string | null; initialDate: string }) {
  const [s, action, pending] = useActionState<FormState, FormData>(bookAction, { error: null });
  const form = useRef<HTMLFormElement>(null);
  const pickProvider = (kind: string) => {
    const wantHyg = needsHygienist(kind);
    if (!wantHyg && myProviderId && providers.some((p) => p.id === myProviderId && p.kind === "dentist")) return myProviderId;
    return (providers.find((p) => p.kind === (wantHyg ? "hygienist" : "dentist")) ?? providers[0]).id;
  };
  const [kind, setKind] = useState(VISIT_TYPES[0].kind);
  const [minutes, setMinutes] = useState(visitMinutes(VISIT_TYPES[0].kind));
  const [itemId, setItemId] = useState("");
  const [date, setDate] = useState(initialDate);
  const [time, setTime] = useState("");
  const [providerId, setProviderId] = useState(() => pickProvider(VISIT_TYPES[0].kind));
  const [providerTouched, setProviderTouched] = useState(false);
  const [operatoryId, setOperatoryId] = useState(operatories[0]?.id ?? "");
  const field = "mt-1 block w-full min-h-11 rounded-sm border border-line bg-raised px-3";
  const changeKind = (k: string) => { setKind(k); setMinutes(visitMinutes(k)); if (!providerTouched) setProviderId(pickProvider(k)); };
  const pickItem = (id: string) => {
    setItemId(id);
    const it = items.find((i) => i.id === id);
    if (it) { const k = kindForCode(it.code); changeKind(k); setMinutes(it.minutes); }
  };
  const lengths = LENGTHS.includes(minutes) ? LENGTHS : [...LENGTHS, minutes].sort((a, b) => a - b);
  return (
    <form ref={form} action={action} className="space-y-3 max-w-md">
      <input type="hidden" name="patientId" value={patientId} />
      {items.length > 0 && (
        <label className="block text-sm">Treatment plan item (optional)
          <select name="treatmentItemId" value={itemId} onChange={(e) => pickItem(e.target.value)} className={field}>
            <option value="">Not linked to the plan</option>
            {items.map((i) => <option key={i.id} value={i.id}>{i.label}</option>)}
          </select>
        </label>
      )}
      <label className="block text-sm">Visit type<select name="kind" value={kind} onChange={(e) => changeKind(e.target.value)} className={field}>{VISIT_TYPES.map((v) => <option key={v.kind}>{v.kind}</option>)}</select></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm">Date<input name="date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={field} /></label>
        <label className="block text-sm">Start time<input name="time" type="time" required step={900} value={time} onChange={(e) => setTime(e.target.value)} className={field} /></label>
      </div>
      <label className="block text-sm">Length<select name="minutes" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} className={field}>{lengths.map((m) => <option key={m} value={m}>{m} minutes</option>)}</select></label>
      <label className="block text-sm">Provider<select name="providerId" required value={providerId} onChange={(e) => { setProviderId(e.target.value); setProviderTouched(true); }} className={field}>{providers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label className="block text-sm">Chair<select name="operatoryId" required value={operatoryId} onChange={(e) => setOperatoryId(e.target.value)} className={field}>{operatories.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
      {s.error && (
        <div role="alert" className="rounded-sm border border-danger px-3 py-2 text-sm">
          <p className="text-danger">{s.error}</p>
          {s.nextTime && <button type="submit" name="overrideTime" value={s.nextTime.time} disabled={pending} className={`${btnSecondary} mt-2`} onClick={() => setTime(s.nextTime!.time)}>Book {s.nextTime.label} instead</button>}
        </div>
      )}
      <button disabled={pending} className={btnPrimary}>{pending ? "Booking..." : "Book visit"}</button>
    </form>
  );
}
