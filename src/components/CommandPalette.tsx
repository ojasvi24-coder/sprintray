"use client";
import { friendlyDate } from "@/domain/time";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import type { NavItem } from "@/domain/nav";

interface Item { id: string; label: string; hint: string; href?: string; run?: () => void }
interface SearchResult { patients: { id: string; name: string; born: string }[]; cases: { id: string; label: string; patient: string; state: string }[] }

export function CommandPalette({ nav, onShortcuts, copilotOn = false }: { nav: NavItem[]; onShortcuts: () => void; copilotOn?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const [found, setFound] = useState<{ q: string; items: Item[] }>({ q: "", items: [] });
  const input = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => { if (!o) { setQ(""); setActive(0); } return !o; }); }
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
    return () => { clearTimeout(timer); ctl.abort(); };
  }, [open, term]);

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

  const go = (i?: Item) => {
    if (!i) return;
    setOpen(false);
    if (i.run) i.run(); else if (i.href) router.push(i.href);
  };

  return (
    <>
      <button onClick={() => { setQ(""); setActive(0); setOpen(true); }} className="min-h-11 px-3 sm:min-w-64 rounded-sm border border-line bg-surface text-sm text-muted inline-flex items-center gap-2 transition-colors duration-150 hover:border-primary" >
        <Search aria-hidden className="size-4" /><span className="sr-only sm:hidden">Search</span><span className="hidden sm:inline flex-1 text-left">Search patients, cases, actions</span><kbd className="hidden sm:inline text-xs border border-line rounded-sm px-1.5 py-0.5">Ctrl K</kbd>
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] bg-black/60 backdrop-blur-sm" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
          <div role="dialog" aria-modal="true" aria-label="Search and commands" className="w-full max-w-xl rounded-md border border-line bg-raised shadow-modal">
            <input
              ref={input} value={q} onChange={(e) => { setQ(e.target.value); setActive(0); }}
              role="combobox" aria-expanded="true" aria-controls="cmdk-list" aria-activedescendant={results[active] ? `cmdk-${results[active].id}` : undefined}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
                else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
                else if (e.key === "Enter") go(results[active]);
              }}
              placeholder="Search patients by name, or jump to a screen" className="w-full bg-transparent px-4 py-3 text-base outline-none border-b border-line min-h-11"
            />
            <ul id="cmdk-list" role="listbox" className="max-h-80 overflow-auto p-1">
              {searching && <li className="p-3 text-sm text-muted">Searching</li>}
              {results.map((r, i) => (
                <li key={r.id} id={`cmdk-${r.id}`} role="option" aria-selected={i === active} onMouseEnter={() => setActive(i)} onClick={() => go(r)}
                  className={`px-3 py-2 rounded-sm cursor-pointer flex justify-between gap-3 min-h-11 items-center ${i === active ? "bg-overlay" : ""}`}>
                  <span>{r.label}</span><span className="text-sm text-muted">{r.hint}</span>
                </li>
              ))}
              {!searching && results.length === 0 && <li className="p-3 text-sm text-muted">Nothing matches. Try the start of a last name.</li>}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}
