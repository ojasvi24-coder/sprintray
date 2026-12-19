"use client";
import { useState } from "react";
import { savePerioAction } from "@/app/(app)/patients/[id]/actions";
import { DEEP_MM, MAX_DEPTH, SITES, formatDepths, parseDepths, perioSummary } from "@/domain/perio";
import { LOWER, UPPER, showTooth, type Numbering } from "@/domain/teeth";
import { btnPrimary } from "./ui";
import { useAction } from "./useAction";

type Cell = { depths: (number | null)[]; bleeding: number };
const blank = (): Cell => ({ depths: SITES.map(() => null), bleeding: 0 });

/** Six probing depths per tooth and a bleeding count. Numbers 5 mm and up are marked. A charting aid, not a diagnosis. */
export function PerioChart({ patientId, saved, canWrite, numbering = "universal" }: { patientId: string; saved: { tooth: string; depths: string; bleeding: number }[]; canWrite: boolean; numbering?: Numbering }) {
  const { pending, error, run } = useAction();
  const [done, setDone] = useState(false);
  const [cells, setCells] = useState<Record<string, Cell>>(() => Object.fromEntries(saved.map((s) => [s.tooth, { depths: parseDepths(s.depths), bleeding: s.bleeding }])));
  const get = (t: string) => cells[t] ?? blank();
  const set = (t: string, fn: (c: Cell) => Cell) => { setDone(false); setCells((all) => ({ ...all, [t]: fn(all[t] ?? blank()) })); };
  const sum = perioSummary(Object.values(cells).map((c) => ({ depths: formatDepths(c.depths), bleeding: c.bleeding })));
  const num = "min-h-9 w-9 rounded-sm border border-line bg-raised text-center tabular-nums";
  return (
    <details className="mt-5 rounded-md border border-line bg-surface">
      <summary className="min-h-11 cursor-pointer px-4 py-2 font-medium">Periodontal chart <span className="text-sm font-normal text-muted">· {sum.teeth ? `${sum.deep} site${sum.deep === 1 ? "" : "s"} at ${DEEP_MM} mm or more, bleeding ${sum.bleedingPct}%` : "not charted yet"}</span></summary>
      <div className="p-4 pt-0">
        <p className="text-sm text-muted">Probing depth in mm at six sites per tooth ({SITES.join(", ")}). Depths of {DEEP_MM} mm or more are marked. Leave a tooth blank to skip it.</p>
        {[UPPER, LOWER].map((row, ri) => (
          <div key={ri} className="mt-3 overflow-x-auto">
            <table className="text-xs">
              <caption className="sr-only">{ri === 0 ? "Upper" : "Lower"} teeth probing depths</caption>
              <thead><tr><th scope="col" className="pr-2 text-left font-normal text-muted">Tooth</th>{SITES.map((s) => <th key={s} scope="col" className="px-0.5 font-normal text-muted">{s}</th>)}<th scope="col" className="pl-2 font-normal text-muted">Bled</th></tr></thead>
              <tbody>
                {row.map((t) => {
                  const c = get(t);
                  return (
                    <tr key={t}>
                      <th scope="row" className="pr-2 text-left font-medium">{showTooth(t, numbering)}</th>
                      {SITES.map((s, i) => (
                        <td key={s} className="p-0.5">
                          <input aria-label={`Tooth ${showTooth(t, numbering)} ${s} depth in mm`} inputMode="numeric" disabled={!canWrite} value={c.depths[i] ?? ""} maxLength={2}
                            onChange={(e) => { const v = e.target.value.trim(); const n = v === "" ? null : Number(v); if (n !== null && !(Number.isInteger(n) && n >= 0 && n <= MAX_DEPTH)) return; set(t, (x) => ({ ...x, depths: x.depths.map((d, j) => (j === i ? n : d)) })); }}
                            className={`${num} ${(c.depths[i] ?? 0) >= DEEP_MM ? "border-danger bg-danger/10 font-semibold text-danger" : ""}`} />
                        </td>
                      ))}
                      <td className="pl-2"><input aria-label={`Tooth ${showTooth(t, numbering)} bleeding sites`} inputMode="numeric" disabled={!canWrite} value={c.bleeding || ""} maxLength={1} onChange={(e) => { const n = Number(e.target.value || 0); if (Number.isInteger(n) && n >= 0 && n <= 6) set(t, (x) => ({ ...x, bleeding: n })); }} className={num} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ))}
        {canWrite && (
          <div className="mt-3 flex items-center gap-3">
            <button className={btnPrimary} disabled={pending} onClick={() => run(async () => { setDone(false); const r = await savePerioAction({ patientId, teeth: Object.entries(cells).map(([tooth, c]) => ({ tooth, depths: c.depths, bleeding: c.bleeding })) }); if (r.ok) setDone(true); return r; })}>{pending ? "Saving" : "Save perio chart"}</button>
            {done && !error && <p role="status" className="text-sm text-done">Saved.</p>}
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          </div>
        )}
      </div>
    </details>
  );
}
