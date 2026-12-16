"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import type { NavItem } from "@/domain/nav";
import { btnSecondary } from "./ui";

const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

/** `?` opens the cheat sheet. `g` then a letter jumps to a screen. Ignored while typing. */
export function Shortcuts({ nav, open, setOpen }: { nav: NavItem[]; open: boolean; setOpen: (o: boolean) => void }) {
  const router = useRouter();
  const goAt = useRef(0);
  const close = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setOpen(false); return; }
      if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
      if (e.key === "?") { e.preventDefault(); setOpen(true); return; }
      if (e.key === "g") { goAt.current = Date.now(); return; }
      if (Date.now() - goAt.current > 1200) return;
      const hit = nav.find((n) => n.goKey === e.key);
      goAt.current = 0;
      if (hit) { e.preventDefault(); setOpen(false); router.push(hit.href); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [nav, router, setOpen]);

  useEffect(() => { if (open) close.current?.focus(); }, [open]);
  if (!open) return null;

  const rows: [string, string][] = [
    ["Ctrl or Cmd + K", "Search and commands"],
    ["?", "This cheat sheet"],
    ...nav.map((n): [string, string] => [`G then ${n.goKey.toUpperCase()}`, n.label]),
    ["Space, arrows, Enter", "Move a focused appointment on the schedule"],
    ["Esc", "Close"],
  ];
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] bg-black/60" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
      <div role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" className="w-full max-w-md rounded-md border border-line bg-raised p-4 shadow-2xl">
        <h2 className="font-medium">Keyboard shortcuts</h2>
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="contents"><dt><kbd className="border border-line rounded-sm px-1.5 py-0.5 text-xs">{k}</kbd></dt><dd className="text-muted">{v}</dd></div>
          ))}
        </dl>
        <button ref={close} className={`${btnSecondary} mt-4`} onClick={() => setOpen(false)}>Close</button>
      </div>
    </div>
  );
}
