"use client";
import { useState, useTransition } from "react";
import { setStatusAction } from "@/app/(app)/schedule/actions";
import { formatTime } from "@/domain/time";
import { Badge, type Tone } from "./ui";

interface Visit { id: string; patient: string; kind: string; startsAt: string; status: string }
const LABEL: Record<string, string> = { scheduled: "Scheduled", confirmed: "Confirmed", checked_in: "Checked in", in_progress: "In chair", completed: "Done", no_show: "No-show", cancelled: "Cancelled" };
const TONE: Record<string, Tone> = { scheduled: "muted", confirmed: "info", checked_in: "warn", in_progress: "info", completed: "ok", no_show: "error", cancelled: "muted" };
// What the main button does next, and what the side buttons can do.
const NEXT: Record<string, { to: string; label: string } | undefined> = {
  scheduled: { to: "CONFIRMED", label: "Confirm" }, confirmed: { to: "CHECKED_IN", label: "Check in" }, checked_in: { to: "IN_PROGRESS", label: "Seat in chair" }, in_progress: { to: "COMPLETED", label: "Complete" },
};
const SIDE: Record<string, { to: string; label: string }[]> = {
  scheduled: [{ to: "CHECKED_IN", label: "Check in" }, { to: "MISSED", label: "No-show" }, { to: "CANCELLED", label: "Cancel" }],
  confirmed: [{ to: "MISSED", label: "No-show" }, { to: "CANCELLED", label: "Cancel" }], checked_in: [{ to: "CANCELLED", label: "Cancel" }], in_progress: [],
};

export function VisitFlow({ visits, timeZone, canWrite, onChanged }: { visits: Visit[]; timeZone: string; canWrite: boolean; onChanged: (id: string, status: string) => void }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const go = (id: string, to: string) => start(async () => {
    setErr(null);
    const r = await setStatusAction(id, to);
    if (!r.ok) setErr(r.error); else onChanged(id, r.status);
  });
  return (
    <section aria-label="Visit flow" className="mt-4 rounded-md border border-line bg-surface p-4">
      <h2 className="font-medium">Visits today</h2>
      {err && <p role="alert" className="mt-2 text-sm text-danger">{err}</p>}
      {visits.length === 0 ? <p className="mt-2 text-sm text-muted">No visits on this day.</p> : (
        <ul className="mt-2 divide-y divide-line">
          {visits.map((v) => {
            const next = NEXT[v.status];
            return (
              <li key={v.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
                <span className="w-20 tabular-nums text-muted">{formatTime(v.startsAt, timeZone)}</span>
                <span className="min-w-40 flex-1"><span className="font-medium">{v.patient}</span> <span className="text-muted">· {v.kind}</span></span>
                <Badge tone={TONE[v.status] ?? "muted"}>{LABEL[v.status] ?? v.status}</Badge>
                {canWrite && next && <button disabled={pending} onClick={() => go(v.id, next.to)} className="min-h-9 rounded-sm bg-primary px-3 text-white disabled:opacity-50">{next.label}</button>}
                {canWrite && (SIDE[v.status] ?? []).filter((s) => s.to !== next?.to).map((s) => <button key={s.to} disabled={pending} onClick={() => go(v.id, s.to)} className="min-h-9 rounded-sm bg-overlay px-3 hover:bg-line disabled:opacity-50">{s.label}</button>)}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
