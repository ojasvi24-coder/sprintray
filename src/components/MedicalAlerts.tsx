"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { addMedicalAction, removeMedicalAction } from "@/app/(app)/patients/[id]/actions";
import { AllergyPrompt } from "./AllergyPrompt";
import { useAction } from "./useAction";

interface Item { id: string; kind: string; label: string }
const SINGULAR: Record<string, string> = { allergy: "allergy", condition: "condition", medication: "medication" };
const GROUPS = [
  { kind: "allergy", title: "Allergies", chip: "border-danger bg-danger/10 text-danger", none: "No known allergies recorded" },
  { kind: "condition", title: "Conditions", chip: "border-warn bg-warn/10 text-warn", none: "None recorded" },
  { kind: "medication", title: "Medications", chip: "border-line bg-overlay text-muted", none: "None recorded" },
] as const;

/** Short chips per kind instead of one long red paragraph. Editing is offered only to roles that may write the chart. */
export function MedicalAlerts({ patientId, items, canEdit, mentioned = [] }: { patientId: string; items: Item[]; canEdit: boolean; mentioned?: string[] }) {
  const router = useRouter();
  const { pending, error, run } = useAction();
  const [adding, setAdding] = useState<string | null>(null);
  return (
    <section aria-label="Medical alerts" className="mt-3 rounded-md border border-line bg-surface px-3 py-2 text-sm">
      <div className="grid gap-2 md:grid-cols-3">
        {GROUPS.map((g) => {
          const list = items.filter((i) => i.kind === g.kind);
          return (
            <div key={g.kind}>
              <h2 className="text-xs font-medium uppercase tracking-wide text-muted">{g.title}</h2>
              <ul className="mt-1 flex flex-wrap gap-1.5">
                {list.length === 0 && !(g.kind === "allergy" && mentioned.length > 0) && <li className="text-muted">{g.none}</li>}
                {list.length === 0 && g.kind === "allergy" && mentioned.length > 0 && <li className="font-medium text-danger">Not confirmed: a note mentions {mentioned.join(", ").toLowerCase()}</li>}
                {list.map((i) => (
                  <li key={i.id} className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${g.chip}`}>
                    {i.label}
                    {canEdit && <button aria-label={`Remove ${i.label}`} disabled={pending} onClick={() => run(async () => { const r = await removeMedicalAction(patientId, i.id); if (r.ok) router.refresh(); return r; })} className="-mr-1 px-1 opacity-70 hover:opacity-100">×</button>}
                  </li>
                ))}
              </ul>
              {g.kind === "allergy" && <AllergyPrompt patientId={patientId} labels={mentioned} canEdit={canEdit} />}
              {canEdit && (adding === g.kind ? (
                <form className="mt-1.5 flex gap-1.5" action={(d) => run(async () => { const r = await addMedicalAction({ patientId, kind: g.kind, label: String(d.get("label") ?? "") }); if (r.ok) { setAdding(null); router.refresh(); } return r; })}>
                  <input name="label" autoFocus required maxLength={80} aria-label={`New ${SINGULAR[g.kind]}`} className="min-h-11 w-full rounded-sm border border-line bg-raised px-2" />
                  <button className="min-h-11 px-3 rounded-sm border border-line">Add</button>
                </form>
              ) : (
                <button onClick={() => setAdding(g.kind)} className="mt-1 min-h-11 text-xs text-link underline">Add {SINGULAR[g.kind]}</button>
              ))}
            </div>
          );
        })}
      </div>
      {error && <p role="alert" className="mt-1 text-danger">{error}</p>}
    </section>
  );
}
