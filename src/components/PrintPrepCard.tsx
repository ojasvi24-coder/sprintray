import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import { PRINT_PREP } from "@/domain/config";
import type { PrintPrep } from "@/lib/mesh/printPrep";

const ICON = { ok: CheckCircle2, warn: AlertTriangle, error: XCircle } as const;
const TONE = { ok: "text-done", warn: "text-warn", error: "text-danger" } as const;
const usd = (c: number) => `$${(c / 100).toFixed(2)}`;
const mins = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`);

/** Measurements and checks for an uploaded scan, worked out from the file itself. */
export function PrintPrepCard({ prep }: { prep: PrintPrep | { error: string } }) {
  if ("error" in prep) return <section aria-label="Print preparation" className="mt-3 rounded-md border border-line bg-surface p-4 text-sm"><h3 className="font-medium">Print preparation</h3><p role="alert" className="mt-1 text-danger">{prep.error}</p></section>;
  const [x, y, z] = prep.sizeMm;
  const stat = (label: string, value: string, id: string) => <div><dt className="text-xs text-muted">{label}</dt><dd className="font-medium" data-testid={id}>{value}</dd></div>;
  return (
    <section aria-label="Print preparation" className="mt-3 rounded-md border border-line bg-surface p-4 text-sm" data-testid="print-prep">
      <h3 className="font-medium">Print preparation</h3>
      <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
        {stat("Size", `${x.toFixed(1)} x ${y.toFixed(1)} x ${z.toFixed(1)} mm`, "prep-size")}
        {stat("Volume", `${prep.volumeMl.toFixed(2)} mL`, "prep-volume")}
        {stat("Resin with supports", `${prep.resinMl.toFixed(2)} mL (${usd(prep.resinCostCents)})`, "prep-resin")}
        {stat("Estimated print", `${mins(prep.printMinutes)} (${prep.layers.toLocaleString("en-US")} layers)`, "prep-time")}
        {stat("Triangles", prep.triangles.toLocaleString("en-US"), "prep-triangles")}
        {stat("Fits the plate", prep.fitsPlate ? `Yes, with ${prep.upAxis?.toUpperCase()} up` : "No", "prep-fit")}
      </dl>
      <ul className="mt-3 space-y-1">
        {prep.findings.map((f, i) => { const Icon = ICON[f.level]; return <li key={i} className={`flex items-start gap-2 ${TONE[f.level]}`}><Icon aria-hidden className="mt-0.5 size-4 shrink-0" /><span className="text-fg">{f.text}</span></li>; })}
      </ul>
      <p className="mt-3 text-xs text-muted">Measured from the uploaded file. Time, resin and plate size use planning assumptions (plate {PRINT_PREP.plateMm[0]} x {PRINT_PREP.plateMm[1]} mm, {PRINT_PREP.layerMm * 1000} micron layers, {PRINT_PREP.secondsPerLayer} s per layer), not the specifications of any printer. Edit them in <code>src/domain/config.ts</code>.</p>
    </section>
  );
}
