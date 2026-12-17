"use client";
import Link from "next/link";
import { recallContactedAction, signNoteAction, verifyUpcomingAction } from "@/app/(app)/today-actions";
import type { TodaySection } from "@/server/today";
import { useAction } from "./useAction";
import { Badge, Card, DemoBadge, EmptyState, btnPrimary, btnSecondary } from "./ui";

const WORD = { warn: "Needs action", error: "Urgent", info: "To do" };

export function TodayBoard({ sections, canVerify, canSign }: { sections: TodaySection[]; canVerify: boolean; canSign: boolean }) {
  const { pending, error, run } = useAction();
  return (
    <>
      {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
      <div className="mt-6 grid gap-4 md:grid-cols-2 items-start">
        {sections.map((s) => (
          <Card
            key={s.id} title={<>{s.title} <span className="text-muted font-normal">({s.total})</span></>}
            aside={s.id === "insurance" && canVerify ? (
              <span className="flex items-center gap-2"><DemoBadge /><button className={btnPrimary} disabled={pending} onClick={() => run(verifyUpcomingAction)}>{pending ? "Working" : "Verify now"}</button></span>
            ) : undefined}
          >
            {s.total === 0 && <EmptyState>{s.empty}</EmptyState>}
            <ul className="divide-y divide-line">
              {s.items.map((i, n) => (
                <li key={`${i.key}-${n}`} className="py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium">{i.title} <Badge tone={i.tone}>{WORD[i.tone]}</Badge></p>
                    <p className="text-sm text-muted">{i.detail}</p>
                  </div>
                  {i.action.kind === "link" && <Link className={`${btnSecondary} shrink-0`} href={i.action.href}>{i.action.label}</Link>}
                  {i.action.kind === "recall" && <button className={`${btnSecondary} shrink-0`} disabled={pending} onClick={() => run(() => recallContactedAction((i.action as { id: string }).id))}>{i.action.label}</button>}
                  {i.action.kind === "sign" && canSign && <button className={`${btnSecondary} shrink-0`} disabled={pending} onClick={() => run(() => signNoteAction((i.action as { id: string }).id))}>{i.action.label}</button>}
                </li>
              ))}
            </ul>
            {s.total > s.items.length && <p className="text-sm text-muted mt-2">{s.total - s.items.length} more not shown.</p>}
          </Card>
        ))}
      </div>
    </>
  );
}
