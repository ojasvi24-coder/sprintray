"use client";
import Link from "next/link";
import { useState } from "react";
import { aiDecisionAction } from "@/app/(app)/ai-actions";
import { claimRisk } from "@/domain/claimRisk";
import { AiDraftBadge, DemoDataNote } from "./AiLabel";
import { Confetti } from "./Confetti";
import { attachAction, decideAppealAction, draftNarrativeAction, draftAppealAction, insurancePaymentAction, saveNarrativeAction, submitClaimAction, surfacesAction } from "@/app/(app)/claims/actions";
import type { Issue } from "@/domain/claimRules";
import { usd } from "@/domain/money";
import { friendlyInstant } from "@/domain/time";
import { useAction } from "./useAction";
import { Badge, Card, DemoBadge, btnPrimary, btnSecondary } from "./ui";

interface Line { id: string; procedureCode: string; label: string; tooth: string | null; surfaces: string; feeCents: number }
interface Props {
  id: string; patientId: string; status: string; narrative: string; rejectReason: string | null; appealDraft: string | null; reference: string | null;
  lines: Line[]; attachments: string[]; issues: Issue[];
  suggestion: { id: string; output: { letter: string; missing: string[] }; version: string } | null; canWrite: boolean;
  /** The dentist writes and signs the narrative and attaches records. Front desk sends the claim and posts payments. */
  canClinical: boolean; signedBy: string | null; signedAt: string | null;
  payment: { amountCents: number; at: string; claimBalanceCents: number } | null; accountBalanceCents: number; tz: string;
}
const ATTACH_LABEL: Record<string, string> = { xray: "X-ray", perio_chart: "Perio chart" };

export function ClaimWorkspace(p: Props) {
  const { pending, error, run } = useAction();
  const [narrative, setNarrative] = useState(p.narrative);
  const [hint, setHint] = useState<string[]>([]);
  const [cited, setCited] = useState<{ text: string; source: string }[]>([]);
  const [chartTeeth, setChartTeeth] = useState<{ tooth: string; shown: string }[]>([]);
  const [walk, setWalk] = useState<number | null>(null);
  const open = p.status === "draft" || p.status === "rejected";
  const write = p.canWrite && open;
  const clinical = p.canClinical && open;
  // The same problem on two lines is one problem to fix.
  const issues = p.issues.filter((i, n, all) => all.findIndex((o) => o.message === i.message && o.fix === i.fix) === n);
  const blockers = issues.filter((i) => i.severity === "block");
  const risk = claimRisk(issues, p.status, p.rejectReason);
  const steps = issues.filter((i) => i.action); // the things a person can fix from here
  const drafted = async () => { const r = await draftNarrativeAction(p.id, narrative); if (r.ok) { setNarrative(r.text); setHint(r.missing); setCited(r.cited); setChartTeeth(r.chartTeeth); } };
  const decide = (outcome: "accepted" | "rejected") => { void aiDecisionAction({ feature: "claim-shield", outcome, mode: "fallback", ref: p.id }); if (outcome === "rejected") { setCited([]); } };

  return (
    <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
      {error && <p role="alert" className="lg:col-span-2 rounded-sm border border-danger px-3 py-2 text-sm text-danger">{error}</p>}
      <div className="grid gap-5 content-start">
        <Card title="Lines">
          <ul className="divide-y divide-line">
            {p.lines.map((l) => (
              <li key={l.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                <span>{l.procedureCode} {l.label}{l.tooth ? `, tooth ${l.tooth}` : ""}</span>
                <span className="flex items-center gap-2">
                  {issues.some((i) => i.action === "surfaces") && clinical && (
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
          <textarea id="narr" value={narrative} onChange={(e) => { setNarrative(e.target.value); setHint([]); setChartTeeth([]); }} readOnly={!clinical} rows={4} className="mt-1 w-full rounded-sm border border-line bg-raised p-3 text-sm" />
          {clinical && <button type="button" className={`${btnSecondary} mt-2 mr-2`} disabled={pending} onClick={drafted}>Draft from chart</button>}
          {clinical && <button className={`${btnSecondary} mt-2`} disabled={pending || narrative === p.narrative} onClick={() => run(async () => { const r = await saveNarrativeAction(p.id, narrative); if (r.ok) { setHint([]); setChartTeeth([]); if (cited.length) { decide("accepted"); setCited([]); } } return r; })}>Save and sign narrative</button>}
          {hint.length > 0 && <ul className="mt-2 text-xs text-muted list-disc pl-5">{hint.map((h) => { const t = chartTeeth.find((x) => h.includes(`tooth ${x.shown}.`)); return <li key={h}>{h}{t && <> <Link className="ml-1 inline-flex min-h-9 items-center rounded-sm border border-line bg-overlay px-2 text-fg no-underline hover:border-link" href={`/patients/${p.patientId}?tooth=${t.tooth}&back=${encodeURIComponent(`/claims/${p.id}`)}`}>Chart tooth {t.shown}</Link></>}</li>; })}</ul>}
          {cited.length > 0 && (
            <div className="mt-3 rounded-sm border border-line bg-raised p-3 text-sm" data-testid="narrative-citations">
              <p className="flex flex-wrap items-center gap-2"><AiDraftBadge /> <span className="text-muted">Built only from charted facts. A dentist reviews, edits and signs it.</span></p>
              <ol className="mt-2 grid gap-2">{cited.map((c, n) => <li key={n}>{c.text} <sup className="text-link">[{n + 1}]</sup></li>)}</ol>
              <p className="mt-2 text-xs text-muted">Sources</p>
              <ol className="list-decimal pl-5 text-xs text-muted">{cited.map((c, n) => <li key={n}>{c.source}</li>)}</ol>
              <button type="button" className={`${btnSecondary} mt-2`} onClick={() => decide("rejected")}>Dismiss draft</button>
              <div className="mt-2"><DemoDataNote /></div>
            </div>
          )}
          {p.signedBy && p.narrative && <p className="mt-2 text-xs text-muted" data-testid="narrative-signed">Signed by {p.signedBy}{p.signedAt ? `, ${friendlyInstant(p.signedAt, p.tz)}` : ""}.</p>}
          {!clinical && open && <p className="mt-2 text-xs text-muted">The dentist writes and signs the narrative and attaches records. Switch to the dentist role to do that.</p>}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {p.attachments.map((a) => <Badge key={a} tone="ok">{ATTACH_LABEL[a] ?? a} attached (sample)</Badge>)}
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
        <Card title="Denial risk" aside={<AiDraftBadge kind="estimate" />}>
          <div role="img" aria-label={`Denial risk ${risk.level}`} className="flex gap-1" data-testid="risk-meter" data-level={risk.level}>
            {(["low", "medium", "high"] as const).map((l, n) => <span key={l} className={`h-2 flex-1 rounded-full transition-colors duration-300 ${n <= ["low", "medium", "high"].indexOf(risk.level) ? (risk.level === "high" ? "bg-danger" : risk.level === "medium" ? "bg-warn" : "bg-done") : "bg-line"}`} />)}
          </div>
          <p className="mt-2 text-sm font-medium">{risk.headline}</p>
          {risk.reasons.length > 0 && <ul className="mt-1 list-disc pl-5 text-sm text-muted">{risk.reasons.map((r) => <li key={r.text}>{r.text}. {r.fix}</li>)}</ul>}
          {open && steps.length > 0 && walk === null && <button type="button" className={`${btnPrimary} mt-3 w-full`} onClick={() => setWalk(0)}>Fix all ({steps.length})</button>}
          {walk !== null && steps[walk] && (
            <div className="mt-3 rounded-sm border border-line bg-raised p-3 text-sm" role="group" aria-label={`Fix step ${walk + 1} of ${steps.length}`}>
              <p className="text-xs text-muted">Step {walk + 1} of {steps.length}</p>
              <p className="mt-1 font-medium">{steps[walk].message}</p>
              <p className="text-muted">{steps[walk].fix}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {clinical && (steps[walk].action === "xray" || steps[walk].action === "perio_chart") && <button type="button" className={btnPrimary} disabled={pending} onClick={() => { run(() => attachAction(p.id, steps[walk].action as "xray" | "perio_chart")); setWalk(steps.length > 1 ? Math.min(walk, steps.length - 2) : null); /* the fixed item leaves the list, so the same position is the next item */ }}>Attach sample {steps[walk].action === "xray" ? "X-ray" : "perio chart"}</button>}
                {clinical && steps[walk].action === "narrative" && <button type="button" className={btnPrimary} disabled={pending} onClick={async () => { await drafted(); document.getElementById("narr")?.focus(); }}>Draft the narrative</button>}
                {clinical && steps[walk].action === "surfaces" && <button type="button" className={btnPrimary} onClick={() => document.querySelector<HTMLInputElement>("input[maxlength='5']")?.focus()}>Go to the surface box</button>}
                {!clinical && <span className="text-muted">Needs the dentist.</span>}
                <button type="button" className={btnSecondary} onClick={() => setWalk(walk + 1 < steps.length ? walk + 1 : null)}>{walk + 1 < steps.length ? "Skip to next" : "Finish"}</button>
              </div>
            </div>
          )}
        </Card>
        {p.canWrite && (p.status === "submitted" || p.status === "accepted") && (
          <Card title="Post insurance payment">
            <form action={(data) => run(async () => { const dollars = Number(String(data.get("amount") ?? "").replace(/[$,\s]/g, "")); return insurancePaymentAction({ claimId: p.id, amountCents: Number.isFinite(dollars) ? Math.round(dollars * 100) : NaN }); })} className="grid gap-2">
              <label className="text-sm">Amount the carrier paid ($)<input name="amount" inputMode="decimal" required placeholder="0.00" className="mt-1 block w-full min-h-11 rounded-sm border border-line bg-raised px-3" /></label>
              <button className={btnPrimary} disabled={pending}>Post payment and mark paid</button>
              <p className="text-xs text-muted">Adds a credit to the patient ledger and moves the claim to Paid.</p>
            </form>
          </Card>
        )}
        {p.status === "paid" && <Confetti onceKey={`paid-${p.id}`} />}
        {p.status === "paid" && (
          <Card title="Payment">
            <p className="text-sm"><Badge tone="ok">Paid</Badge> <span className="text-muted">Posted to the patient ledger.</span></p>
            {p.payment ? (
              <dl className="mt-3 grid grid-cols-[1fr_auto] gap-y-1 text-sm" data-testid="claim-payment">
                <dt className="text-muted">Insurance paid</dt><dd className="tabular-nums">{usd(p.payment.amountCents)}</dd>
                <dt className="text-muted">Paid on</dt><dd>{friendlyInstant(p.payment.at, p.tz)}</dd>
                <dt className="text-muted">Left on this claim for the patient</dt><dd className="tabular-nums">{usd(Math.max(0, p.payment.claimBalanceCents))}</dd>
                <dt className="font-medium">Patient account balance</dt><dd className="font-medium tabular-nums">{usd(p.accountBalanceCents)}</dd>
              </dl>
            ) : <p className="mt-2 text-sm text-muted">No payment amount is on file for this claim.</p>}
          </Card>
        )}
        <Card title="Claim Shield">
          {!open && <p className="text-sm"><Badge tone={p.status === "paid" ? "ok" : "info"}>{p.status === "paid" ? "Paid" : "Sent"}</Badge>{p.reference && <span className="ml-2 text-muted">Reference {p.reference} (demo clearinghouse)</span>}</p>}
          {open && issues.length === 0 && <p className="text-sm"><Badge tone="ok">No problems found</Badge></p>}
          <ul className="grid gap-3">
            {issues.map((i, n) => (
              <li key={n} className="rounded-sm border border-line bg-raised p-3 text-sm">
                <Badge tone={i.severity === "block" ? "error" : "warn"}>{i.severity === "block" ? "Must fix" : "Check"}</Badge>
                <p className="mt-1 font-medium">{i.message}</p>
                <p className="text-muted">{i.fix}</p>
                {!i.action && <Link className="mt-2 inline-flex min-h-9 items-center rounded-sm border border-line bg-overlay px-2 text-fg no-underline hover:border-link" href={`/patients/${p.patientId}`}>Open the patient chart</Link>}
                {clinical && (i.action === "xray" || i.action === "perio_chart") && (
                  <button className={`${btnSecondary} mt-2`} disabled={pending} onClick={() => run(() => attachAction(p.id, i.action as "xray" | "perio_chart"))}>Attach sample {i.action === "xray" ? "X-ray" : "perio chart"}</button>
                )}
                {clinical && i.action === "narrative" && <button className={`${btnSecondary} mt-2`} onClick={() => document.getElementById("narr")?.focus()}>Write narrative</button>}
                {!clinical && open && (i.action === "xray" || i.action === "perio_chart" || i.action === "narrative" || i.action === "surfaces") && <p className="mt-2 text-xs text-muted">Needs the dentist.</p>}
              </li>
            ))}
          </ul>
          {write && (
            <button className={`${btnPrimary} mt-3 w-full`} disabled={pending || blockers.length > 0} onClick={() => run(() => submitClaimAction(p.id))}>
              {blockers.length ? `Fix ${blockers.length} before sending` : p.status === "rejected" ? "Resubmit (demo)" : "Submit claim (demo)"}
            </button>
          )}
          {!p.canWrite && <p className="mt-2 text-sm text-muted">Front desk sends the claim and posts payments. Read only for your role.</p>}
        </Card>
      </aside>
    </div>
  );
}
