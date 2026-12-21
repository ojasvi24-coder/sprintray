"use client";
import { Send, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AiChip, Badge, btnPrimary, btnSecondary } from "@/components/ui";
import { useToast } from "@/ui/toast";

interface Citation { label: string; href?: string }
interface ProposalView { id: string; summary: string; state: "open" | "working" | "approved" | "rejected" | "error"; error?: string }
interface Turn { role: "user" | "assistant"; mode?: "mock" | "live"; text: string; tools?: { name: string; status: string }[]; citations?: Citation[]; proposals?: ProposalView[]; guard?: string; error?: boolean }

const KEY = "sp_copilot_v1";
const TOOL_WORDS: Record<string, string> = {
  find_schedule_gaps: "Checked schedule gaps", todays_schedule: "Read the schedule", open_treatment_plans: "Read treatment plans", unpaid_balances: "Read balances", cases_and_printers: "Read cases and printers",
  summarize_case_timeline: "Read a case timeline", practice_policy: "Searched practice documents", search_patients: "Searched patients", propose_booking: "Drafted a booking", draft_patient_message: "Drafted a message",
};
const SUGGESTIONS = ["Show tomorrow's gaps", "Who has an unpaid balance?", "Which cases are with the lab?", "What is the cancellation policy?", "List open treatment plans"];

export function CopilotPanel({ onClose, initialMode = "mock" }: { onClose: () => void; initialMode?: "mock" | "live" }) {
  const [turns, setTurns] = useState<Turn[]>(() => { try { return JSON.parse(sessionStorage.getItem(KEY) ?? "[]"); } catch { return []; } });
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"mock" | "live">(initialMode);
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const toast = useToast();

  useEffect(() => { sessionStorage.setItem(KEY, JSON.stringify(turns.slice(-30))); end.current?.scrollIntoView({ block: "end" }); }, [turns]);
  useEffect(() => { input.current?.focus(); }, []);

  const patchLast = (f: (t: Turn) => Turn) => setTurns((all) => all.map((t, i) => (i === all.length - 1 ? f(t) : t)));

  async function send(text: string) {
    const q = text.trim();
    if (!q || busy) return;
    setDraft(""); setBusy(true);
    const history = [...turns, { role: "user" as const, text: q }];
    setTurns([...history, { role: "assistant", text: "", tools: [] }]);
    try {
      const res = await fetch("/api/v1/copilot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: history.slice(-12).map((t) => ({ role: t.role, content: t.text })) }) });
      if (!res.ok || !res.body) throw new Error(res.status === 429 ? "Too many requests. Wait a minute." : "The assistant is not available.");
      const reader = res.body.getReader(), dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n"); buf = lines.pop() ?? "";
        for (const line of lines.filter(Boolean)) {
          const e = JSON.parse(line);
          if (e.type === "tool") patchLast((t) => ({ ...t, tools: [...(t.tools ?? []), { name: e.name, status: e.status }] }));
          else if (e.type === "text") patchLast((t) => ({ ...t, text: t.text + e.text }));
          else if (e.type === "citations") patchLast((t) => ({ ...t, citations: e.items }));
          else if (e.type === "proposal") patchLast((t) => ({ ...t, proposals: [...(t.proposals ?? []), { id: e.proposal.id, summary: e.proposal.summary, state: "open" }] }));
          else if (e.type === "guard") patchLast((t) => ({ ...t, guard: e.kind }));
          else if (e.type === "done") { setMode(e.mode); patchLast((t) => ({ ...t, mode: e.mode })); }
          else if (e.type === "error") patchLast((t) => ({ ...t, text: e.message, error: true }));
        }
      }
    } catch (err) {
      patchLast((t) => ({ ...t, text: err instanceof Error ? err.message : "Something went wrong.", error: true }));
    } finally { setBusy(false); }
  }

  async function decide(id: string, accept: boolean) {
    const set = (state: ProposalView["state"], error?: string) => setTurns((all) => all.map((t) => ({ ...t, proposals: t.proposals?.map((p) => (p.id === id ? { ...p, state, error } : p)) })));
    set("working");
    const res = await fetch(`/api/v1/copilot/proposals/${id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accept }) });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) { set("error", body.error ?? "Could not complete that."); return; } // shown once, on the card
    set(accept ? "approved" : "rejected");
    toast("success", accept ? "Approved and recorded in the audit log." : "Rejected. Nothing changed.");
  }

  return (
    <aside role="complementary" aria-label="Copilot" className="fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col border-l border-line bg-surface shadow-modal">
      <header className="flex items-center gap-2 border-b border-line px-4 py-3">
        <Sparkles aria-hidden className="size-4 text-link" />
        <h2 className="font-semibold">Copilot</h2>
        <Badge tone="info">{mode === "mock" ? "Demo mode" : "Live model"}</Badge>
        <button className="ml-auto grid size-11 place-items-center rounded-sm hover:bg-overlay" aria-label="Close copilot" onClick={onClose}><X aria-hidden className="size-4" /></button>
      </header>
      <div className="flex-1 space-y-4 overflow-y-auto p-4" aria-live="polite">
        {turns.length === 0 && (
          <div className="text-sm text-muted">
            <p>Ask about the schedule, patients, balances, cases or practice policies. I never diagnose. Anything that changes a record waits for your approval.</p>
            {mode === "mock" ? <p className="mt-2">Demo mode: answers come from a fixed keyword router, not a language model.</p> : <p className="mt-2">Answers come from a language model that can only use the same tools you can. It can be wrong; check the records it links.</p>}
            <div className="mt-4 flex flex-wrap gap-2">{SUGGESTIONS.map((s) => <button key={s} className={btnSecondary} onClick={() => send(s)}>{s}</button>)}</div>
          </div>
        )}
        {turns.map((t, i) => t.role === "user" ? (
          <div key={i} className="ml-8 rounded-md bg-primary/15 px-3 py-2 text-sm">{t.text}</div>
        ) : (
          <div key={i} className="space-y-2">
            <AiChip kind={t.mode === "live" ? "ai" : "template"} />
            {t.tools && t.tools.length > 0 && <p className="flex flex-wrap gap-1.5">{t.tools.map((x, n) => <span key={n} className={`rounded-sm border px-1.5 py-0.5 text-xs ${x.status === "denied" ? "border-danger text-danger" : "border-line text-muted"}`}>{x.status === "denied" ? "Not allowed for your role: " : ""}{TOOL_WORDS[x.name] ?? x.name}</span>)}</p>}
            <p className={`whitespace-pre-wrap text-sm ${t.error ? "text-danger" : ""}`}>{t.text || (busy && i === turns.length - 1 ? "Working" : "")}</p>
            {t.proposals?.map((p) => (
              <div key={p.id} className="rounded-md border border-line bg-raised p-3 text-sm" role="group" aria-label="Proposed action">
                <p className="font-medium">Proposed action <span className="font-normal text-muted">(not done yet)</span></p>
                <p className="mt-1">{p.summary}</p>
                {p.state === "open" || p.state === "working" || p.state === "error" ? (
                  <div className="mt-3 flex gap-2"><button className={btnPrimary} disabled={p.state === "working"} onClick={() => decide(p.id, true)}>Approve</button><button className={btnSecondary} disabled={p.state === "working"} onClick={() => decide(p.id, false)}>Reject</button></div>
                ) : <p className={`mt-2 ${p.state === "approved" ? "text-done" : "text-muted"}`}>{p.state === "approved" ? "Approved. Recorded in the audit log." : "Rejected. Nothing changed."}</p>}
                {p.error && <p role="alert" className="mt-2 text-danger">{p.error}</p>}
              </div>
            ))}
            {t.citations && t.citations.length > 0 && <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted">Records: {t.citations.filter((c) => c.href).map((c, n) => <Link key={n} href={c.href!} className="rounded-full border border-line bg-overlay px-2 py-0.5 text-fg hover:border-link">{c.label}</Link>)}</p>}
            {!t.error && t.text && !t.proposals?.length && /\b(gap|open slot|opening)\b/i.test(t.text) && <p><Link href="/schedule/new" className="inline-flex min-h-9 items-center rounded-sm border border-line px-3 text-xs hover:border-link">Open the booking form</Link></p>}
          </div>
        ))}
        <div ref={end} />
      </div>
      <form className="flex items-end gap-2 border-t border-line p-3" onSubmit={(e) => { e.preventDefault(); void send(draft); }}>
        <label className="sr-only" htmlFor="copilot-input">Message the copilot</label>
        <textarea id="copilot-input" ref={input} rows={2} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(draft); } }} placeholder="Ask about the schedule, balances, cases..." className="min-h-11 flex-1 resize-none rounded-sm border border-line bg-raised px-3 py-2 text-sm" maxLength={2000} />
        <button className={btnPrimary} disabled={busy || !draft.trim()} aria-label="Send"><Send aria-hidden className="size-4" /></button>
      </form>
      <p className="px-4 pb-3 text-xs text-muted">Answers are drafts. Check them before you act. Not medical advice.</p>
    </aside>
  );
}
