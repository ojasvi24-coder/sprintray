/** A ring that fills as steps are done. The number in the middle carries the meaning, so the ring is decoration. */
export function ProgressRing({ done, total, size = 96 }: { done: number; total: number; size?: number }) {
  const r = (size - 12) / 2, c = 2 * Math.PI * r, pct = total ? done / total : 0;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`${done} of ${total} steps done`} data-testid="progress-ring">
      <svg aria-hidden width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--border)" strokeWidth="8" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--primary)" strokeWidth="8" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} className="transition-[stroke-dashoffset] duration-500 motion-reduce:transition-none" />
      </svg>
      <span aria-hidden className="absolute inset-0 grid place-items-center text-lg font-semibold tabular-nums">{done}/{total}</span>
    </div>
  );
}
