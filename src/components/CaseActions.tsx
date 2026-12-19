"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { advanceCaseAction } from "@/app/(app)/cases/actions";
import type { CaseEvent } from "@/domain/caseMachine";

interface Action { type: CaseEvent["type"]; label: string; allowed: boolean; needsReason: boolean }

export function CaseActions({ caseId, actions }: { caseId: string; actions: Action[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [warn, setWarn] = useState<string[]>([]);
  const run = (a: Action) => start(async () => {
    setErr(null); setOk(null); setWarn([]);
    const r = await advanceCaseAction(caseId, a.type, a.needsReason ? "Simulated fault (demo)" : undefined);
    if (!r.ok) setErr(r.error); else { setOk(`Done: ${a.label}`); setWarn(r.warnings ?? []); router.refresh(); }
  });
  if (actions.length === 0) return <p className="text-muted">This case is complete. Nothing left to do.</p>;
  const [primary, ...rest] = actions;
  return (
    <div>
      <div className="flex flex-wrap gap-2 items-center">
        <button disabled={pending || !primary.allowed} onClick={() => run(primary)} className="min-h-12 px-5 rounded-sm bg-primary text-white font-medium transition-opacity duration-150 hover:opacity-90 disabled:opacity-40">{primary.label}</button>
        {rest.map((a) => (
          <button key={a.type} disabled={pending || !a.allowed} onClick={() => run(a)} className="min-h-12 px-4 rounded-sm bg-overlay text-sm transition-colors duration-150 hover:bg-line disabled:opacity-40">{a.label}</button>
        ))}
      </div>
      {!primary.allowed && <p className="text-sm text-muted mt-2">The next step belongs to another role. Sign in as that role to continue the hand-off.</p>}
      <div aria-live="polite">{err && <p role="alert" className="text-danger text-sm mt-2">{err}</p>}{ok && <p className="text-done text-sm mt-2">{ok}</p>}{warn.length > 0 && <ul role="status" className="mt-2 list-disc pl-5 text-sm text-warn">{warn.map((w) => <li key={w}>{w}</li>)}</ul>}</div>
    </div>
  );
}
