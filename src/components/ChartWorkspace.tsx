"use client";
import Link from "next/link";
import { btnPrimary } from "./ui";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { writeNumbering } from "@/lib/numbering";
import { UPPER, LOWER, SURFACES, conditionTone, showTooth, toothName, toothKind, CONDITION_CHOICES, type ConditionTone, type Numbering } from "@/domain/teeth";
import { PROCEDURES, type Estimate } from "@/domain/procedures";
import { usd, usdShort } from "@/domain/money";
import { ToothShape } from "./ToothShape";
import dynamic from "next/dynamic";
const RadiographViewer = dynamic(() => import("@/modules/clinical/RadiographViewer").then((m) => m.RadiographViewer), { ssr: false, loading: () => <div className="skeleton h-48" aria-hidden /> });
import { acceptAction, declineAction, phaseAction, reconsiderAction, addConditionAction, planAction, removeConditionAction, removePlanAction } from "@/app/(app)/patients/[id]/actions";

interface Cond { id: string; tooth: string; condition: string; surfaces?: string | null; note?: string | null }
interface PlanItem { id: string; phase?: number; tooth: string | null; procedureCode: string; label: string; status: string; feeCents: number; insuranceCents?: number; estimate: Estimate | null }
interface CaseRow { id: string; indication: string; state: string }
interface Props {
  initialTooth?: string; backTo?: string;
  patientId: string; conditions: Cond[]; plan: PlanItem[]; cases: CaseRow[]; canWrite: boolean; showMoney: boolean;
  numbering: Numbering; pano: string | null; photos?: string[]; gaps?: string[]; history: string[]; policy: { carrier: string; annualMax: number; usedYtd: number } | null;
}

/** Shape plus colour, so the chart never relies on colour alone. */
const MARK: Record<ConditionTone, string> = { error: "\u25C6", info: "\u25A0", ok: "\u2713", warn: "\u25B2", muted: "" };
const TONE: Record<ConditionTone, string> = { ok: "border-done text-done", warn: "border-warn text-warn", error: "border-danger text-danger", info: "border-progress text-progress", muted: "border-line text-muted" };

export function ChartWorkspace(p: Props) {
  const router = useRouter();
  const [sel, setSel] = useState<string | null>(p.initialTooth ?? null);
  const [toast, setToast] = useState<{ msg: string; undo?: () => Promise<unknown> } | null>(null);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 5000); return () => clearTimeout(t); }, [toast]);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [code, setCode] = useState("SR-401");
  const mode = p.numbering;
  const [surf, setSurf] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const n = (t: string) => showTooth(t, mode);

  const byTooth = new Map<string, Cond[]>();
  for (const c of p.conditions) byTooth.set(c.tooth, [...(byTooth.get(c.tooth) ?? []), c]);
  const plannedTeeth = new Set(p.plan.filter((i) => i.tooth && i.status !== "completed").map((i) => i.tooth!));

  const act = (fn: () => Promise<{ ok: boolean; error?: string }>, msg: string, undo?: (r: never) => Promise<unknown>) =>
    start(async () => {
      setErr(null);
      const r = await fn();
      if (!r.ok) { setErr(r.error ?? "Something went wrong."); return; }
      setToast({ msg, undo: undo ? async () => { await undo(r as never); router.refresh(); setToast(null); } : undefined });
      router.refresh();
    });

  const proposed = p.plan.filter((i) => i.status === "proposed");
  const paidSoFar = p.plan.filter((i) => i.status === "completed").reduce((a, i) => a + (i.insuranceCents ?? 0), 0);
  const totals = p.plan.filter((i) => i.status !== "completed" && i.status !== "declined").reduce((a, i) => ({ fee: a.fee + i.feeCents, ins: a.ins + (i.estimate?.insuranceCents ?? 0), pt: a.pt + (i.estimate?.patientCents ?? i.feeCents) }), { fee: 0, ins: 0, pt: 0 });
  const selConds = sel ? byTooth.get(sel) ?? [] : [];
  const selCode = PROCEDURES.find((c) => c.code === code)!;
  const needsTooth = selCode.tooth === "tooth";

  const Tooth = ({ t }: { t: string }) => {
    const cs = byTooth.get(t) ?? [];
    const tone: ConditionTone = cs.length ? conditionTone(cs[0].condition) : "muted";
    const missing = cs.some((c) => c.condition.toLowerCase().includes("missing"));
    return (
      <button
        onClick={() => setSel(t)} aria-pressed={sel === t} aria-label={`Tooth ${n(t)}, ${toothName(t)}${cs.length ? ": " + cs.map((c) => c.condition).join(", ") : ""}${plannedTeeth.has(t) ? ", treatment planned" : ""}`}
        className={`relative min-h-16 min-w-0 w-full rounded-sm border-2 text-xs flex flex-col items-center justify-end gap-0.5 pb-1 hover:-translate-y-0.5 transition-colors duration-150 ${sel === t ? "bg-overlay border-link" : `bg-raised ${cs.length ? TONE[tone] : "border-line text-muted"}`} ${missing ? "border-dashed !bg-surface !text-muted" : ""}`}
      >
        {plannedTeeth.has(t) && <span aria-hidden className="absolute top-1 size-2 rounded-full bg-warn" />}
        {cs.length > 0 && MARK[tone] && <span aria-hidden className="absolute left-1 top-0.5 text-[10px] leading-none">{MARK[tone]}</span>}
        <ToothShape kind={toothKind(t)} upper={t[0] === "1" || t[0] === "2"} missing={missing} />
        <span className="font-medium">{n(t)}</span>
      </button>
    );
  };

  return (
    <div className="mt-5 grid grid-cols-1 gap-5">
      {p.backTo && (
        <p role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-primary bg-surface p-3 text-sm">
          <span>{p.initialTooth && (byTooth.get(p.initialTooth)?.length ?? 0) > 0 ? `Finding saved for tooth ${showTooth(p.initialTooth, p.numbering)}. You can go back to the claim.` : `Charting tooth ${p.initialTooth ? showTooth(p.initialTooth, p.numbering) : ""} for a claim. Record the finding below.`}</span>
          <Link href={p.backTo} className={`${btnPrimary} no-underline`}>Back to claim</Link>
        </p>
      )}
      <section aria-label="Odontogram" className="-mx-4 rounded-none border-y border-line bg-surface p-3 sm:mx-0 sm:rounded-md sm:border sm:p-4">
        <div className="flex flex-col gap-3">
          <h2 className="font-medium">Chart <span className="text-muted font-normal text-sm">· {mode === "universal" ? "Universal" : "FDI"} numbering · tap a tooth</span></h2>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <div role="group" aria-label="Tooth numbering" className="flex rounded-sm border border-line text-xs">
              {(["universal", "fdi"] as const).map((m) => <button key={m} type="button" aria-pressed={mode === m} onClick={() => { writeNumbering(m); router.refresh(); }} className={`min-h-9 px-3 ${mode === m ? "bg-overlay font-medium" : "text-muted"}`}>{m === "universal" ? "Universal" : "FDI"}</button>)}
            </div>
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-label="Legend">
              <li><span aria-hidden className="text-danger">{MARK.error}</span> Caries or fracture</li><li><span aria-hidden className="text-progress">{MARK.info}</span> Crown or implant</li><li><span aria-hidden className="text-done">{MARK.ok}</span> Restored</li><li><span aria-hidden className="text-warn">●</span> Planned</li>
            </ul>
          </div>
        </div>
        <div className="mt-3 grid gap-3" data-testid="odontogram">
          {([["Upper arch", UPPER], ["Lower arch", LOWER]] as const).map(([label, row]) => (
            <div key={label} role="group" aria-label={label}>
              <p className="mb-1 text-xs uppercase tracking-wider text-muted">{label} <span className="normal-case tracking-normal">· patient right to left</span></p>
              <div className="grid grid-cols-1 gap-0.5 sm:grid-cols-2 sm:gap-3">
                {[row.slice(0, 8), row.slice(8)].map((half, hi) => (
                  <div key={hi} className="grid grid-cols-8 gap-0.5 sm:gap-1">{half.map((t) => <Tooth key={t} t={t} />)}</div>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div aria-live="polite" className="mt-4 rounded-sm bg-raised p-3 min-h-28">
          {!sel && <p className="text-muted">Select a tooth to record a finding or plan treatment.</p>}
          {sel && (
            <div>
              <p className="font-medium">Tooth {n(sel)} <span className="text-muted font-normal">· {toothName(sel)}</span></p>
              <ul className="mt-1 text-sm">
                {selConds.length === 0 && <li className="text-muted">No findings recorded.</li>}
                {selConds.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-2 min-h-9">
                    <span>{c.condition}{c.surfaces ? <span className="text-muted"> · {c.surfaces}</span> : null}{c.note ? <span className="block text-xs text-muted">{c.note}</span> : null}</span>
                    {p.canWrite && <button className="text-link underline text-sm min-h-9 px-2" onClick={() => act(() => removeConditionAction(c.id), `Removed "${c.condition}" from ${n(sel)}`, async () => addConditionAction(p.patientId, sel, c.condition, { surfaces: c.surfaces ?? undefined, note: c.note ?? undefined }))}>Remove</button>}
                  </li>
                ))}
              </ul>
              {p.canWrite ? (
                <>
                  <fieldset className="mt-2 flex flex-wrap items-center gap-3">
                    <legend className="text-xs text-muted">Surfaces (optional)</legend>
                    {SURFACES.map((x) => (
                      <label key={x} className="flex min-h-9 items-center gap-1 text-sm"><input type="checkbox" checked={surf.includes(x)} onChange={(e) => setSurf((v) => (e.target.checked ? [...v, x] : v.filter((y) => y !== x)))} />{x}</label>
                    ))}
                  </fieldset>
                  <label className="mt-1 block text-sm">Note on the finding (optional)<input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} className="mt-1 block w-full min-h-11 rounded-sm border border-line bg-raised px-3" /></label>
                  <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Record finding">
                    {CONDITION_CHOICES.map((c) => (
                      <button key={c} disabled={pending} onClick={() => act(async () => { const r = await addConditionAction(p.patientId, sel, c, { surfaces: surf.join(""), note }); if (r.ok) { setSurf([]); setNote(""); } return r; }, `Recorded ${c} on ${n(sel)}`, async (r: { id: string }) => removeConditionAction(r.id))}
                        className="min-h-11 px-3 rounded-sm bg-overlay text-sm transition-colors duration-150 hover:bg-line disabled:opacity-50">{c}</button>
                    ))}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2 items-center">
                    <label className="sr-only" htmlFor="code">Procedure</label>
                    <select id="code" value={code} onChange={(e) => setCode(e.target.value)} className="min-h-11 rounded-sm border border-line bg-raised px-2 text-sm">
                      {PROCEDURES.map((c) => <option key={c.code} value={c.code}>{c.code} {c.label}</option>)}
                    </select>
                    <button disabled={pending} onClick={() => act(() => planAction(p.patientId, needsTooth ? sel : null, code), `Added ${code} to the plan`, async (r: { id: string }) => removePlanAction(r.id))}
                      className="min-h-11 px-4 rounded-sm bg-primary text-white text-sm font-medium transition-opacity duration-150 hover:opacity-90 disabled:opacity-50">Plan {selCode.label.toLowerCase()}{needsTooth ? ` on ${n(sel)}` : ""}</button>
                  </div>
                </>
              ) : <p className="text-sm text-muted mt-2">Read only for your role.</p>}
            </div>
          )}
        </div>
        {err && <p role="alert" className="mt-3 text-danger text-sm">{err}</p>}
        {p.pano && (
          <div className="mt-5">
            <h2 className="font-medium">Radiograph <span className="text-muted font-normal text-sm">· public sample image, not this patient</span></h2>
            <RadiographViewer src={p.pano} alt="Panoramic radiograph (public sample dataset image)" />
          </div>
        )}
        {!!p.photos?.length && (
          <div className="mt-5" data-testid="intraoral-photos">
            <h2 className="font-medium">Intraoral photos <span className="text-muted font-normal text-sm">· public sample images, not this patient</span></h2>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- small local webp samples, already optimized */}
              {p.photos.map((src) => <a key={src} href={src} target="_blank" rel="noreferrer"><img src={src} alt="Intraoral photo (public sample dataset image)" className="rounded-md border border-line w-full h-auto" loading="lazy" /></a>)}
            </div>
          </div>
        )}
      </section>

      <aside className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-label="Treatment plan" className="rounded-md border border-line bg-surface p-4 lg:row-span-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-medium">Treatment plan</h2><Link href={`/patients/${p.patientId}/explain`} className="text-sm text-link underline">Explain this plan to the patient</Link></div>
          {p.plan.length === 0 && <p className="text-muted text-sm mt-2">Nothing planned yet. Select a tooth and plan a procedure.</p>}
          <ul className="mt-2 divide-y divide-line">
            {p.plan.map((i) => (
              <li key={i.id} className={`py-3 ${i.status === "declined" ? "opacity-70" : ""}`}>
                <div className="flex justify-between gap-2"><span className={`font-medium ${i.status === "declined" ? "line-through" : ""}`}>{i.procedureCode} {i.label}{i.tooth ? ` · ${n(i.tooth)}` : ""}</span><span className="text-xs uppercase text-muted">{i.status.replace("_", " ")}</span></div>
                {p.canWrite && (i.status === "proposed" || i.status === "accepted") && (
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
                    <label className="flex items-center gap-1 text-muted">Phase
                      <select value={i.phase ?? 1} disabled={pending} onChange={(e) => act(() => phaseAction(i.id, Number(e.target.value)), `Moved to phase ${e.target.value}`)} className="min-h-9 rounded-sm border border-line bg-raised px-1">
                        <option value={1}>1 now</option><option value={2}>2 next</option><option value={3}>3 later</option>
                      </select>
                    </label>
                    {i.status === "proposed" && <button disabled={pending} onClick={() => act(() => acceptAction(i.id), "Accepted. A case was created if this needs lab work.")} className="min-h-9 rounded-sm bg-overlay px-3 hover:bg-line disabled:opacity-50">Accept</button>}
                    {i.status === "proposed" && <button disabled={pending} onClick={() => act(() => declineAction(i.id), "Marked declined by the patient.", async () => reconsiderAction(i.id))} className="min-h-9 rounded-sm bg-overlay px-3 hover:bg-line disabled:opacity-50">Patient declined</button>}
                  </div>
                )}
                {p.canWrite && i.status === "declined" && <button disabled={pending} onClick={() => act(() => reconsiderAction(i.id), "Back on the plan.")} className="mt-1 min-h-9 px-1 text-sm text-link underline">Reconsider</button>}
                {p.showMoney && i.status === "completed" && (
                  <p className="text-sm mt-1 text-muted" data-testid="plan-paid">Fee {usd(i.feeCents)} · insurance paid {usd(i.insuranceCents ?? 0)} · patient share {usd(Math.max(0, i.feeCents - (i.insuranceCents ?? 0)))}</p>
                )}
                {p.showMoney && i.estimate && (
                  <details className="text-sm mt-1">
                    <summary className="cursor-pointer min-h-9 flex items-center text-muted">Fee {usd(i.feeCents)} · plan pays about {usd(i.estimate.insuranceCents)} · patient {usd(i.estimate.patientCents)}</summary>
                    <ul className="mt-1 text-muted list-disc pl-5">{i.estimate.explain.map((l, k) => <li key={k}>{l}</li>)}</ul>
                    <p className="mt-1 text-xs text-muted">Estimate on assumed fees and coverage, not a payer quote.</p>
                  </details>
                )}
              </li>
            ))}
          </ul>
          {p.showMoney && p.plan.length > 0 && (
            <dl className="mt-2 border-t border-line pt-2 text-sm grid grid-cols-[1fr_auto] gap-y-1">
              {paidSoFar > 0 && <><dt className="text-muted">Insurance paid so far</dt><dd>{usd(paidSoFar)}</dd></>}
              <dt className="text-muted">Total fees</dt><dd>{usd(totals.fee)}</dd>
              <dt className="text-muted">Estimated insurance</dt><dd>{usd(totals.ins)}</dd>
              <dt className="font-medium">Estimated patient share</dt><dd className="font-medium">{usd(totals.pt)}</dd>
            </dl>
          )}
          {proposed.length > 0 && p.gaps && p.gaps.length > 0 && (
            <div role="status" className="mt-3 rounded-sm border border-warn px-3 py-2 text-sm"><p className="font-medium text-warn">Records missing before this plan is accepted</p><ul className="mt-1 list-disc pl-5 text-muted">{p.gaps.map((g) => <li key={g}>{g}</li>)}</ul></div>
          )}
          {p.canWrite && proposed.length > 0 && (
            <button disabled={pending} onClick={() => act(async () => { let last: { ok: boolean; error?: string } = { ok: true }; for (const i of proposed) last = await acceptAction(i.id); return last; }, "Plan accepted. Cases created and sent to the lab queue.")}
              className="mt-3 w-full min-h-12 rounded-sm bg-primary text-white font-medium transition-opacity duration-150 hover:opacity-90 disabled:opacity-50">
              Accept plan and send to lab
            </button>
          )}
        </section>

        <section aria-label="Cases" className="rounded-md border border-line bg-surface p-4">
          <h2 className="font-medium">Cases</h2>
          {p.cases.length === 0 && <p className="text-muted text-sm mt-2">No cases yet. Accepting a crown, guide, or appliance in the plan creates one.</p>}
          <ul className="mt-2 divide-y divide-line">
            {p.cases.map((c) => (
              <li key={c.id}><Link href={`/cases/${c.id}`} className="flex justify-between min-h-11 items-center transition-colors duration-150 hover:text-link"><span className="capitalize">{c.indication.replace("_", " ")}</span><span className="text-sm text-progress capitalize">{c.state.replace("_", " ")}</span></Link></li>
            ))}
          </ul>
        </section>

        {(p.history.length > 0 || p.policy) && (
          <section aria-label="Background" className="rounded-md border border-line bg-surface p-4 text-sm">
            {p.history.length > 0 && <><h2 className="font-medium">Medical history</h2><ul className="mt-1 text-muted list-disc pl-5">{p.history.slice(0, 8).map((h, i) => <li key={i}>{h}</li>)}</ul></>}
            {p.policy && <p className="mt-3 text-muted">{p.policy.carrier}. Annual maximum: {usdShort(p.policy.annualMax)}. Used: {usdShort(p.policy.usedYtd)}. Remaining: {usdShort(Math.max(0, p.policy.annualMax - p.policy.usedYtd))}.</p>}
          </section>
        )}
      </aside>

      {toast && (
        <div role="status" className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 rounded-md border border-line bg-overlay px-4 py-2 shadow-2xl">
          <span className="text-sm">{toast.msg}</span>
          {toast.undo && <button onClick={() => toast.undo!()} className="min-h-11 px-3 text-link underline text-sm">Undo</button>}
          <button onClick={() => setToast(null)} aria-label="Dismiss" className="min-h-11 px-2 text-muted">×</button>
        </div>
      )}
    </div>
  );
}
