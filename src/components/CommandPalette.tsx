"use client";
import { friendlyDate } from "@/domain/time";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import type { NavItem } from "@/domain/nav";
import { EXAMPLES } from "@/domain/commandParse";
import { confirmBookingAction, planBookingAction, resolveCommandAction } from "@/app/(app)/command-actions";
import type { Option, PersonRow, Resolved } from "@/server/commandBar";
import { btnPrimary, btnSecondary } from "./ui";
import { useToast } from "@/ui/toast";

interface Item { id: string; label: string; hint: string; href?: string; run?: () => void }
interface SearchResult { patients: { id: string; name: string; born: string }[]; cases: { id: string; label: string; patient: string; state: string }[] }

export function CommandPalette({ nav, onShortcuts, copilotOn = false }: { nav: NavItem[]; onShortcuts: () => void; copilotOn?: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const [found, setFound] = useState<{ q: string; items: Item[] }>({ q: "", items: [] });
  const [cmd, setCmd] = useState<{ q: string; r: Resolved } | null>(null);
  const [chosen, setChosen] = useState<{ q: string; option: Option } | null>(null); // an alternative picked on the card
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => { if (!o) { setQ(""); setActive(0); setCmd(null); setErr(null); } return !o; }); }
      else if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!open) { opener.current?.focus(); return; }
    opener.current = document.activeElement as HTMLElement;
    requestAnimationFrame(() => input.current?.focus());
  }, [open]);

  const term = q.trim();
  useEffect(() => {
    if (!open || !term) return;
    const ctl = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/v1/search?q=${encodeURIComponent(term)}`, { signal: ctl.signal })
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((d: SearchResult) => setFound({ q: term, items: [
          ...d.patients.map((p) => ({ id: p.id, label: p.name, hint: `Patient, born ${friendlyDate(p.born)}`, href: `/patients/${p.id}` })),
          ...d.cases.map((c) => ({ id: c.id, label: `${c.label} for ${c.patient}`, hint: `Case, ${c.state.replace(/_/g, " ")}`, href: `/cases/${c.id}` })),
        ] }))
        .catch(() => { if (!ctl.signal.aborted) setFound({ q: term, items: [] }); });
    }, 120);
    // A typed request (book, open a chart, show a list, go to a page) is read on the server on the practice clock.
    const cmdTimer = setTimeout(() => {
      resolveCommandAction(term).then((r) => { if (!ctl.signal.aborted) setCmd({ q: term, r: r.ok ? r.resolved : { kind: "none" } }); }).catch(() => { if (!ctl.signal.aborted) setCmd({ q: term, r: { kind: "none" } }); });
    }, 250);
    return () => { clearTimeout(timer); clearTimeout(cmdTimer); ctl.abort(); };
  }, [open, term]);

  const resolved = cmd && cmd.q === term ? cmd.r : null;
  const results = useMemo(() => {
    const actions: Item[] = [
      ...nav.map((n) => ({ id: `go-${n.id}`, label: n.label, hint: `Go to, G then ${n.goKey.toUpperCase()}`, href: n.href })),
      { id: "a-theme", label: "Toggle light or dark theme", hint: "Action", run: () => document.querySelector<HTMLButtonElement>("[data-theme-toggle]")?.click() },
      ...(copilotOn ? [{ id: "a-copilot", label: "Ask the copilot", hint: "Action", run: () => document.querySelector<HTMLButtonElement>("[data-copilot-toggle]")?.click() }] : []),
      { id: "a-keys", label: "Keyboard shortcuts", hint: "Action, ?", run: onShortcuts },
      { id: "p-credits", label: "Data and Credits", hint: "Go to", href: "/credits" },
    ];
    const t = term.toLowerCase();
    if (!t) return actions;
    const people = found.q === term ? found.items : [];
    return [...people, ...actions.filter((i) => i.label.toLowerCase().includes(t))].slice(0, 10);
  }, [nav, onShortcuts, term, found, copilotOn]);
  const searching = !!term && found.q !== term;
  const thinking = !!term && cmd?.q !== term;

  const go = (i?: Item) => {
    if (!i) return;
    setOpen(false);
    if (i.run) i.run(); else if (i.href) router.push(i.href);
  };
  const leave = (href: string) => { setOpen(false); router.push(href); };

  /** The person picked one of several patients: plan again for that patient with the same day, time and visit. */
  async function replan(patientId: string, book: Extract<Resolved, { kind: "book" }>) {
    const res = await planBookingAction({ name: "", patientId, when: book.when, visit: book.visit });
    if (res.ok) setCmd({ q: term, r: { ...book, plan: res.plan } });
  }
  async function approve(patient: PersonRow, kind: string, o: Option) {
    setBusy(true); setErr(null);
    const r = await confirmBookingAction({ patientId: patient.id, operatoryId: o.operatoryId, providerId: o.providerId, startsAt: o.startsAt, minutes: o.minutes, kind });
    setBusy(false);
    if (!r.ok) { setErr(r.error); return; }
    toast("success", `Booked ${patient.name}, ${o.label}.`);
    leave(`/schedule?day=${r.date}`);
  }

  const bookCard = (book: Extract<Resolved, { kind: "book" }>) => {
    const plan = book.plan;
    switch (plan.status) {
      case "forbidden": return <p>Your role cannot book visits. Front desk and managers can.</p>;
      case "need_name": return <p>Who is the visit for? Try: <button type="button" className="underline" onClick={() => setQ(EXAMPLES[0])}>{EXAMPLES[0]}</button></p>;
      case "no_patient": return <p>No patient matches &quot;{plan.name}&quot;. Try the last name on its own.</p>;
      case "ambiguous": return (
        <div><p className="font-medium">More than one patient matches. Pick one.</p>
          <ul className="mt-2 grid gap-1">{plan.people.map((p) => <li key={p.id}><button type="button" className={`${btnSecondary} w-full justify-between`} onClick={() => void replan(p.id, book)}><span>{p.name}</span><span className="text-muted">born {friendlyDate(p.born)}</span></button></li>)}</ul></div>
      );
      case "ok": {
        const o = chosen && chosen.q === term ? chosen.option : plan.option;
        return (
          <div>
            <p className="font-medium">Book {plan.patient.name}, {o.label}, {o.room}, {o.minutes} min.</p>
            <p className="mt-1 text-sm text-muted">{plan.kind} with {o.provider}. Nothing is booked until you approve.</p>
            {err && <p role="alert" className="mt-2 text-sm text-danger">{err}</p>}
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className={btnPrimary} disabled={busy} onClick={() => void approve(plan.patient, plan.kind, o)}>Approve</button>
              <button type="button" className={btnSecondary} onClick={() => leave(`/schedule/new?patient=${plan.patient.id}`)}>Edit</button>
              <button type="button" className={btnSecondary} onClick={() => { setQ(""); setCmd(null); input.current?.focus(); }}>Cancel</button>
            </div>
            {[plan.option, ...plan.others].filter((x) => x.startsAt !== o.startsAt || x.room !== o.room).length > 0 && (
              <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted">Other times: {[plan.option, ...plan.others].filter((x) => !(x.startsAt === o.startsAt && x.room === o.room)).slice(0, 3).map((x) => <button key={`${x.startsAt}${x.room}`} type="button" className="rounded-full border border-line bg-overlay px-3 py-1 text-fg hover:border-link" onClick={() => setChosen({ q: term, option: x })}>{x.label}, {x.room}</button>)}</p>
            )}
          </div>
        );
      }
      case "none": return (
        <div><p className="font-medium">{plan.reason}</p>
          {plan.others.length > 0 ? <><p className="mt-1 text-sm text-muted">Nearest times for {plan.patient.name}:</p>
            <ul className="mt-2 flex flex-wrap gap-2">{plan.others.map((x) => <li key={`${x.startsAt}${x.room}`}><button type="button" className={btnSecondary} onClick={() => setCmd({ q: term, r: { ...book, plan: { status: "ok", patient: plan.patient, kind: plan.kind, option: x, others: [], note: null } } })}>{x.label}, {x.room}</button></li>)}</ul></> : <p className="mt-1 text-sm text-muted">Nothing is free in the next two weeks. Open the schedule to look at other options.</p>}
        </div>
      );
    }
  };


  return (
    <>
      <button onClick={() => { setQ(""); setActive(0); setCmd(null); setErr(null); setOpen(true); }} className="min-h-11 px-3 sm:min-w-64 rounded-sm border border-line bg-surface text-sm text-muted inline-flex items-center gap-2 transition-colors duration-150 hover:border-primary" >
        <Search aria-hidden className="size-4" /><span className="sr-only sm:hidden">Search</span><span className="hidden sm:inline flex-1 text-left">Search patients, cases, actions</span><kbd className="hidden sm:inline text-xs border border-line rounded-sm px-1.5 py-0.5">Ctrl K</kbd>
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-[8vh] bg-black/60 backdrop-blur-sm" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
          <div role="dialog" aria-modal="true" aria-label="Search and commands" className="w-full max-w-xl rounded-md border border-line bg-raised shadow-modal">
            <input
              ref={input} value={q} onChange={(e) => { setQ(e.target.value); setActive(0); setErr(null); }}
              role="combobox" aria-expanded="true" aria-controls="cmdk-list" aria-activedescendant={results[active] ? `cmdk-${results[active].id}` : undefined}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
                else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
                else if (e.key === "Enter") {
                  e.preventDefault();
                  // With a card showing, Enter moves to its first button. It never approves by itself.
                  const first = card.current?.querySelector<HTMLButtonElement>("button:not([disabled])");
                  if (resolved && resolved.kind !== "none" && first) first.focus(); else go(results[active]);
                }
              }}
              placeholder="Search, jump to a screen, or type a request like: book Maria Lopez" className="w-full bg-transparent px-4 py-3 text-base outline-none border-b border-line min-h-11"
            />
            {resolved && resolved.kind !== "none" && (
              <div ref={card} role="region" aria-label="Proposed action" aria-live="polite" className="m-2 rounded-sm border border-primary bg-surface p-3 text-sm">
                <p className="mb-2 text-xs uppercase tracking-wide text-muted">Command · not done yet</p>
                {resolved.kind === "book" && bookCard(resolved)}
                {resolved.kind === "chart" && (resolved.people.length === 0 ? <p>No patient matches &quot;{resolved.name}&quot;. Try the last name on its own.</p> : (
                  <div><p className="font-medium">{resolved.people.length === 1 ? `Open ${resolved.people[0].name}'s chart` : "More than one patient matches. Pick one."}</p>
                    <ul className="mt-2 grid gap-1">{resolved.people.map((p) => <li key={p.id}><button type="button" className={`${btnSecondary} w-full justify-between`} onClick={() => leave(`/patients/${p.id}`)}><span>{p.name}</span><span className="text-muted">born {friendlyDate(p.born)}</span></button></li>)}</ul></div>
                ))}
                {resolved.kind === "link" && <div><p className="font-medium">{resolved.summary}</p><div className="mt-3 flex gap-2"><button type="button" className={btnPrimary} onClick={() => leave(resolved.href)}>Open</button><button type="button" className={btnSecondary} onClick={() => { setQ(""); setCmd(null); input.current?.focus(); }}>Cancel</button></div></div>}
                {resolved.kind === "go" && <div><p className="font-medium">Go to {resolved.label}</p><div className="mt-3 flex gap-2"><button type="button" className={btnPrimary} onClick={() => leave(resolved.href)}>Open</button><button type="button" className={btnSecondary} onClick={() => { setQ(""); setCmd(null); input.current?.focus(); }}>Cancel</button></div></div>}
                {resolved.kind === "denied" && <p>Your role cannot do that: {resolved.summary.toLowerCase()}. Switch roles from the account menu, or ask someone with access.</p>}
              </div>
            )}
            <ul id="cmdk-list" role="listbox" className="max-h-64 overflow-auto p-1">
              {searching && <li className="p-3 text-sm text-muted">Searching</li>}
              {results.map((r, i) => (
                <li key={r.id} id={`cmdk-${r.id}`} role="option" aria-selected={i === active} onMouseEnter={() => setActive(i)} onClick={() => go(r)}
                  className={`px-3 py-2 rounded-sm cursor-pointer flex justify-between gap-3 min-h-11 items-center ${i === active ? "bg-overlay" : ""}`}>
                  <span>{r.label}</span><span className="text-sm text-muted">{r.hint}</span>
                </li>
              ))}
              {!searching && !thinking && results.length === 0 && (!resolved || resolved.kind === "none") && (
                <li className="p-3 text-sm text-muted">
                  <p>I did not understand that. I can search patients and cases, open a chart, show claims, balances or lab cases, go to a screen, and book a visit. Try one:</p>
                  <ul className="mt-2 grid gap-1">{EXAMPLES.map((x) => <li key={x}><button type="button" className="rounded-sm border border-line bg-overlay px-3 py-2 text-left text-fg hover:border-link" onClick={() => { setQ(x); input.current?.focus(); }}>{x}</button></li>)}</ul>
                </li>
              )}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}
