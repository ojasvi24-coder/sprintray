import { CASE_STATES } from "@/domain/caseMachine";
import { Check, Circle, Loader } from "lucide-react";

const LABEL: Record<string, string> = {
  planned: "Planned", scan_received: "Scan", design_ready: "Design", design_approved: "Approved", queued: "Queued",
  printing: "Print", washing: "Wash", curing: "Cure", qc: "QC", delivered: "Deliver", billed: "Billed",
};

export default function Home() {
  const active = 4; // placeholder until real data lands
  return (
    <main className="mx-auto max-w-5xl p-6">
      <p className="text-sm text-muted">SprintRay Practice</p>
      <h1 className="text-[32px] font-bold leading-tight mt-1">Same-day crown. One flow.</h1>
      <p className="text-muted mt-2 max-w-xl">From chart to chairside print to claim, without retyping a thing.</p>
      <ol aria-label="Case pipeline" className="mt-8 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-11 gap-2">
        {CASE_STATES.map((s, i) => {
          const done = i < active, now = i === active;
          const Icon = done ? Check : now ? Loader : Circle;
          const tone = done ? "text-done border-done" : now ? "text-progress border-progress" : "text-muted border-line";
          return (
            <li key={s} className={`min-h-11 flex items-center gap-2 rounded-sm border px-2 py-2 text-sm ${tone}`}>
              <Icon size={16} aria-hidden className="shrink-0" /> <span>{LABEL[s]}</span>
              <span className="sr-only">{done ? "done" : now ? "in progress" : "waiting"}</span>
            </li>
          );
        })}
      </ol>
      <button className="mt-8 min-h-11 px-5 rounded-md bg-primary text-white font-medium transition-colors duration-200 hover:brightness-110">
        Start a case
      </button>
    </main>
  );
}
