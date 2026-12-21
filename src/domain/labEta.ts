import { CURE_MINUTES, PRINT_MINUTES, QC_MINUTES, WASH_MINUTES } from "./config";

/** Stages that still have to happen after each state, in minutes. Queue wait and design review are assumptions. */
const BEFORE_PRINT: Record<string, number> = { planned: 240, scan_received: 180, design_ready: 120, design_approved: 60, queued: 20 };

export interface Eta { remainingMin: number; readyAt: Date; basis: string[] }

/**
 * Predicted ready time for a case from its stage. A plain sum of per-stage assumptions (see domain/config),
 * not a forecast from printer data. The basis list says what went into the number.
 */
export function predictReady(indication: string, state: string, now: Date, queuedAhead = 0): Eta {
  const print = PRINT_MINUTES[indication] ?? 30;
  const basis: string[] = [];
  let min = 0;
  if (state in BEFORE_PRINT) { min += BEFORE_PRINT[state]; basis.push(`${BEFORE_PRINT[state]} min of design and queue time (assumed)`); if (queuedAhead) { min += queuedAhead * print; basis.push(`${queuedAhead} job${queuedAhead > 1 ? "s" : ""} ahead, about ${print} min each`); } }
  if (["planned", "scan_received", "design_ready", "design_approved", "queued", "printing"].includes(state)) { min += print; basis.push(`${print} min print for a ${indication.replace(/_/g, " ")}`); }
  if (state !== "washing" && state !== "curing" && state !== "qc" && state !== "delivered" && state !== "billed") { /* wash and cure follow */ }
  if (!["curing", "qc", "delivered", "billed"].includes(state)) { min += WASH_MINUTES; basis.push(`${WASH_MINUTES} min wash`); }
  if (!["qc", "delivered", "billed"].includes(state)) { min += CURE_MINUTES; basis.push(`${CURE_MINUTES} min cure`); }
  if (!["delivered", "billed"].includes(state)) { min += QC_MINUTES; basis.push(`${QC_MINUTES} min quality check`); }
  return { remainingMin: min, readyAt: new Date(now.getTime() + min * 60_000), basis };
}

/** The three timed steps of a run, for the live animation. */
export function runSteps(indication: string) {
  return [
    { key: "printing", label: "Print", minutes: PRINT_MINUTES[indication] ?? 30 },
    { key: "washing", label: "Wash", minutes: WASH_MINUTES },
    { key: "curing", label: "Cure", minutes: CURE_MINUTES },
  ];
}
