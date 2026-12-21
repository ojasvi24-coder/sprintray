import { Sparkles } from "lucide-react";

/** Every AI output wears this label. "mode" says whether a model wrote it or the built-in template did. */
export function AiDraftBadge({ mode = "fallback" }: { mode?: "ai" | "fallback" }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-sm border border-line bg-overlay px-1.5 py-0.5 text-xs text-muted" title={mode === "ai" ? "Written by an AI model. A person must review it." : "Built from your records by a template. A person must review it."}>
      <Sparkles aria-hidden className="size-3 text-link" />AI draft<span className="sr-only">{mode === "ai" ? ", written by a model" : ", built by a template"}</span>
    </span>
  );
}

export function DemoDataNote() { return <p className="text-xs text-muted">Demo data only. Nothing here is a real patient record.</p>; }
