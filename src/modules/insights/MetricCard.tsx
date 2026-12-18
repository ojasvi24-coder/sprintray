import type { MetricResult } from "./metrics";

const fmt = (m: MetricResult, v: number) =>
  m.unit === "usd" ? `$${Math.round(v).toLocaleString("en-US")}` : m.unit === "percent" ? `${v}%` : m.unit === "hours" ? `${v} h` : String(v);

/** Bars drawn with plain CSS so the page stays light; every bar carries its value as text. */
export function MetricCard({ m, id }: { m: MetricResult; id?: string }) {
  const max = Math.max(1, ...m.series.map((s) => s.value));
  return (
    <section id={id} aria-labelledby={`${m.id}-t`} className="rounded-lg border border-line bg-raised p-5 shadow-card">
      <h2 id={`${m.id}-t`} className="text-sm font-medium text-muted">{m.title}</h2>
      <p className="mt-1 text-3xl font-semibold tracking-tight">{m.headline}</p>
      <p className="mt-1 text-sm text-muted">{m.detail}</p>
      {m.series.length > 0 ? (
        <ol className="mt-4 flex h-28 items-end gap-2" aria-label={`${m.title} by period`}>
          {m.series.map((s) => (
            <li key={s.label} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
              <span className="text-[11px] tabular-nums text-muted">{fmt(m, s.value)}</span>
              <span aria-hidden className="w-full rounded-t-sm bg-primary/80" style={{ height: `${Math.max(3, (s.value / max) * 70)}%` }} />
              <span className="max-w-full truncate text-[11px] text-muted">{s.label}</span>
            </li>
          ))}
        </ol>
      ) : <p className="mt-4 text-sm text-muted">No data yet.</p>}
    </section>
  );
}
