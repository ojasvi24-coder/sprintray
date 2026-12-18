"use client";
import { Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AiChip, btnPrimary, btnSecondary } from "@/components/ui";

interface Line { who: "patient" | "bot"; text: string; note?: string }
const field = "mt-1 block w-full min-h-11 rounded-sm border border-line bg-raised px-3";

export function PortalChat() {
  const [lines, setLines] = useState<Line[]>([{ who: "bot", text: "Hi. I can answer questions about the practice, and with a quick verification I can show your own visits or send a request to the front desk." }]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [verified, setVerified] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [lines]);

  async function verify(f: FormData) {
    setVerifyMsg(null);
    const res = await fetch("/api/v1/portal/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lastName: f.get("lastName"), birthDate: f.get("birthDate") }) });
    const b = await res.json().catch(() => ({}));
    if (res.ok) { setVerified(true); setLines((l) => [...l, { who: "bot", text: "Thanks, you are verified for the next 30 minutes. Ask to see your visits, request an appointment, or ask to reschedule." }]); }
    else setVerifyMsg(b.error ?? "Could not verify.");
  }
  async function send(text: string) {
    const q = text.trim();
    if (!q || busy) return;
    setDraft(""); setBusy(true);
    const transcript = lines.slice(-12).map((l) => ({ who: l.who, text: l.text }));
    setLines((l) => [...l, { who: "patient", text: q }]);
    try {
      const res = await fetch("/api/v1/portal/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: q, transcript }) });
      const b = await res.json();
      if (!res.ok) throw new Error(b.error ?? "Something went wrong.");
      setVerified(b.verified);
      setLines((l) => [...l, { who: "bot", text: b.text, note: b.escalated ? "Sent to the front desk with this conversation." : b.requested ? "Request sent to the front desk. Not confirmed yet." : b.source ? `Source: ${b.source}` : undefined }]);
    } catch (e) { setLines((l) => [...l, { who: "bot", text: e instanceof Error ? e.message : "Something went wrong." }]); }
    finally { setBusy(false); }
  }

  return (
    <section aria-label="Chat" className="mt-6 rounded-md border border-line bg-surface shadow-card">
      <div className="max-h-[50vh] min-h-48 space-y-3 overflow-y-auto p-4" aria-live="polite">
        {lines.map((l, i) => l.who === "patient"
          ? <p key={i} className="ml-10 rounded-md bg-primary/15 px-3 py-2 text-sm">{l.text}</p>
          : <div key={i} className="space-y-1"><AiChip /><p className="whitespace-pre-wrap text-sm">{l.text}</p>{l.note && <p className="text-xs text-muted">{l.note}</p>}</div>)}
        <div ref={end} />
      </div>
      <div className="flex flex-wrap gap-2 border-t border-line px-4 pt-3">
        {["What are your office hours?", "What is the cancellation policy?", "I would like an appointment", "Talk to a person"].map((s) => <button key={s} className={btnSecondary} onClick={() => send(s)}>{s}</button>)}
      </div>
      <form className="flex items-end gap-2 p-4" onSubmit={(e) => { e.preventDefault(); void send(draft); }}>
        <label className="flex-1 text-sm">Your message<input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={500} className={field} /></label>
        <button className={btnPrimary} disabled={busy || !draft.trim()} aria-label="Send message"><Send aria-hidden className="size-4" /></button>
      </form>
      <details className="border-t border-line px-4 py-3" open={!verified}>
        <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium">{verified ? "You are verified" : "Verify to see your own visits"}</summary>
        {!verified && (
          <form onSubmit={(e) => { e.preventDefault(); void verify(new FormData(e.currentTarget)); }} className="mt-2 grid gap-3 sm:grid-cols-2">
            <label className="text-sm">Last name<input name="lastName" required autoComplete="family-name" className={field} /></label>
            <label className="text-sm">Birth date<input name="birthDate" type="date" required autoComplete="bday" className={field} /></label>
            <div className="sm:col-span-2"><button className={btnSecondary}>Verify</button>{verifyMsg && <p role="alert" className="mt-2 text-sm text-danger">{verifyMsg}</p>}</div>
            <p className="text-xs text-muted sm:col-span-2">Demo only: this simple check uses last name and birth date of a fictional patient. A real portal needs stronger verification.</p>
          </form>
        )}
      </details>
    </section>
  );
}
