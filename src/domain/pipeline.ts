import type { CaseState } from "./caseMachine";

export type PipelineStatus = "SCANNED" | "DESIGNED" | "PRINTING" | "MILLING" | "READY" | "SEATED";

/**
 * The coarse pipeline, derived from the detailed workflow stage. A case that has no scan yet has none.
 * MILLING is in the schema for milled restorations; this demo only prints.
 */
export function pipelineStatus(state: CaseState): PipelineStatus | null {
  switch (state) {
    case "planned": return null;
    case "scan_received": return "SCANNED";
    case "design_ready": case "design_approved": case "queued": return "DESIGNED";
    case "printing": case "washing": case "curing": return "PRINTING";
    case "qc": return "READY";
    case "delivered": case "billed": return "SEATED";
  }
}
