import type { ToothKind } from "@/domain/teeth";

// Crown and root outlines by tooth class, drawn for a 0 0 24 34 box. Upper teeth point their roots up, lower teeth down.
const CROWN: Record<ToothKind, string> = {
  incisor: "M5 17c0-5 2-11 7-11s7 6 7 11c0 3-2 5-7 5s-7-2-7-5z",
  canine: "M5 17c0-4 3-7 7-12 4 5 7 8 7 12 0 3-3 5-7 5s-7-2-7-5z",
  premolar: "M4 17c0-4 3-8 8-8s8 4 8 8c0 3-3 5-8 5s-8-2-8-5z",
  molar: "M2 16c0-4 4-8 10-8s10 4 10 8c0 4-4 6-10 6S2 20 2 16z",
};
const ROOT: Record<ToothKind, string> = {
  incisor: "M9 22c0 4 1 8 3 10 2-2 3-6 3-10",
  canine: "M9 22c0 5 1 9 3 11 2-2 3-6 3-11",
  premolar: "M8 22c0 4 1 8 2 10M16 22c0 4-1 8-2 10",
  molar: "M5 21c0 4 1 8 2 10M12 21v9M19 21c0 4-1 8-2 10",
};

/** A small tooth drawing that takes its color from the surrounding text color. Decorative: the button carries the label. */
export function ToothShape({ kind, upper, missing }: { kind: ToothKind; upper: boolean; missing?: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 24 34" className={`h-7 w-5 ${missing ? "opacity-30" : ""}`} fill="currentColor" fillOpacity="0.12" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round" style={{ transform: upper ? "scaleY(-1)" : undefined }}>
      <path d={ROOT[kind]} fill="none" />
      <path d={CROWN[kind]} />
    </svg>
  );
}
