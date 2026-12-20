"use client";
import { Minus, Plus, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { btnSecondary } from "@/components/ui";
import { CLINICIAN_LABEL } from "./detector";

type Mode = "pan" | "measure" | "mark";
interface Pt { x: number; y: number } // image pixels
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Zoom, pan, brightness and contrast, a pixel ruler and clinician markup. Nothing here analyzes the image. */
export function RadiographViewer({ src, alt }: { src: string; alt: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ k: 1, x: 0, y: 0 });
  const [bright, setBright] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [mode, setMode] = useState<Mode>("pan");
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [dims, setDims] = useState({ w: 0, h: 0 });
  const [ruler, setRuler] = useState<Pt[]>([]);
  const [marks, setMarks] = useState<Pt[]>([]);
  const drag = useRef<{ x: number; y: number; vx: number; vy: number; moved: boolean } | null>(null);

  const zoomAt = (factor: number, cx?: number, cy?: number) => setView((v) => {
    const el = box.current!, r = el.getBoundingClientRect();
    const px = (cx ?? r.left + r.width / 2) - r.left, py = (cy ?? r.top + r.height / 2) - r.top;
    const k = clamp(v.k * factor, 1, 8);
    return { k, x: px - ((px - v.x) / v.k) * k, y: py - ((py - v.y) / v.k) * k };
  });

  useEffect(() => {
    const el = box.current!;
    const onWheel = (e: WheelEvent) => { e.preventDefault(); zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY); };
    el.addEventListener("wheel", onWheel, { passive: false });
    const ro = new ResizeObserver(([e]) => setDims({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => { el.removeEventListener("wheel", onWheel); ro.disconnect(); };
  }, []);

  const toImage = (cx: number, cy: number): Pt => {
    const r = box.current!.getBoundingClientRect();
    const fit = size ? Math.min(r.width / size.w, r.height / size.h) : 1;
    const ox = (r.width - (size?.w ?? 0) * fit) / 2, oy = (r.height - (size?.h ?? 0) * fit) / 2;
    return { x: ((cx - r.left - view.x) / view.k - ox) / fit, y: ((cy - r.top - view.y) / view.k - oy) / fit };
  };
  const toScreen = (p: Pt) => {
    if (!dims.w || !size) return { x: 0, y: 0 };
    const fit = Math.min(dims.w / size.w, dims.h / size.h);
    const ox = (dims.w - size.w * fit) / 2, oy = (dims.h - size.h * fit) / 2;
    return { x: (p.x * fit + ox) * view.k + view.x, y: (p.y * fit + oy) * view.k + view.y };
  };

  const length = ruler.length === 2 ? Math.hypot(ruler[1].x - ruler[0].x, ruler[1].y - ruler[0].y) : null;
  const reset = () => { setView({ k: 1, x: 0, y: 0 }); setBright(100); setContrast(100); };
  const modeBtn = (m: Mode, label: string) => <button type="button" aria-pressed={mode === m} onClick={() => setMode(m)} className={`${btnSecondary} ${mode === m ? "!bg-primary !text-white" : ""}`}>{label}</button>;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label="Radiograph tools">
        <button type="button" className={btnSecondary} aria-label="Zoom in" onClick={() => zoomAt(1.4)}><Plus aria-hidden className="size-4" /></button>
        <button type="button" className={btnSecondary} aria-label="Zoom out" onClick={() => zoomAt(1 / 1.4)}><Minus aria-hidden className="size-4" /></button>
        <button type="button" className={btnSecondary} aria-label="Reset view" onClick={reset}><RotateCcw aria-hidden className="size-4" /></button>
        {modeBtn("pan", "Pan")}{modeBtn("measure", "Measure")}{modeBtn("mark", "Mark")}
        <label className="text-sm text-muted flex items-center gap-2">Brightness<input type="range" min={50} max={200} value={bright} onChange={(e) => setBright(+e.target.value)} className="min-h-11 w-28" /></label>
        <label className="text-sm text-muted flex items-center gap-2">Contrast<input type="range" min={50} max={250} value={contrast} onChange={(e) => setContrast(+e.target.value)} className="min-h-11 w-28" /></label>
      </div>
      <div
        ref={box} tabIndex={0} role="img" aria-label={`${alt}. Arrow keys pan, plus and minus zoom.`} data-testid="radiograph"
        className={`relative mt-2 h-[min(60vh,420px)] w-full overflow-hidden rounded-sm border border-line bg-black touch-none ${mode === "pan" ? "cursor-grab active:cursor-grabbing" : "cursor-crosshair"}`}
        onKeyDown={(e) => {
          const s = 40;
          if (e.key === "+" || e.key === "=") zoomAt(1.2); else if (e.key === "-") zoomAt(1 / 1.2);
          else if (e.key === "ArrowLeft") setView((v) => ({ ...v, x: v.x + s })); else if (e.key === "ArrowRight") setView((v) => ({ ...v, x: v.x - s }));
          else if (e.key === "ArrowUp") setView((v) => ({ ...v, y: v.y + s })); else if (e.key === "ArrowDown") setView((v) => ({ ...v, y: v.y - s }));
          else return;
          e.preventDefault();
        }}
        onPointerDown={(e) => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false }; }}
        onPointerMove={(e) => { const d = drag.current; if (!d || mode !== "pan") return; const dx = e.clientX - d.x, dy = e.clientY - d.y; if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true; setView((v) => ({ ...v, x: d.vx + dx, y: d.vy + dy })); }}
        onPointerUp={(e) => {
          const d = drag.current; drag.current = null;
          if (!d || d.moved || mode === "pan") return;
          const p = toImage(e.clientX, e.clientY);
          if (mode === "measure") setRuler((r) => (r.length >= 2 ? [p] : [...r, p]));
          else setMarks((m) => [...m, p]);
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" draggable={false} onLoad={(e) => setSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
          className="absolute inset-0 h-full w-full select-none object-contain" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})`, transformOrigin: "0 0", filter: `brightness(${bright}%) contrast(${contrast}%)` }} />
        <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
          {ruler.length === 2 && <line x1={toScreen(ruler[0]).x} y1={toScreen(ruler[0]).y} x2={toScreen(ruler[1]).x} y2={toScreen(ruler[1]).y} stroke="#fbbf24" strokeWidth={2} />}
          {ruler.map((p, i) => <circle key={i} cx={toScreen(p).x} cy={toScreen(p).y} r={4} fill="#fbbf24" />)}
          {marks.map((p, i) => <g key={i}><circle cx={toScreen(p).x} cy={toScreen(p).y} r={11} fill="#C8102E" stroke="#fff" strokeWidth={2} /><text x={toScreen(p).x} y={toScreen(p).y + 4} textAnchor="middle" fontSize={12} fontWeight={700} fill="#fff">{i + 1}</text></g>)}
        </svg>
      </div>
      <p className="mt-2 text-sm text-muted" aria-live="polite">
        Zoom {Math.round(view.k * 100)}%.{length !== null ? ` Ruler: ${Math.round(length)} px on the image (uncalibrated, not millimetres).` : mode === "measure" ? " Click two points to measure in pixels." : ""}
        {" "}No automatic findings: no detector is installed, so nothing here is AI analysis.
      </p>
      {marks.length > 0 && (
        <div className="mt-2 text-sm"><p className="font-medium">{CLINICIAN_LABEL}</p>
          <ul className="mt-1 flex flex-wrap gap-2">{marks.map((_, i) => <li key={i} className="flex items-center gap-1 rounded-sm border border-line px-2 py-1">Mark {i + 1}<button type="button" aria-label={`Remove mark ${i + 1}`} className="min-h-6 min-w-6 text-muted hover:text-fg" onClick={() => setMarks((m) => m.filter((_, j) => j !== i))}>×</button></li>)}</ul>
          <p className="mt-1 text-xs text-muted">Marks are for this session only and are not saved to the chart.</p>
        </div>
      )}
    </div>
  );
}
