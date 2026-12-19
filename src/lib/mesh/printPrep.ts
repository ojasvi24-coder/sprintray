import { PRINT_PREP, RESIN_COST_CENTS_PER_ML } from "@/domain/config";
import { analyze, type MeshReport } from "@/lib/mesh-fixtures/analyze";
import type { Mesh } from "@/lib/mesh-fixtures/geometry";

export type Level = "ok" | "warn" | "error";
export interface Finding { level: Level; text: string }
export interface PrintPrep {
  sizeMm: [number, number, number];
  triangles: number;
  volumeMl: number;
  resinMl: number;
  resinCostCents: number;
  layers: number;
  printMinutes: number;
  fitsPlate: boolean;
  /** Which axis points up in the best orientation that fits, or null when none fits. */
  upAxis: "x" | "y" | "z" | null;
  report: MeshReport;
  findings: Finding[];
}

/** Whether a part of these dimensions fits the plate, and with which axis standing up. */
export function plateFit(dims: [number, number, number], plate = PRINT_PREP.plateMm, maxHeight = PRINT_PREP.maxHeightMm): "x" | "y" | "z" | null {
  const axes = ["x", "y", "z"] as const;
  let best: { axis: "x" | "y" | "z"; height: number } | null = null;
  for (let up = 0; up < 3; up++) {
    const [a, b] = dims.filter((_, i) => i !== up).sort((p, q) => p - q);
    const [pa, pb] = [...plate].sort((p, q) => p - q);
    if (a <= pa && b <= pb && dims[up] <= maxHeight && (!best || dims[up] < best.height)) best = { axis: axes[up], height: dims[up] };
  }
  return best?.axis ?? null;
}

export function printPrep(mesh: Mesh): PrintPrep {
  const report = analyze(mesh);
  const sizeMm = report.bounds.max.map((v, i) => v - report.bounds.min[i]) as [number, number, number];
  const volumeMl = Math.abs(report.volume) / 1000; // 1000 mm3 = 1 mL
  const resinMl = volumeMl * PRINT_PREP.resinWasteFactor;
  const upAxis = plateFit(sizeMm);
  const height = upAxis ? sizeMm["xyz".indexOf(upAxis)] : Math.min(...sizeMm);
  const layers = Math.max(1, Math.ceil(height / PRINT_PREP.layerMm));
  const printMinutes = Math.round((layers * PRINT_PREP.secondsPerLayer) / 60);

  const findings: Finding[] = [];
  const longest = Math.max(...sizeMm);
  if (longest < 2) findings.push({ level: "warn", text: `The scan is only ${longest.toFixed(2)} mm across. The file may be in meters or inches.` });
  if (longest > 500) findings.push({ level: "warn", text: `The scan is ${Math.round(longest)} mm across. The file may be in microns.` });
  if (report.boundaryEdges) findings.push({ level: "error", text: `${report.boundaryEdges} open edges around holes. Fill the holes or rescan before printing.` });
  if (report.inconsistentEdges) findings.push({ level: "error", text: `${report.inconsistentEdges} edges where faces are flipped. Recalculate normals before printing.` });
  if (report.nonManifoldEdges) findings.push({ level: "error", text: `${report.nonManifoldEdges} edges shared by three or more faces. The surface needs repair.` });
  if (report.volume < 0 && !report.boundaryEdges) findings.push({ level: "error", text: "Most faces point inward, so the volume is negative. Flip the normals." });
  if (report.degenerate) findings.push({ level: "warn", text: `${report.degenerate} zero-area triangles. They are harmless but worth cleaning.` });
  if (report.components > 1) findings.push({ level: "warn", text: `${report.components} separate pieces. Check for stray fragments, or confirm that several parts are meant to print together.` });
  if (!upAxis) findings.push({ level: "error", text: `It does not fit the assumed ${PRINT_PREP.plateMm[0]} x ${PRINT_PREP.plateMm[1]} mm plate in any orientation. Scale it or print in parts.` });
  if (!findings.some((f) => f.level === "error")) findings.unshift({ level: "ok", text: report.watertight ? "The surface is closed and consistent. It is ready to prepare for printing." : "No blocking problems found." });

  return { sizeMm, triangles: report.triangles, volumeMl, resinMl, resinCostCents: Math.round(resinMl * RESIN_COST_CENTS_PER_ML), layers, printMinutes, fitsPlate: !!upAxis, upAxis, report, findings };
}
