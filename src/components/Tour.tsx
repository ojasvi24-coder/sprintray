"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CalendarDays, ClipboardList, Receipt, ScanLine, Sparkles, Stethoscope, X } from "lucide-react";
import { btnPrimary, btnSecondary } from "./ui";

const KEY = "sp_tour_done";
const STEPS = [
  { icon: Sparkles, title: "Welcome to your practice", body: "One place for the chair and the lab: charts, schedule, cases, claims and payments. This tour takes under a minute." },
  { icon: Stethoscope, title: "Chart a visit", body: "Open a patient, tap a tooth, record a finding with its surfaces and a note, then plan the treatment. Insurance estimates update as you plan." },
  { icon: CalendarDays, title: "Run the day", body: "Book a visit from the plan, drag to move it (conflicts are caught), and walk each patient from confirmed to checked in to done. Week view shows the whole picture." },
  { icon: ScanLine, title: "Send it to the lab", body: "Accepting a crown or guide starts a case. Upload a scan, watch it move through print, wash and cure, and see it land in delivered." },
  { icon: Receipt, title: "Get paid", body: "Claim Shield checks each claim for what that payer needs before it goes. Post insurance and patient payments, and print a statement." },
  { icon: ClipboardList, title: "It is a demo", body: "Everything here is fictional and independent of SprintRay. Anything simulated is labeled Demo mode. You can reset the sample data from the Admin menu at any time." },
];
const STEP_MS = 6000;

let open = false;
const subs = new Set<() => void>();
const set = (v: boolean) => { open = v; subs.forEach((f) => f()); };
/** Called from the account menu to replay the tour. */
export const openTour = () => set(true);
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

/** A short walkthrough shown on a first visit, replayable from the account menu. Auto-play steps through and loops; any click stops it. */
export function Tour() {
  const isOpen = useSyncExternalStore(subscribe, () => open, () => false);
  const [step, setStep] = useState(0);
  const [play, setPlay] = useState(true);
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => { try { if (!localStorage.getItem(KEY)) set(true); } catch { /* storage blocked: skip the first-visit tour */ } }, []);
  useEffect(() => {
    if (!isOpen || !play) return;
    const t = setInterval(() => setStep((s) => (s + 1) % STEPS.length), STEP_MS);
    return () => clearInterval(t);
  }, [isOpen, play]);
  useEffect(() => { if (isOpen) dialog.current?.focus(); }, [isOpen]);
  const close = useCallback(() => { try { localStorage.setItem(KEY, "1"); } catch { /* ignore */ } set(false); setStep(0); setPlay(true); }, []);
  useEffect(() => {
    if (!isOpen) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [isOpen, close]);
  if (!isOpen) return null;
  const s = STEPS[step], Icon = s.icon, last = step === STEPS.length - 1;
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-black/55 p-4">
      <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="tour-h" tabIndex={-1} className="page-in w-full max-w-md rounded-lg border border-line bg-raised p-6 shadow-modal outline-none">
        <div className="flex items-start justify-between">
          <span key={step} className="page-in grid size-12 place-items-center rounded-md bg-primary/15 text-link"><Icon aria-hidden className="size-6" /></span>
          <button aria-label="Close tour" className="grid size-11 place-items-center text-muted" onClick={close}><X aria-hidden className="size-5" /></button>
        </div>
        <h2 id="tour-h" className="mt-3 text-xl font-semibold">{s.title}</h2>
        <p aria-live="polite" className="mt-2 text-muted">{s.body}</p>
        <div className="mt-4 flex items-center gap-1.5" aria-hidden>{STEPS.map((_, i) => <span key={i} className={`h-1.5 rounded-full transition-all duration-300 ${i === step ? "w-6 bg-primary" : "w-1.5 bg-line"}`} />)}</div>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <button className={btnSecondary} disabled={step === 0} onClick={() => { setPlay(false); setStep((v) => v - 1); }}>Back</button>
          {last ? <button className={btnPrimary} onClick={close}>Start using it</button> : <button className={btnPrimary} onClick={() => { setPlay(false); setStep((v) => v + 1); }}>Next</button>}
          <button className="ml-auto min-h-11 px-2 text-sm text-muted underline" onClick={() => setPlay((p) => !p)} aria-pressed={play}>{play ? "Pause" : "Play"}</button>
        </div>
      </div>
    </div>
  );
}
