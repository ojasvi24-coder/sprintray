"use client";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { findConflict, isActive, SNAP_MIN, snapMinutes, type Slot } from "@/domain/schedule";
import { moveAppointmentAction } from "@/app/(app)/schedule/actions";
import { VisitFlow } from "./VisitFlow";
import { addDays, formatDay, formatTime, zonedParts, zonedToUtc } from "@/domain/time";

interface Appt { id: string; patientId: string; patient: string; providerId: string; operatoryId: string; startsAt: string; endsAt: string; kind: string; status: string; caseId: string | null; benefitAlert?: string | null }
interface Props { operatories: { id: string; name: string }[]; providers: Record<string, string>; appointments: Appt[]; canWrite: boolean; timeZone: string; initialDay?: string }

const subscribeNone = () => () => {};
const START_H = 8, END_H = 18, HOUR_PX = 80;
const HEIGHT = (END_H - START_H) * HOUR_PX;
const STATUS: Record<string, string> = {
  scheduled: "border-line bg-raised", confirmed: "border-link bg-raised", checked_in: "border-progress bg-raised", in_progress: "border-done bg-raised", completed: "border-line bg-overlay",
  no_show: "border-dashed border-line bg-overlay line-through", cancelled: "border-dashed border-line bg-overlay line-through", rescheduled: "border-dashed border-line bg-overlay",
};

export function ScheduleBoard({ operatories, providers, appointments, canWrite, timeZone, initialDay }: Props) {
  const router = useRouter();
  // Everything on the grid is read on the practice's clock, wherever the viewer is.
  const minsOfDay = (at: Date | string) => zonedParts(at, timeZone).minutes;
  const dateOf = (at: Date | string) => zonedParts(at, timeZone).date;
  const fmt = (at: Date | string) => formatTime(at, timeZone);
  const mounted = useSyncExternalStore(subscribeNone, () => true, () => false); // the grid depends on the current time, so it renders in the browser
  const [day, setDay] = useState(() => initialDay ?? dateOf(new Date()));
  // Moves made here are layered over the server data; once persisted they agree with it.
  const [view, setView] = useState<"day" | "week">("day");
  const [moved, setMoved] = useState<Record<string, Partial<Appt>>>({});
  const appts = useMemo(() => appointments.map((a) => (moved[a.id] ? { ...a, ...moved[a.id] } : a)), [appointments, moved]);
  const patch = (id: string, p: Partial<Appt>) => setMoved((m) => ({ ...m, [id]: { ...m[id], ...p } }));
  const [toast, setToast] = useState<{ msg: string; undo?: () => void } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  type Ghost = { id: string; opIdx: number; start: number; bad: boolean };
  const [ghost, setGhostState] = useState<Ghost | null>(null);
  // Mirror in a ref: pointerup can fire before React re-renders after the last pointermove.
  const ghostRef = useRef<Ghost | null>(null);
  const setGhost = (g: Ghost | null) => { ghostRef.current = g; setGhostState(g); };
  const [grab, setGrab] = useState<string | null>(null);
  const cols = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; x0: number; y0: number; opIdx0: number; min0: number; moved: boolean } | null>(null);


  const todays = useMemo(() => appts.filter((a) => zonedParts(a.startsAt, timeZone).date === day), [appts, day, timeZone]);
  const slots: Slot[] = appts;
  const weekDays = useMemo(() => { const first = zonedParts(zonedToUtc(day, 12 * 60, timeZone), timeZone); const dow = new Date(`${first.date}T12:00:00Z`).getUTCDay(); const mon = addDays(day, -((dow + 6) % 7)); return Array.from({ length: 7 }, (_, i) => addDays(mon, i)); }, [day, timeZone]);
  const opIndex = (id: string) => Math.max(0, operatories.findIndex((o) => o.id === id));

  const placement = (a: Appt, opIdx: number, startMin: number) => {
    const d = zonedToUtc(day, startMin, timeZone);
    const dur = new Date(a.endsAt).getTime() - new Date(a.startsAt).getTime();
    return { id: a.id, operatoryId: operatories[opIdx].id, providerId: a.providerId, startsAt: d.toISOString(), endsAt: new Date(d.getTime() + dur).toISOString(), status: a.status } satisfies Slot;
  };

  // A dropped connection must roll back too, not leave the optimistic position on screen.
  const send = (id: string, operatoryId: string, startsAt: string) =>
    moveAppointmentAction(id, operatoryId, startsAt).catch(() => ({ ok: false as const, error: "Could not save the move. Check your connection and try again." }));

  async function commit(a: Appt, opIdx: number, startMin: number) {
    const cand = placement(a, opIdx, startMin);
    const conflict = findConflict(slots, cand);
    const prev = { operatoryId: a.operatoryId, startsAt: a.startsAt, endsAt: a.endsAt };
    if (conflict) { setErr(conflict.reason === "operatory" ? `${operatories[opIdx].name} is already booked then.` : "That provider is already booked then."); return; }
    if (cand.operatoryId === a.operatoryId && cand.startsAt === a.startsAt) return;
    setErr(null);
    patch(a.id, { operatoryId: cand.operatoryId, startsAt: cand.startsAt, endsAt: cand.endsAt }); // optimistic
    const r = await send(a.id, cand.operatoryId, cand.startsAt);
    if (!r.ok) { patch(a.id, prev); setErr(r.error); return; } // roll back
    setToast({
      msg: `Moved ${a.patient} to ${operatories[opIdx].name}, ${fmt(cand.startsAt)}`,
      undo: async () => {
        patch(a.id, prev);
        setToast(null);
        const u = await send(a.id, prev.operatoryId, prev.startsAt);
        if (!u.ok) { setErr(u.error); patch(a.id, { operatoryId: cand.operatoryId, startsAt: cand.startsAt, endsAt: cand.endsAt }); }
      },
    });
  }

  const draggable = (a: Appt) => canWrite && isActive(a.status) && !["completed", "in_progress"].includes(a.status);

  const onPointerDown = (e: React.PointerEvent, a: Appt) => {
    if (!draggable(a) || e.button !== 0) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { id: a.id, x0: e.clientX, y0: e.clientY, opIdx0: opIndex(a.operatoryId), min0: minsOfDay(a.startsAt), moved: false };
  };
  const onPointerMove = (e: React.PointerEvent, a: Appt) => {
    const d = drag.current; if (!d || d.id !== a.id) return;
    if (!d.moved && Math.abs(e.clientY - d.y0) < 5 && Math.abs(e.clientX - d.x0) < 5) return;
    d.moved = true;
    const rect = cols.current!.getBoundingClientRect();
    const colW = rect.width / operatories.length;
    const opIdx = Math.min(operatories.length - 1, Math.max(0, Math.floor((e.clientX - rect.left) / colW)));
    const start = Math.min(END_H * 60 - 15, Math.max(START_H * 60, snapMinutes(d.min0 + ((e.clientY - d.y0) / HOUR_PX) * 60)));
    setGhost({ id: a.id, opIdx, start, bad: !!findConflict(slots, placement(a, opIdx, start)) });
  };
  const onPointerUp = (a: Appt) => {
    const d = drag.current; drag.current = null;
    if (!d) return;
    if (!d.moved) { router.push(`/patients/${a.patientId}`); return; }
    const g = ghostRef.current; setGhost(null);
    if (g) void commit(a, g.opIdx, g.start);
  };

  const onKey = (e: React.KeyboardEvent, a: Appt) => {
    if (grab === a.id) {
      const g = ghostRef.current ?? { id: a.id, opIdx: opIndex(a.operatoryId), start: minsOfDay(a.startsAt), bad: false };
      let { opIdx, start } = g;
      if (e.key === "ArrowUp") start -= SNAP_MIN; else if (e.key === "ArrowDown") start += SNAP_MIN;
      else if (e.key === "ArrowLeft") opIdx -= 1; else if (e.key === "ArrowRight") opIdx += 1;
      else if (e.key === "Escape") { setGrab(null); setGhost(null); return; }
      else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setGrab(null); setGhost(null); void commit(a, g.opIdx, g.start); return; }
      else return;
      e.preventDefault();
      opIdx = Math.min(operatories.length - 1, Math.max(0, opIdx)); start = Math.min(END_H * 60 - 15, Math.max(START_H * 60, start));
      setGhost({ id: a.id, opIdx, start, bad: !!findConflict(slots, placement(a, opIdx, start)) });
    } else if (e.key === " " && draggable(a)) { e.preventDefault(); setGrab(a.id); setGhost({ id: a.id, opIdx: opIndex(a.operatoryId), start: minsOfDay(a.startsAt), bad: false }); }
    else if (e.key === "Enter") router.push(`/patients/${a.patientId}`);
  };

  if (!mounted) return <div className="mt-5 skeleton h-[480px]" aria-label="Loading schedule" />;

  const now = new Date();
  const nowTop = dateOf(now) === day && minsOfDay(now) >= START_H * 60 && minsOfDay(now) <= END_H * 60 ? ((minsOfDay(now) - START_H * 60) / 60) * HOUR_PX : null;
  const shift = (n: number) => setDay((d) => addDays(d, n));
  const btn = "min-h-11 px-4 rounded-sm bg-overlay text-sm transition-colors duration-150 hover:bg-line";

  return (
    <div className="mt-4">
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="View" className="flex rounded-sm border border-line text-sm">
          {(["day", "week"] as const).map((v) => <button key={v} aria-pressed={view === v} onClick={() => setView(v)} className={`min-h-11 px-3 ${view === v ? "bg-overlay font-medium" : "text-muted"}`}>{v === "day" ? "Day" : "Week"}</button>)}
        </div>
        <button className={btn} onClick={() => shift(view === "week" ? -7 : -1)} aria-label={view === "week" ? "Previous week" : "Previous day"}>‹</button>
        <button className={btn} onClick={() => setDay(dateOf(new Date()))}>Today</button>
        <button className={btn} onClick={() => shift(view === "week" ? 7 : 1)} aria-label={view === "week" ? "Next week" : "Next day"}>›</button>
        <h2 className="ml-2 font-medium" aria-live="polite">{view === "week" ? `Week of ${formatDay(weekDays[0])}` : formatDay(day)}</h2>
        <span className="text-sm text-muted ml-auto">{todays.filter((a) => isActive(a.status)).length} active · {todays.length - todays.filter((a) => isActive(a.status)).length} cancelled or missed</span>
      </div>
      {err && <p role="alert" className="mt-3 text-danger text-sm">{err}</p>}
      {view === "week" && (
        <ol aria-label="Week" className="mt-3 grid gap-2 md:grid-cols-7">
          {weekDays.map((d) => {
            const list = appts.filter((a) => zonedParts(a.startsAt, timeZone).date === d && isActive(a.status));
            return (
              <li key={d} className={`rounded-md border bg-surface p-2 ${d === dateOf(new Date()) ? "border-primary" : "border-line"}`}>
                <button className="w-full text-left text-sm font-medium underline-offset-2 hover:underline" onClick={() => { setDay(d); setView("day"); }}>{formatDay(d)}</button>
                <p className="text-xs text-muted">{list.length} visit{list.length === 1 ? "" : "s"}</p>
                <ul className="mt-1 space-y-1">
                  {list.slice(0, 6).map((a) => <li key={a.id} className="truncate text-xs"><span className="tabular-nums text-muted">{fmt(a.startsAt)}</span> {a.patient}</li>)}
                  {list.length > 6 && <li className="text-xs text-muted">+{list.length - 6} more</li>}
                </ul>
              </li>
            );
          })}
        </ol>
      )}
      <div className={`mt-3 overflow-x-auto rounded-md border border-line bg-surface ${view === "week" ? "hidden" : ""}`}>
        <div className="min-w-[760px] grid" style={{ gridTemplateColumns: `56px repeat(${operatories.length}, minmax(0, 1fr))` }}>
          <div />
          {operatories.map((o) => {
            const pid = todays.find((a) => a.operatoryId === o.id)?.providerId;
            return <div key={o.id} className="px-3 py-2 border-l border-line"><p className="font-medium">{o.name}</p><p className="text-xs text-muted">{pid ? providers[pid] : "\u00a0"}</p></div>;
          })}
          <div className="relative" style={{ height: HEIGHT }}>
            {Array.from({ length: END_H - START_H }, (_, i) => (
              <span key={i} className="absolute right-2 text-xs text-muted -translate-y-1/2" style={{ top: i * HOUR_PX }}>{((START_H + i + 11) % 12) + 1} {START_H + i < 12 ? "AM" : "PM"}</span>
            ))}
          </div>
          <div ref={cols} className="relative border-l border-line" style={{ gridColumn: `span ${operatories.length}`, height: HEIGHT }}>
            {Array.from({ length: END_H - START_H }, (_, i) => <div key={i} className="absolute inset-x-0 border-t border-line/60" style={{ top: i * HOUR_PX }} />)}
            {operatories.slice(1).map((_, i) => <div key={i} className="absolute inset-y-0 border-l border-line" style={{ left: `${((i + 1) / operatories.length) * 100}%` }} />)}
            {nowTop !== null && <div aria-hidden className="absolute inset-x-0 border-t-2 border-primary z-10" style={{ top: nowTop }} />}
            {todays.length === 0 && <p className="absolute inset-0 grid place-items-center text-muted">No appointments this day. Use the arrows to look at another day.</p>}
            {todays.map((a) => {
              const s = new Date(a.startsAt), e = new Date(a.endsAt);
              const g = ghost?.id === a.id ? ghost : null;
              const opIdx = g ? g.opIdx : opIndex(a.operatoryId);
              const top = (((g ? g.start : minsOfDay(a.startsAt)) - START_H * 60) / 60) * HOUR_PX;
              const h = Math.max(36, ((e.getTime() - s.getTime()) / 36e5) * HOUR_PX - 2);
              const can = draggable(a);
              return (
                <div
                  key={a.id} role="button" tabIndex={0} data-appt={a.id}
                  aria-label={`${a.patient}, ${a.kind}, ${fmt(s)} to ${fmt(e)}, ${a.status.replace("_", " ")}${a.benefitAlert ? `. Insurance: ${a.benefitAlert}` : ""}${can ? ". Space to move, Enter to open chart." : ""}`}
                  onPointerDown={(ev) => onPointerDown(ev, a)} onPointerMove={(ev) => onPointerMove(ev, a)} onPointerUp={() => onPointerUp(a)} onKeyDown={(ev) => onKey(ev, a)} onBlur={() => { if (grab === a.id) { setGrab(null); setGhost(null); } }}
                  className={`absolute rounded-sm border-l-4 border p-1.5 text-xs overflow-hidden select-none touch-none outline-none focus-visible:ring-2 focus-visible:ring-link ${STATUS[a.status] ?? STATUS.scheduled} ${can ? "cursor-grab active:cursor-grabbing" : ""} ${g ? (g.bad ? "!border-danger ring-2 ring-danger z-20 shadow-2xl" : "!border-done ring-2 ring-done z-20 shadow-2xl") : "transition-[top,left] duration-200"} ${grab === a.id ? "ring-2 ring-link" : ""}`}
                  style={{ top, height: h, left: `calc(${(opIdx / operatories.length) * 100}% + 3px)`, width: `calc(${100 / operatories.length}% - 6px)` }}
                >
                  <div aria-hidden>
                  <p className="font-medium text-sm leading-tight truncate">{a.patient}</p>
                  <p className="text-muted truncate">{g ? fmt(new Date(placement(a, g.opIdx, g.start).startsAt)) : fmt(s)} · {a.kind}</p>
                  {a.benefitAlert && <p className="text-warn truncate font-medium" title={a.benefitAlert}>{"\u26a0"} {a.benefitAlert}</p>}
                  {a.caseId && <p className="text-progress truncate">Case linked</p>}
                  {g?.bad && <p className="text-danger">Conflict</p>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      {view === "day" && <VisitFlow visits={todays.map((a) => ({ id: a.id, patient: a.patient, kind: a.kind, startsAt: a.startsAt, status: a.status }))} timeZone={timeZone} canWrite={canWrite} onChanged={(id, status) => patch(id, { status })} />}
      {toast && (
        <div role="status" className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 rounded-md border border-line bg-overlay px-4 py-2 shadow-2xl">
          <span className="text-sm">{toast.msg}</span>
          {toast.undo && <button onClick={toast.undo} className="min-h-11 px-3 text-link underline text-sm">Undo</button>}
          <button onClick={() => setToast(null)} aria-label="Dismiss" className="min-h-11 px-2 text-muted">×</button>
        </div>
      )}
    </div>
  );
}
