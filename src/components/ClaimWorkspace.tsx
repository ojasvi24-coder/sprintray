"use client";
import { useState } from "react";
import { attachAction, decideAppealAction, draftNarrativeAction, draftAppealAction, insurancePaymentAction, saveNarrativeAction, submitClaimAction, surfacesAction } from "@/app/(app)/claims/actions";
import type { Issue } from "@/domain/claimRules";
import { usd } from "@/domain/money";
import { useAction } from "./useAction";
import { Badge, Card, DemoBadge, btnPrimary, btnSecondary } from "./ui";

interface Line { id: string; procedureCode: string; label: string; tooth: string | null; surfaces: string; feeCents: number }
interface Props {
  id: string; status: string; narrative: string; rejectReason: string | null; appealDraft: string | null; reference: string | null;
  lines: Line[]; attachments: string[]; issues: Issue[];
  suggestion: { id: string; output: { letter: string; missing: string[] }; version: string } | null; canWrite: boolean;
}

export function ClaimWorkspace(p: Props) {
  const { pending, error, run } = useAction();
  const [narrative, setNarrative] = useState(p.narrative);
  const [hint, setHint] = useState<string[]>([]);
  const open = p.status === "draft" || p.status === "rejected";
  const write = p.canWrite && open;
  const blockers = p.issues.filter((i) => i.severity === "block");

  return (
    <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="grid gap-5 content-start">
        <Card title="Lines">
          <ul className="divide-y divide-line">
            {p.lines.map((l) => (
              <li key={l.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                <span>{l.procedureCode} {l.label}{l.tooth ? `, tooth ${l.tooth}` : ""}</span>
                <span className="flex items-center gap-2">
                  {p.issues.some((i) => i.action === "surfaces") && write && (
                    <label className="text-sm text-muted">Surface <input defaultValue={l.surfaces} maxLength={5} onBlur={(e) => run(() => surfacesAction(p.id, l.id, e.target.value))} className="ml-1 w-16 min-h-11 rounded-sm border border-line bg-raised px-2 uppercase" /></label>
                  )}
                  {usd(l.feeCents)}
                </span>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Narrative and records">
          <label htmlFor="narr" className="text-sm text-muted">Clinical narrative</label>
          <textarea id="narr" value={narrative} onChange={(e) => setNarrative(e.target.value)} readOnly={!write} rows={4} className="mt-1 w-full rounded-sm border border-line bg-raised p-3 text-sm" />
          {write && <button type="button" className={`${btnSecondary} mt-2 mr-2`} disabled={pending} onClick={async () => { const r = await draftNarrativeAction(p.id, narrative); if (r.ok) { setNarrative(r.text); setHint(r.missing); } }}>Draft from chart</button>}
          {write && <button className={`${btnSecondary} mt-2`} disabled={pending || narrative === p.narrative} onClick={() => run(() => saveNarrativeAction(p.id, narrative))}>Save narrative</button>}
          {hint.length > 0 && <ul className="mt-2 text-xs text-muted list-disc pl-5">{hint.map((h) => <li key={h}>{h}</li>)}</ul>}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {p.attachments.map((a) => <Badge key={a} tone="ok">{a.replace("_", " ")} attached (sample)</Badge>)}
            {p.attachments.length === 0 && <span className="text-sm text-muted">No records attached.</span>}
          </div>
        </Card>

        {p.status === "rejected" && (
          <Card title="Appeal" aside={<DemoBadge />}>
            <p className="text-sm text-danger">Denied: {p.rejectReason ?? "no reason given"}</p>
            {p.appealDraft && !p.suggestion && <><p className="text-sm text-muted mt-2">Accepted letter</p><pre className="mt-1 whitespace-pre-wrap font-sans text-sm rounded-sm bg-raised p-3">{p.appealDraft}</pre></>}
            {p.suggestion ? (
              <div className="mt-2">
                <p className="text-sm text-warn font-medium">Assistive suggestion, provider review required.</p>
                <pre className="mt-1 whitespace-pre-wrap font-sans text-sm rounded-sm bg-raised p-3">{p.suggestion.output.letter}</pre>
                {p.suggestion.output.missing.length > 0 && <p className="text-sm text-muted mt-1">Still missing: {p.suggestion.output.missing.join(", ")}.</p>}
                <p className="text-xs text-muted mt-1">Template {p.suggestion.version}</p>
                {p.canWrite && (
                  <div className="mt-2 flex gap-2">
                    <button className={btnPrimary} disabled={pending} onClick={() => run(() => decideAppealAction(p.suggestion!.id, true))}>Accept draft</button>
                    <button className={btnSecondary} disabled={pending} onClick={() => run(() => decideAppealAction(p.suggestion!.id, false))}>Reject</button>
                  </div>
                )}
              </div>
            ) : p.canWrite && <button className={`${btnSecondary} mt-2`} disabled={pending} onClick={() => run(() => draftAppealAction(p.id))}>Draft appeal letter</button>}
          </Card>
        )}
      </div>

      <aside className="grid gap-5 content-start">
        {p.canWrite && (p.status === "submitted" || p.status === "accepted") && (
          <Card title="Post insurance payment">
            <form action={(data) => run(async () => { const dollars = Number(String(data.get("amount") ?? "").replace(/[$,\s]/g, "")); return insurancePaymentAction({ claimId: p.id, amountCents: Number.isFinite(dollars) ? Math.round(dollars * 100) : NaN }); })} className="grid gap-2">
              <label className="text-sm">Amount the carrier paid ($)<input name="amount" inputMode="decimal" required placeholder="0.00" className="mt-1 block w-full min-h-11 rounded-sm border border-line bg-raised px-3" /></label>
              <button className={btnPrimary} disabled={pending}>Post payment and mark paid</button>
              <p className="text-xs text-muted">Adds a credit to the patient ledger and moves the claim to Paid.</p>
            </form>
            {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
          </Card>
        )}
        {p.status === "paid" && <Card title="Payment"><p className="text-sm"><Badge tone="ok">Paid</Badge> <span className="text-muted">Posted to the patient ledger.</span></p></Card>}
        <Card title="Claim Shield">
          {!open && <p className="text-sm"><Badge tone="info">Sent</Badge>{p.reference && <span className="ml-2 text-muted">Reference {p.reference} (demo clearinghouse)</span>}</p>}
          {open && p.issues.length === 0 && <p className="text-sm"><Badge tone="ok">No problems found</Badge></p>}
          <ul className="grid gap-3">
            {p.issues.map((i, n) => (
              <li key={n} className="rounded-sm border border-line bg-raised p-3 text-sm">
                <Badge tone={i.severity === "block" ? "error" : "warn"}>{i.severity === "block" ? "Must fix" : "Check"}</Badge>
                <p className="mt-1 font-medium">{i.message}</p>
                <p className="text-muted">{i.fix}</p>
                {write && (i.action === "xray" || i.action === "perio_chart") && (
                  <button className={`${btnSecondary} mt-2`} disabled={pending} onClick={() => run(() => attachAction(p.id, i.action as "xray" | "perio_chart"))}>Attach sample {i.action === "xray" ? "X-ray" : "perio chart"}</button>
                )}
                {write && i.action === "narrative" && <button className={`${btnSecondary} mt-2`} onClick={() => document.getElementById("narr")?.focus()}>Write narrative</button>}
              </li>
            ))}
          </ul>
          {write && (
            <button className={`${btnPrimary} mt-3 w-full`} disabled={pending || blockers.length > 0} onClick={() => run(() => submitClaimAction(p.id))}>
              {blockers.length ? `Fix ${blockers.length} before sending` : p.status === "rejected" ? "Resubmit (demo)" : "Submit claim (demo)"}
            </button>
          )}
          {!p.canWrite && <p className="mt-2 text-sm text-muted">Read only for your role.</p>}
          {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
        </Card>
      </aside>
    </div>
  );
}
