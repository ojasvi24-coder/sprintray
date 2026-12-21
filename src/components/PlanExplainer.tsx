"use client";
import { useState } from "react";
import { consentDemoAction } from "@/app/(app)/patients/[id]/explain/actions";
import { LANGS, UI, describeProcedure, type Lang, type Level } from "@/domain/planExplain";
import { usd } from "@/domain/money";
import { AiDraftBadge, DemoDataNote } from "./AiLabel";
import { Card, btnPrimary, btnSecondary } from "./ui";

interface Item { id: string; tooth: string | null; label: string; feeCents: number; planCents: number | null; youCents: number }

function amt(tpl: string, v: string) {
  const [a, b] = tpl.split("{amt}");
  return <>{a}<strong>{v}</strong>{b}</>;
}

export function PlanExplainer({ patientId, first, items, showMoney }: { patientId: string; first: string; items: Item[]; showMoney: boolean }) {
  const [lang, setLang] = useState<Lang>("en");
  const [level, setLevel] = useState<Level>("simple");
  const [done, setDone] = useState(false);
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const t = UI[lang];
  const sum = items.reduce((a, i) => ({ fee: a.fee + i.feeCents, plan: a.plan + (i.planCents ?? 0), you: a.you + i.youCents }), { fee: 0, plan: 0, you: 0 });
  return (
    <div lang={lang} className="mt-4 grid gap-4">
      <div className="flex flex-wrap items-center gap-4 rounded-md border border-line bg-surface p-3 shadow-card">
        <div role="group" aria-label={t.lang} className="flex items-center gap-1"><span className="mr-1 text-sm text-muted">{t.lang}</span>{LANGS.map((l) => <button key={l.id} type="button" lang={l.id} aria-pressed={lang === l.id} onClick={() => setLang(l.id)} className={`min-h-11 rounded-sm px-3 text-sm ${lang === l.id ? "bg-primary text-white" : "bg-overlay hover:bg-line"}`}>{l.label}</button>)}</div>
        <div role="group" aria-label={t.level} className="flex items-center gap-1"><span className="mr-1 text-sm text-muted">{t.level}</span>{(["simple", "standard"] as Level[]).map((l) => <button key={l} type="button" aria-pressed={level === l} onClick={() => setLevel(l)} className={`min-h-11 rounded-sm px-3 text-sm ${level === l ? "bg-primary text-white" : "bg-overlay hover:bg-line"}`}>{t[l]}</button>)}</div>
        <button type="button" className={`${btnSecondary} ml-auto`} onClick={() => { void navigator.clipboard?.writeText(window.location.href); setCopied(true); }}>{copied ? t.copied : t.share}</button>
      </div>
      <Card title={<>{t.title}, {first}</>} aside={<AiDraftBadge />}>
        <p className="text-sm">{t.intro}</p>
        {items.length === 0 && <p className="mt-3 text-sm text-muted">{t.empty}</p>}
        <ol className="mt-3 grid gap-3">
          {items.map((i, n) => (
            <li key={i.id} className="flex gap-3 rounded-sm border border-line p-3" style={{ animation: "page-in 300ms var(--ease) both", animationDelay: `${n * 60}ms` }}>
              <svg aria-hidden viewBox="0 0 48 56" className="size-12 shrink-0 text-primary" fill="currentColor" fillOpacity="0.12" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
                <path className="tooth-pulse" d="M24 6c-7-5-17-2-17 8 0 8 3 11 4 19 1 8 3 17 6 17 3 0 2-9 7-9s4 9 7 9c3 0 5-9 6-17 1-8 4-11 4-19 0-10-10-13-17-8z" />
              </svg>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{i.label}{i.tooth ? <span className="font-normal text-muted"> · {t.tooth} {i.tooth}</span> : null}</p>
                <p className="mt-1 text-sm">{describeProcedure(i.label, lang, level)}</p>
                {showMoney && <p className="mt-1 text-sm text-muted">{t.fee} {usd(i.feeCents)}{i.planCents !== null && <> · {t.plan} {usd(i.planCents)}</>} · {t.you} {usd(i.youCents)}</p>}
              </div>
            </li>
          ))}
        </ol>
        {showMoney && items.length > 0 && (
          <div className="mt-4 rounded-sm bg-overlay p-3 text-sm" aria-live="polite">
            <p className="font-medium">{t.total}: {usd(sum.fee)}</p>
            <div className="mt-2 h-3 overflow-hidden rounded-full bg-surface" role="img" aria-label={`${t.planPays.replace("{amt}", usd(sum.plan))} ${t.youPay.replace("{amt}", usd(sum.you))}`}>
              <div className="h-full bg-done transition-[width] duration-700" style={{ width: `${sum.fee ? Math.min(100, (sum.plan / sum.fee) * 100) : 0}%` }} />
            </div>
            <p className="mt-2">{amt(t.planPays, usd(sum.plan))} {amt(t.youPay, usd(sum.you))}</p>
            <p className="mt-1 text-xs text-muted">{t.note}</p>
          </div>
        )}
        {items.length > 0 && <div className="mt-4">
          {done ? <p role="status" className="text-sm text-done">{t.consented}</p> : <button type="button" className={btnPrimary} onClick={async () => { const r = await consentDemoAction(patientId); if (r.ok) setDone(true); else setErr(r.error); }}>{t.consent}</button>}
          {err && <p role="alert" className="mt-2 text-sm text-danger">{err}</p>}
        </div>}
        <p className="mt-3 text-xs text-muted">{t.check}</p>
        <DemoDataNote />
      </Card>
    </div>
  );
}
