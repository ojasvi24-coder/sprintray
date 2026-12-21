import { Sparkles } from "lucide-react";

export type PathKind = "ai" | "template" | "demo" | "estimate";
const LABEL: Record<PathKind, { text: string; tip: string }> = {
  ai: { text: "AI draft", tip: "Written by an AI model. A person must review it." },
  template: { text: "Template", tip: "Built from your records by a fixed template, not a model. A person must review it." },
  demo: { text: "Demo", tip: "A fixed pattern for the demo, not an analysis of anything." },
  estimate: { text: "Estimate", tip: "Computed from assumed times, not from live equipment data." },
};

/**
 * Says how a piece of text or a number was produced. "AI draft" is used only when a model wrote it on this request.
 * Use `mode` for text that has a model path and a fallback; use `kind` for things that never involve a model.
 */
export function AiDraftBadge({ mode = "fallback", kind }: { mode?: "ai" | "fallback"; kind?: PathKind }) {
  const k: PathKind = kind ?? (mode === "ai" ? "ai" : "template");
  const l = LABEL[k];
  return (
    <span className="inline-flex items-center gap-1 rounded-sm border border-line bg-overlay px-1.5 py-0.5 text-xs text-muted" title={l.tip}>
      {k === "ai" && <Sparkles aria-hidden className="size-3 text-link" />}{l.text}<span className="sr-only">. {l.tip}</span>
    </span>
  );
}

export function DemoDataNote() { return <p className="text-xs text-muted">Demo data only. Nothing here is a real patient record.</p>; }
