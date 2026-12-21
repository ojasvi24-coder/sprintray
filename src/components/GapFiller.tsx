"use client";
import { useState } from "react";
import { offerSlotAction, slotBookedAction } from "@/app/(app)/schedule/gap-actions";
import type { GapFill } from "@/modules/ai/gapFiller";
import { usd } from "@/domain/money";
import { AiDraftBadge, DemoDataNote } from "./AiLabel";
import { useAction } from "./useAction";
import { Card, btnPrimary, btnSecondary } from "./ui";

export function GapFiller({ data, open }: { data: GapFill; open: { id: string; name: string; valueCents: number }[] }) {
  const { pending, error, run } = useAction();
  const [sent, setSent] = useState<Record<string, boolean>>({});
  return (
    <Card title="Fill open slots" aside={<AiDraftBadge mode={data.gaps.some((g) => g.candidates.some((c) => c.mode === "ai")) ? "ai" : "fallback"} />} className="mt-4">
      <p className="text-sm text-muted">Who to offer each opening to, ranked by how overdue their recall is and the value of their planned work. Sending is simulated. Nothing leaves the app.</p>
      <p className="mt-1 text-sm" aria-live="polite"><strong>{usd(data.recoveredCents)}</strong> recovered so far from {data.booked} booked {data.booked === 1 ? "slot" : "slots"}, {data.offered} offered.</p>
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
      {data.gaps.length === 0 && <p className="mt-3 text-sm text-muted">No open gaps of 45 minutes or more today or tomorrow. The day is full.</p>}
      <ul className="mt-3 grid gap-3 md:grid-cols-2">
        {data.gaps.map((g) => (
          <li key={g.key} className="rounded-sm border border-line p-3">
            <p className="font-medium">{g.day === "today" ? "Today" : "Tomorrow"}, {g.from} to {g.to} <span className="text-muted font-normal">· {g.room} · {g.minutes} min</span></p>
            {g.candidates.length === 0 && <p className="text-sm text-muted mt-2">Nobody due who is free that day.</p>}
            {g.candidates.map((c) => {
              const k = `${g.key}|${c.patientId}`;
              return (
                <div key={k} className="mt-2 border-t border-line pt-2">
                  <p className="text-sm"><strong>{c.name}</strong> <span className="text-muted">· {c.kind === "recall" ? "recall due" : "plan waiting"}, worth {usd(c.valueCents)}</span></p>
                  <p className="mt-1 text-sm rounded-sm bg-overlay p-2">{c.message}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button type="button" className={btnPrimary} disabled={pending || sent[k]} onClick={() => run(async () => { const r = await offerSlotAction({ patientId: c.patientId, gapKey: g.key, valueCents: c.valueCents, message: c.message, mode: c.mode }); if (r.ok) setSent((s) => ({ ...s, [k]: true })); return r; })}>{sent[k] ? "Offer logged (simulated)" : "Offer slot (simulated)"}</button>
                  </div>
                </div>
              );
            })}
          </li>
        ))}
      </ul>
      {open.length > 0 && (
        <div className="mt-4">
          <h3 className="text-sm font-medium">Offers waiting on a reply</h3>
          <ul className="mt-1 space-y-1">
            {open.map((o) => <li key={o.id} className="flex items-center justify-between gap-2 text-sm"><span>{o.name} · {usd(o.valueCents)}</span><button type="button" className={btnSecondary} disabled={pending} onClick={() => run(() => slotBookedAction(o.id))}>Mark booked</button></li>)}
          </ul>
        </div>
      )}
      <div className="mt-3"><DemoDataNote /></div>
    </Card>
  );
}
