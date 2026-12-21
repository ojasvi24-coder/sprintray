"use client";
import { useEffect, useState } from "react";
import { AiDraftBadge } from "./AiLabel";

interface Step { key: string; label: string; minutes: number }
/** Real minutes are squeezed so one simulated minute takes this many seconds on screen. */
const SECONDS_PER_MIN = 1.5;

/**
 * Print, wash and cure as a live animation with a countdown. It is a simulation of the time the case would take,
 * started when the page opens at the case's current stage. Nothing here talks to a printer.
 */
export function PrintTheater({ steps, state, etaLabel, basis, lateDays = 0 }: { steps: Step[]; state: string; etaLabel: string; basis: string[]; lateDays?: number }) {
  const startIdx = Math.max(0, steps.findIndex((s) => s.key === state));
  const active = steps.some((s) => s.key === state);
  const [t0] = useState(() => Date.now());
  const [now, setNow] = useState(t0);
  useEffect(() => { if (!active) return; const h = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(h); }, [active]);
  const elapsedSimMin = ((now - t0) / 1000) / SECONDS_PER_MIN;
  const rows = steps.map((s, i) => {
    const before = steps.slice(startIdx, i).reduce((a, x) => a + x.minutes, 0);
    const done = !active ? false : i < startIdx ? true : Math.min(1, Math.max(0, (elapsedSimMin - before) / s.minutes));
    const frac = done === true ? 1 : done === false ? 0 : done;
    return { ...s, frac, running: active && i >= startIdx && frac > 0 && frac < 1 };
  });
  const total = steps.slice(startIdx).reduce((a, x) => a + x.minutes, 0);
  const left = Math.max(0, Math.ceil(total - elapsedSimMin));
  return (
    <section aria-label="Print progress" className="mt-4 rounded-md border border-line bg-surface p-4 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-medium">{active ? "Live run" : "Predicted ready time"}</h2><AiDraftBadge kind="estimate" /></div>
      <p className="mt-1 text-sm">Ready about <strong>{etaLabel}</strong>.{lateDays > 0 && <span className="text-danger"> The due date passed {lateDays} {lateDays === 1 ? "day" : "days"} ago, so this is late.</span>}</p>
      {active ? (
        <>
          <ol className="mt-3 grid gap-3 sm:grid-cols-3">
            {rows.map((r) => (
              <li key={r.key}>
                <div className="flex justify-between text-sm"><span className={r.running ? "font-medium" : "text-muted"}>{r.label}</span><span className="text-muted">{r.minutes} min</span></div>
                <div role="progressbar" aria-label={`${r.label} progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(r.frac * 100)} className="mt-1 h-2 overflow-hidden rounded-full bg-overlay">
                  <div className="h-full rounded-full bg-progress transition-[width] duration-200" style={{ width: `${r.frac * 100}%` }} />
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-sm" aria-live="off">About <strong className="tabular-nums">{left}</strong> {left === 1 ? "minute" : "minutes"} left in this run. <span className="text-muted">Shown {Math.round(60 / SECONDS_PER_MIN)} times faster than real time.</span></p>
        </>
      ) : null}
      <details className="mt-2 text-sm"><summary className="cursor-pointer text-muted">How this was estimated</summary><ul className="mt-1 list-disc pl-5 text-muted">{basis.map((b) => <li key={b}>{b}</li>)}</ul></details>
      <p className="mt-2 text-xs text-muted">A sum of assumed times per step, not printer data. Demo data only.</p>
    </section>
  );
}
