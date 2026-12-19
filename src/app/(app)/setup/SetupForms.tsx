"use client";
import { useActionState } from "react";
import { btnPrimary, btnSecondary } from "@/components/ui";
import { addChairAction, addProviderAction, finishAction, type SetupState } from "./actions";

const field = "block min-h-11 rounded-sm border border-line bg-raised px-3";
const none: SetupState = { error: null };

export function AddChair() {
  const [s, action, pending] = useActionState(addChairAction, none);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <label className="text-sm">Chair or room name<input name="name" required maxLength={60} placeholder="Operatory 1" className={`${field} w-56`} /></label>
      <button disabled={pending} className={btnSecondary}>Add chair</button>
      {s.error && <p role="alert" className="w-full text-sm text-danger">{s.error}</p>}
    </form>
  );
}
export function AddProvider() {
  const [s, action, pending] = useActionState(addProviderAction, none);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <label className="text-sm">Name<input name="name" required maxLength={60} placeholder="Dr. Jane Smith" className={`${field} w-56`} /></label>
      <label className="text-sm">Type<select name="kind" defaultValue="dentist" className={field}><option value="dentist">Dentist</option><option value="hygienist">Hygienist</option></select></label>
      <button disabled={pending} className={btnSecondary}>Add provider</button>
      {s.error && <p role="alert" className="w-full text-sm text-danger">{s.error}</p>}
    </form>
  );
}
export function Finish({ ready }: { ready: boolean }) {
  const [s, action, pending] = useActionState(finishAction, none);
  return (
    <form action={action}>
      <button disabled={pending || !ready} className={btnPrimary}>Finish setup</button>
      {!ready && <p className="mt-2 text-sm text-muted">Add at least one chair and one provider to finish.</p>}
      {s.error && <p role="alert" className="mt-2 text-sm text-danger">{s.error}</p>}
    </form>
  );
}
