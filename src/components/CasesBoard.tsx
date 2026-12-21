"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef, useState, useTransition } from "react";
import { advanceCaseAction } from "@/app/(app)/cases/actions";
import { CASE_STATES, stageLabel, transition, type CaseEvent, type CaseState } from "@/domain/caseMachine";
import { showTooth, type Numbering } from "@/domain/teeth";
import { LocalTime } from "./LocalTime";
import { overdueDays } from "@/domain/overdue";
import { OverdueBadge } from "./ui";

interface Row { id: string; patient: string; indication: string; tooth: string | null; state: CaseState; dueAt: string | null; sameDay: boolean; reprints: number; next: { type: CaseEvent["type"]; label: string; allowed: boolean } | null }
const BUSY = new Set<string>(["printing", "washing", "curing"]);
const DURATION = 450;

/**
 * The lab pipeline. A card that changes stage slides to its new column (a FLIP animation: measure, move, animate back),
 * the stages that run on a machine show a moving progress bar, and a delivered case gets a short celebration.
 * Reduced motion turns every animation off. The stage change is the real server transition, applied at once and confirmed by a refresh.
 */
export function CasesBoard({ rows, tz, numbering }: { rows: Row[]; tz: string; numbering: Numbering }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [local, setLocal] = useState(rows);
  const [seen, setSeen] = useState(rows);
  if (rows !== seen) { setSeen(rows); setLocal(rows); }
  const [err, setErr] = useState<string | null>(null);
  const [cheer, setCheer] = useState<string | null>(null);
  const cards = useRef(new Map<string, HTMLElement>());
  const last = useRef(new Map<string, { rect: DOMRect; state: string }>());

  useLayoutEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    cards.current.forEach((el, id) => {
      const rect = el.getBoundingClientRect();
      const before = last.current.get(id);
      const state = local.find((r) => r.id === id)?.state ?? "";
      if (before && before.state !== state && !reduce) {
        el.animate([{ transform: `translate(${before.rect.left - rect.left}px, ${before.rect.top - rect.top}px)`, opacity: 0.85 }, { transform: "none", opacity: 1 }], { duration: DURATION, easing: "cubic-bezier(0.2, 0, 0, 1)" });
      }
      last.current.set(id, { rect, state });
    });
  });

  const by = (s: string) => local.filter((r) => r.state === s).sort((a, b) => (a.dueAt ?? "").localeCompare(b.dueAt ?? ""));
  const advance = (r: Row) => {
    if (!r.next) return;
    const ev = r.next.type;
    let to: CaseState;
    try { to = transition({ state: r.state, reprintCount: r.reprints }, { type: ev } as CaseEvent).state; } catch { return; }
    setErr(null);
    const prev = local;
    setLocal((all) => all.map((x) => (x.id === r.id ? { ...x, state: to } : x)));
    start(async () => {
      const res = await advanceCaseAction(r.id, ev);
      if (!res.ok) { setLocal(prev); setErr(res.error); return; }
      if (res.state === "delivered") { setCheer(r.id); setTimeout(() => setCheer(null), 1800); }
      router.refresh();
    });
  };

  return (
    <div>
      {err && <p role="alert" className="mt-3 text-sm text-danger">{err}</p>}
      <nav aria-label="Pipeline summary" className="mt-5">
        <ol className="flex flex-wrap gap-1.5" data-testid="pipeline-summary">
          {CASE_STATES.map((s, i) => (
            <li key={s}>
              <a href={`#stage-${s}`} className={`flex min-h-11 items-center gap-2 rounded-sm border px-3 text-sm transition-colors hover:bg-overlay ${by(s).length ? "border-line bg-surface" : "border-dashed border-line text-muted"}`}>
                <span aria-hidden className="text-xs text-muted tabular-nums">{i + 1}</span>
                <span>{stageLabel(s)}</span>
                <span className={`rounded-full px-2 text-xs font-medium tabular-nums ${by(s).length ? "bg-primary/20 text-fg" : "bg-overlay text-muted"}`}>{by(s).length}<span className="sr-only"> {by(s).length === 1 ? "case" : "cases"}</span></span>
              </a>
            </li>
          ))}
        </ol>
      </nav>
      <div className="mt-4 grid grid-cols-1 gap-3 pb-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-6">
        {CASE_STATES.map((s) => (
          <section key={s} id={`stage-${s}`} aria-label={stageLabel(s)} className="min-w-0 scroll-mt-20 rounded-md border border-line bg-surface">
            <h2 className="px-3 py-2 text-sm font-medium border-b border-line flex justify-between">{stageLabel(s)}<span className="text-muted">{by(s).length}</span></h2>
            <ul className="p-2 grid gap-2">
              {by(s).map((r) => (
                <li key={r.id} ref={(el) => { if (el) cards.current.set(r.id, el); else cards.current.delete(r.id); }} className="relative">
                  <div className="rounded-sm border border-line bg-raised p-2 transition-colors duration-150 hover:border-link">
                    <Link href={`/cases/${r.id}`} className="block min-h-11">
                      <p className="text-sm font-medium truncate">{r.patient}</p>
                      <p className="text-xs text-muted capitalize">{r.indication.replace("_", " ")}{r.tooth ? ` · ${showTooth(r.tooth, numbering)}` : ""}</p>
                      <p className="text-xs mt-1 flex gap-2 flex-wrap">
                        {r.sameDay && <span className="text-warn">Same day</span>}
                        {r.reprints > 0 && <span className="text-danger">{r.reprints} reprint{r.reprints > 1 ? "s" : ""}</span>}
                        {overdueDays(r.dueAt, r.state, tz) > 0 && <OverdueBadge days={overdueDays(r.dueAt, r.state, tz)} />}
                        {r.dueAt && <span className="text-muted"><LocalTime tz={tz} iso={r.dueAt} /></span>}
                      </p>
                    </Link>
                    {BUSY.has(r.state) && <div role="progressbar" aria-label={`${stageLabel(r.state)} in progress`} className="progress-run mt-2 h-1.5 overflow-hidden rounded-full bg-overlay"><span /></div>}
                    {r.next?.allowed && <button disabled={pending} onClick={() => advance(r)} className="mt-2 min-h-9 w-full rounded-sm bg-overlay px-2 text-xs hover:bg-line disabled:opacity-50">{r.next.label}</button>}
                  </div>
                  {cheer === r.id && <span aria-hidden className="cheer">{Array.from({ length: 10 }, (_, i) => <i key={i} style={{ ["--i" as string]: i }} />)}</span>}
                </li>
              ))}
              {by(s).length === 0 && <li className="rounded-sm border border-dashed border-line px-2 py-4 text-center text-xs text-muted">Nothing in this step</li>}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
