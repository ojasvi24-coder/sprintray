"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { addMedicalAction } from "@/app/(app)/patients/[id]/actions";
import { useAction } from "./useAction";

/** One question per allergy a note mentions that is not on the list yet. One click adds it. */
export function AllergyPrompt({ patientId, labels, canEdit }: { patientId: string; labels: string[]; canEdit: boolean }) {
  const router = useRouter();
  const { pending, error, run } = useAction();
  const [done, setDone] = useState<string[]>([]);
  const open = labels.filter((l) => !done.includes(l));
  if (open.length === 0) return null;
  return (
    <div role="status" className="mt-2 space-y-1.5" data-testid="allergy-prompt">
      {open.map((l) => (
        <div key={l} className="flex flex-wrap items-center gap-2 rounded-sm border border-danger bg-danger/10 px-3 py-2 text-sm">
          <span aria-hidden className="font-bold text-danger">!</span>
          <span className="font-medium">{canEdit ? `Add ${l.toLowerCase()} to the allergy list?` : `A note mentions a ${l.toLowerCase()} allergy. A clinician needs to confirm it.`}</span>
          {canEdit && <button disabled={pending} onClick={() => run(async () => { const r = await addMedicalAction({ patientId, kind: "allergy", label: l }); if (r.ok) { setDone((d) => [...d, l]); router.refresh(); } return r; })} className="min-h-11 rounded-sm bg-primary px-4 font-medium text-white disabled:opacity-50">Add {l.toLowerCase()}</button>}
        </div>
      ))}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </div>
  );
}
