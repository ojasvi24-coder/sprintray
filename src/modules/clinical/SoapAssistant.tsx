"use client";
import { Mic, Square } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { signSoapAction } from "@/app/(app)/patients/[id]/actions";
import { AllergyPrompt } from "@/components/AllergyPrompt";
import { missingAllergies } from "@/domain/allergy";
import { useRouter } from "next/navigation";
import { AiChip, btnPrimary, btnSecondary } from "@/components/ui";
import { DemoDataNote } from "@/components/AiLabel";
import { aiDecisionAction } from "@/app/(app)/ai-actions";
import { useToast } from "@/ui/toast";

interface Draft { subjective: string; objective: string; assessment: string; plan: string; unsorted: string; suggestedProcedures: { code: string; label: string; why: string }[] }
type Rec = { start(): void; stop(): void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null; onend: (() => void) | null; continuous: boolean; interimResults: boolean; lang: string };
const speech = () => (typeof window === "undefined" ? null : ((window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec }).SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: new () => Rec }).webkitSpeechRecognition ?? null));
const SAMPLE = "Patient reports sensitivity to cold on the lower right for two weeks. She is allergic to penicillin. Exam shows a deep occlusal filling on tooth 30 with a visible crack. Bitewing radiograph taken. We discussed a crown and she agrees to proceed. Consent was reviewed and questions answered. Schedule the crown prep next week.";
const CONSENT = /\b(consent\w*|agree[sd]?|agreement|accept\w*|decline[sd]?|refus\w*|questions answered|risks? (and|&) benefits)\b/i;
const consentLines = (t: string) => t.replace(/\s+/g, " ").split(/(?<=[.!?])\s+/).filter((x) => CONSENT.test(x));
const area = "mt-1 block w-full min-h-20 rounded-sm border border-line bg-raised px-3 py-2 text-sm";

export function SoapAssistant({ patientId, listedAllergies = [] }: { patientId: string; listedAllergies?: string[] }) {
  const toast = useToast();
  const router = useRouter();
  const [text, setText] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [orig, setOrig] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const rec = useRef<Rec | null>(null);
  const errRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (err) errRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [err]);
  const canDictate = useSyncExternalStore(() => () => {}, () => !!speech(), () => false);

  function dictate() {
    if (listening) { rec.current?.stop(); return; }
    const Ctor = speech(); if (!Ctor) return;
    const r = new Ctor(); r.continuous = true; r.interimResults = false; r.lang = "en-US";
    r.onresult = (e) => setText((t) => `${t} ${Array.from(e.results).map((x) => x[0].transcript).join(" ")}`.trim());
    r.onend = () => setListening(false);
    rec.current = r; r.start(); setListening(true);
  }
  async function make() {
    setBusy(true); setErr(null);
    const res = await fetch("/api/v1/clinical/soap", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ transcript: text }) });
    const b = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setErr(b.error ?? "Could not draft."); return; }
    void aiDecisionAction({ feature: "scribe", outcome: "shown", mode: "fallback", ref: patientId.slice(0, 40) });
    setDraft(b); setOrig(JSON.stringify([b.subjective, b.objective, b.assessment, b.plan]));
  }
  async function sign() {
    if (!draft) return;
    setBusy(true); setErr(null);
    const edited = JSON.stringify([draft.subjective, draft.objective, draft.assessment, draft.plan]) !== orig;
    const r = await signSoapAction({ patientId, subjective: draft.subjective, objective: draft.objective, assessment: draft.assessment, plan: draft.plan, draftWasEdited: edited });
    setBusy(false);
    if (!r.ok) { setErr(r.error); return; }
    toast("success", "Note signed and saved. The signature is in the audit log."); setDraft(null); setText(""); router.refresh();
  }
  const set = (k: keyof Draft) => (e: React.ChangeEvent<HTMLTextAreaElement>) => setDraft((d) => (d ? { ...d, [k]: e.target.value } : d));

  return (
    <section aria-label="Note drafting" className="rounded-md border border-line bg-surface p-4">
      <h2 className="font-medium">Draft a note <AiChip /></h2>
      <p className="mt-1 text-sm text-muted">Dictate or paste what was said. The draft only sorts your words into S, O, A and P. It does not write an assessment. You edit and sign.</p>
      {listening && (
        <div className="mt-3 flex h-10 items-end gap-1 rounded-sm bg-overlay px-3 py-2" role="status" aria-label="Listening">
          {Array.from({ length: 28 }, (_, i) => <span key={i} className="wave w-1 rounded-full bg-primary" style={{ animationDelay: `${(i % 7) * 90}ms`, height: `${30 + ((i * 37) % 60)}%` }} />)}
          <span className="ml-3 self-center text-xs text-muted">Listening. Say what happened in the visit.</span>
        </div>
      )}
      <label className="mt-3 block text-sm">Transcript<textarea value={text} onChange={(e) => setText(e.target.value)} className={area} maxLength={6000} /></label>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {canDictate && <button type="button" className={btnSecondary} onClick={dictate} aria-pressed={listening}>{listening ? <><Square aria-hidden className="size-4" />Stop dictation</> : <><Mic aria-hidden className="size-4" />Dictate</>}</button>}
        <button type="button" className={btnSecondary} onClick={() => setText(SAMPLE)}>Use a sample</button>
        <button type="button" className={btnPrimary} disabled={busy || !text.trim()} onClick={make}>Draft SOAP</button>
        {!canDictate && <span className="text-xs text-muted">Dictation needs a browser with the speech API. Paste text instead.</span>}
      </div>
      {consentLines(text).length > 0 && (
        <div role="note" className="mt-2 rounded-sm border border-line bg-overlay p-2 text-sm"><p className="font-medium">Consent wording heard</p><ul className="mt-1 list-disc pl-5 text-muted">{consentLines(text).map((l) => <li key={l}>{l}</li>)}</ul><p className="mt-1 text-xs text-muted">Flagged by keyword so you can check it. This is not a consent record.</p></div>
      )}
      <div className="mt-1"><DemoDataNote /></div>
      <AllergyPrompt patientId={patientId} labels={missingAllergies([text, draft ? [draft.subjective, draft.objective, draft.assessment, draft.plan].join("\n") : ""], listedAllergies)} canEdit />
      {!draft && err && <p role="alert" className="mt-2 text-sm text-danger">{err}</p>}
      {draft && (
        <div className="mt-4 space-y-3">
          <p className="text-sm"><AiChip /> <span className="text-muted">Draft. Nothing is saved until you sign.</span></p>
          {(["subjective", "objective", "assessment", "plan"] as const).map((k) => (
            <label key={k} className="block text-sm capitalize" style={{ animation: "page-in 320ms var(--ease) both", animationDelay: `${["subjective", "objective", "assessment", "plan"].indexOf(k) * 120}ms` }}>{k}<textarea value={draft[k]} onChange={set(k)} className={area} placeholder={k === "assessment" ? "Clinician to complete" : ""} /></label>
          ))}
          {draft.unsorted && (
            <div className="rounded-sm border border-warn p-3 text-sm">
              <p><strong>Unsorted, assign before signing:</strong> {draft.unsorted}</p>
              <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Assign the unsorted text to a section">
                {(["subjective", "objective", "assessment", "plan"] as const).map((k) => (
                  <button key={k} type="button" className={btnSecondary} onClick={() => setDraft((d) => (d ? { ...d, [k]: `${d[k]} ${d.unsorted}`.trim(), unsorted: "" } : d))}>Add to {k}</button>
                ))}
              </div>
            </div>
          )}
          {draft.suggestedProcedures.length > 0 && (
            <div className="text-sm"><p className="font-medium">Suggested procedures <AiChip /></p>
              <ul className="mt-1 list-disc pl-5 text-muted">{draft.suggestedProcedures.map((p) => <li key={p.code}>{p.code} {p.label}. {p.why}.</li>)}</ul>
              <p className="mt-1 text-xs text-muted">Keyword matches only. Add procedures to the plan yourself on the chart.</p></div>
          )}
          {err && <p ref={errRef} role="alert" className="text-sm text-danger">{err}</p>}
          <div className="flex gap-2"><button className={btnPrimary} disabled={busy || !!draft.unsorted} onClick={sign}>Sign and save note</button><button className={btnSecondary} onClick={() => setDraft(null)}>Discard draft</button></div>
        </div>
      )}
    </section>
  );
}
