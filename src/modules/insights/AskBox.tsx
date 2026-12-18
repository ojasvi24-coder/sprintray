"use client";
import { useState } from "react";
import { btnPrimary, btnSecondary } from "@/components/ui";
import { MetricCard } from "./MetricCard";
import type { MetricResult } from "./metrics";

export function AskBox({ examples }: { examples: string[] }) {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<{ metric: MetricResult | null; message: string } | null>(null);
  const [err, setErr] = useState("");

  async function ask(text: string) {
    if (!text.trim()) return;
    setBusy(true); setErr("");
    try {
      const res = await fetch("/api/v1/insights/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question: text }) });
      const body = await res.json();
      if (!res.ok) setErr(body.error ?? "Something went wrong."); else setAnswer(body);
    } catch { setErr("Could not reach the server."); }
    setBusy(false);
  }

  return (
    <section aria-labelledby="ask-t" className="rounded-lg border border-line bg-raised p-5 shadow-card">
      <h2 id="ask-t" className="font-medium">Ask your data</h2>
      <p className="mt-1 text-sm text-muted">Answers come from a fixed set of practice metrics. Nothing here writes or runs database queries from your words.</p>
      <form onSubmit={(e) => { e.preventDefault(); void ask(q); }} className="mt-3 flex flex-wrap gap-2">
        <label className="sr-only" htmlFor="ask-q">Question</label>
        <input id="ask-q" value={q} onChange={(e) => setQ(e.target.value)} maxLength={300} placeholder="What is our no-show rate?" className="min-h-11 min-w-0 flex-1 rounded-sm border border-line bg-canvas px-3 text-sm" />
        <button type="submit" className={btnPrimary} disabled={busy}>{busy ? "Looking" : "Ask"}</button>
      </form>
      <div className="mt-3 flex flex-wrap gap-2" aria-label="Example questions">
        {examples.map((e) => <button key={e} type="button" className={`${btnSecondary} text-xs`} onClick={() => { setQ(e); void ask(e); }}>{e}</button>)}
      </div>
      <div aria-live="polite" className="mt-4">
        {err && <p className="text-sm text-danger">{err}</p>}
        {answer && (answer.metric ? <MetricCard m={answer.metric} /> : <p className="text-sm">{answer.message}</p>)}
      </div>
    </section>
  );
}
