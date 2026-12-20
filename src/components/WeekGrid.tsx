"use client";
import { useMemo } from "react";
import { isActive } from "@/domain/schedule";
import { formatDay, formatTime, zonedParts } from "@/domain/time";
import { holidayName } from "@/domain/holidays";

interface Appt { id: string; patient: string; providerId: string; startsAt: string; endsAt: string; kind: string; status: string }

const START_H = 8, END_H = 18, HOUR_PX = 72, MIN_CARD = 44;

// One accent per kind of visit, so a week reads at a glance. Text stays on the card surface for contrast.
export function kindTone(kind: string): { bar: string; chip: string; label: string; style: "solid" | "dashed" | "dotted" | "double" } {
  const k = kind.toLowerCase();
  if (/hygiene|cleaning|prophy|perio|recall/.test(k)) return { bar: "border-l-teal-500", chip: "bg-teal-500", label: "Hygiene", style: "solid" };
  if (/crown|bridge|scan|impression|veneer|denture|lab|implant|aligner|delivery|seat/.test(k)) return { bar: "border-l-lime-500", chip: "bg-lime-500", label: "Restorative and lab", style: "double" };
  if (/extract|surgery|root|endo|emergency|pain/.test(k)) return { bar: "border-l-orange-500", chip: "bg-orange-500", label: "Surgical and urgent", style: "dashed" };
  if (/exam|consult|new patient|evaluation|check/.test(k)) return { bar: "border-l-stone-400", chip: "bg-stone-400", label: "Exam and consult", style: "dotted" };
  return { bar: "border-l-pink-400", chip: "bg-pink-400", label: "Treatment", style: "solid" };
}
const LEGEND = ["Hygiene", "Restorative and lab", "Surgical and urgent", "Exam and consult", "Treatment"];
const LEGEND_CHIP: Record<string, string> = { Hygiene: "bg-teal-500", "Restorative and lab": "bg-lime-500", "Surgical and urgent": "bg-orange-500", "Exam and consult": "bg-stone-400", Treatment: "bg-pink-400" };

function lanes(list: { id: string; s: number; e: number }[]) {
  const sorted = [...list].sort((a, b) => a.s - b.s || a.e - b.e);
  const out = new Map<string, { lane: number; of: number; cluster: number }>();
  let cluster: typeof sorted = []; let end = -1; let cid = 0;
  const flush = () => { const n = Math.max(1, ...cluster.map((c) => out.get(c.id)!.lane + 1)); cluster.forEach((c) => { out.get(c.id)!.of = n; out.get(c.id)!.cluster = cid; }); cluster = []; cid++; };
  const laneEnd: number[] = [];
  for (const a of sorted) {
    if (a.s >= end && cluster.length) { flush(); laneEnd.length = 0; }
    let l = laneEnd.findIndex((x) => x <= a.s); if (l < 0) l = laneEnd.length;
    laneEnd[l] = a.e; out.set(a.id, { lane: l, of: 1, cluster: -1 }); cluster.push(a); end = Math.max(end, a.e);
  }
  if (cluster.length) flush();
  return out;
}

export function WeekGrid({ days, appts, timeZone, today, providers, onOpenDay }: { days: string[]; appts: Appt[]; timeZone: string; today: string; providers: Record<string, string>; onOpenDay: (d: string) => void }) {
  const byDay = useMemo(() => {
    const m = new Map<string, Appt[]>(days.map((d) => [d, []]));
    for (const a of appts) { const d = zonedParts(a.startsAt, timeZone).date; if (m.has(d) && isActive(a.status)) m.get(d)!.push(a); }
    return m;
  }, [days, appts, timeZone]);
  const height = (END_H - START_H) * HOUR_PX;
  return (
    <div className="mt-3">
      <ul aria-label="Visit colors" className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        {LEGEND.map((l) => <li key={l} className="flex items-center gap-1.5"><span aria-hidden className={`size-2.5 rounded-sm ${LEGEND_CHIP[l]}`} />{l}</li>)}
      </ul>
      <div className="overflow-x-auto rounded-md border border-line bg-surface">
        <div role="group" aria-label="Week" className="min-w-[700px] grid" style={{ gridTemplateColumns: "52px repeat(7, minmax(0, 1fr))" }}>
          <div />
          {days.map((d) => {
            const n = byDay.get(d)!.length;
            const hol = holidayName(d);
            return (
              <button key={d} onClick={() => onOpenDay(d)} className={`min-h-11 px-2 py-2 border-l border-line text-left hover:bg-overlay ${d === today ? "bg-overlay" : ""}`} aria-label={`${formatDay(d)}, ${hol ? `closed, ${hol}` : `${n} visit${n === 1 ? "" : "s"}`}. Open day.`}>
                <span className={`block text-sm font-medium ${d === today ? "text-link" : ""}`}>{formatDay(d)}</span>
                <span className="block text-xs text-muted">{hol ? `Closed, ${hol}` : `${n} visit${n === 1 ? "" : "s"}`}</span>
              </button>
            );
          })}
          <div className="relative" style={{ height }}>
            {Array.from({ length: END_H - START_H }, (_, i) => <span key={i} className="absolute right-2 text-xs text-muted -translate-y-1/2" style={{ top: i * HOUR_PX }}>{((START_H + i + 11) % 12) + 1} {START_H + i < 12 ? "AM" : "PM"}</span>)}
          </div>
          {days.map((d) => {
            const list = byDay.get(d)!;
            const pos = lanes(list.map((a) => ({ id: a.id, s: zonedParts(a.startsAt, timeZone).minutes, e: zonedParts(a.startsAt, timeZone).minutes + (new Date(a.endsAt).getTime() - new Date(a.startsAt).getTime()) / 6e4 })));
            return (
              <div key={d} className={`relative border-l border-line ${d === today ? "bg-overlay/40" : ""}`} style={{ height }}>
                {Array.from({ length: END_H - START_H }, (_, i) => <div key={i} className="absolute inset-x-0 border-t border-line/60" style={{ top: i * HOUR_PX }} />)}
                {holidayName(d) && <div aria-hidden className="absolute inset-0 bg-[repeating-linear-gradient(135deg,transparent_0_8px,var(--color-line)_8px_9px)] opacity-40" />}
                {list.length === 0 && <p className="absolute inset-x-0 top-6 px-2 text-center text-xs text-muted">{holidayName(d) ? `Closed, ${holidayName(d)}` : "No visits"}</p>}
                {(() => {
                  // Where three or more visits overlap, a column this narrow cannot show them side by side. One summary card stands in for the group.
                  const groups = new Map<number, Appt[]>();
                  for (const a of list) { const p = pos.get(a.id)!; if (p.of >= 3) groups.set(p.cluster, [...(groups.get(p.cluster) ?? []), a]); }
                  const top = (m: number) => ((m - START_H * 60) / 60) * HOUR_PX + 1;
                  return (
                    <>
                      {[...groups.values()].map((g) => {
                        const sorted = [...g].sort((x, y) => x.startsAt.localeCompare(y.startsAt));
                        const st = zonedParts(sorted[0].startsAt, timeZone).minutes;
                        const en = Math.max(...g.map((a) => zonedParts(a.startsAt, timeZone).minutes + (new Date(a.endsAt).getTime() - new Date(a.startsAt).getTime()) / 6e4));
                        return (
                          <div key={`g${sorted[0].id}`} className="group absolute inset-x-0.5" style={{ top: top(st), height: Math.max(MIN_CARD, ((en - st) / 60) * HOUR_PX - 2) }}>
                            <button onClick={() => onOpenDay(d)} aria-label={`${g.length} visits starting ${formatTime(sorted[0].startsAt, timeZone)}. Open day.`} className="h-full w-full overflow-hidden rounded-sm border border-line border-l-4 border-l-primary bg-raised px-1.5 py-1 text-left text-xs leading-tight hover:bg-overlay focus-visible:ring-2 focus-visible:ring-link outline-none">
                              <span className="block font-medium">{g.length} visits</span>
                              <span className="block text-muted tabular-nums">{formatTime(sorted[0].startsAt, timeZone)}</span>
                            </button>
                            <ul className="pointer-events-none invisible absolute left-0 top-full z-30 w-56 rounded-sm border border-line bg-raised p-2 text-xs shadow-pop group-hover:visible group-focus-within:visible">
                              {sorted.map((a) => <li key={a.id} className="py-0.5"><span className="font-medium">{a.patient}</span> <span className="text-muted tabular-nums">{formatTime(a.startsAt, timeZone)} · {a.kind}</span></li>)}
                            </ul>
                          </div>
                        );
                      })}
                      {list.filter((a) => pos.get(a.id)!.of < 3).map((a) => {
                        const st = zonedParts(a.startsAt, timeZone).minutes;
                        const mins = (new Date(a.endsAt).getTime() - new Date(a.startsAt).getTime()) / 6e4;
                        const { lane, of } = pos.get(a.id)!;
                        const tone = kindTone(a.kind);
                        return (
                          <div key={a.id} className="group absolute" style={{ top: top(st), height: Math.max(MIN_CARD, (mins / 60) * HOUR_PX - 2), left: `calc(${(lane / of) * 100}% + 2px)`, width: `calc(${100 / of}% - 4px)` }}>
                            <button onClick={() => onOpenDay(d)} aria-label={`${a.patient}, ${formatTime(a.startsAt, timeZone)}, ${a.kind}`}
                              className={`h-full w-full overflow-hidden rounded-sm border border-line border-l-4 ${tone.bar} bg-raised px-1.5 py-1 text-left text-xs leading-tight hover:bg-overlay focus-visible:ring-2 focus-visible:ring-link outline-none`} style={{ borderLeftStyle: tone.style }}>
                              <span className="block font-medium break-words">{a.patient}</span>
                              <span className="block text-muted tabular-nums">{formatTime(a.startsAt, timeZone)}</span>
                            </button>
                            <p role="tooltip" className="pointer-events-none invisible absolute left-0 top-full z-30 w-52 rounded-sm border border-line bg-raised p-2 text-xs shadow-pop group-hover:visible group-focus-within:visible">
                              <span className="block font-medium">{a.patient}</span>
                              <span className="block text-muted">{a.kind}</span>
                              <span className="block text-muted tabular-nums">{formatTime(a.startsAt, timeZone)} to {formatTime(a.endsAt, timeZone)}</span>
                              <span className="block text-muted">{providers[a.providerId] ?? ""}</span>
                            </p>
                          </div>
                        );
                      })}
                    </>
                  );
                })()}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
