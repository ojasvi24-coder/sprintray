"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { btnSecondary } from "./ui";

/** Demo mode only. Two clicks, because it replaces everything with the starting sample data. */
export function ResetDemo() {
  const router = useRouter();
  const [phase, setPhase] = useState<"idle" | "ask" | "busy">("idle");
  const [err, setErr] = useState<string | null>(null);
  async function go() {
    setPhase("busy"); setErr(null);
    const res = await fetch("/api/v1/demo/reset", { method: "POST" });
    if (res.ok) { router.replace("/login"); router.refresh(); return; }
    setErr(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? "The reset did not finish.");
    setPhase("idle");
  }
  return (
    <section aria-label="Demo data" className="mt-8 rounded-md border border-dashed border-line p-4 text-sm">
      <p className="font-medium">Demo data</p>
      <p className="mt-1 text-muted">Everything here is fictional. Put the sample practice back to its starting state if it gets messy.</p>
      {phase === "idle" && <button className={`${btnSecondary} mt-3`} onClick={() => setPhase("ask")}>Reset demo data</button>}
      {phase === "ask" && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span>This replaces all sample data and signs you out.</span>
          <button className={`${btnSecondary} border border-danger text-danger`} onClick={go}>Yes, reset</button>
          <button className={btnSecondary} onClick={() => setPhase("idle")}>Cancel</button>
        </div>
      )}
      {phase === "busy" && <p role="status" className="mt-3 text-muted">Resetting. This takes about half a minute.</p>}
      {err && <p role="alert" className="mt-2 text-danger">{err}</p>}
    </section>
  );
}
